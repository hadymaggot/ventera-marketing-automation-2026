import dns from 'dns/promises'
import { promisify } from 'util'
import net from 'net'

// Indonesian email patterns and domain data
const INDONESIAN_DOMAINS = {
  major_isps: [
    'gmail.com', 'yahoo.com', 'yahoo.co.id', 'hotmail.com', 'outlook.com',
    'telkom.net', 'cbn.net.id', 'indosat.net.id', 'xl.co.id', 'tri.co.id'
  ],
  corporate: [
    'go-jek.com', 'tokopedia.com', 'bukalapak.com', 'traveloka.com',
    'shopee.co.id', 'blibli.com', 'lazada.co.id', 'zalora.co.id',
    'mandiri.co.id', 'bca.co.id', 'bni.co.id', 'bri.co.id',
    'pertamina.com', 'telkom.co.id', 'pln.co.id'
  ],
  educational: [
    'ui.ac.id', 'itb.ac.id', 'ugm.ac.id', 'unpad.ac.id', 'its.ac.id',
    'unair.ac.id', 'undip.ac.id', 'unsrat.ac.id', 'usu.ac.id'
  ],
  government: [
    'kemenkeu.go.id', 'kominfo.go.id', 'kemendagri.go.id', 'kemenkes.go.id',
    'pemkot.go.id', 'pemkab.go.id', 'pemprov.go.id'
  ]
}

const DISPOSABLE_DOMAINS = [
  // International disposable
  '10minutemail.com', 'tempmail.org', 'guerrillamail.com', 'mailinator.com',
  'temp-mail.org', 'throwaway.email', '0-mail.com', '33mail.com',
  'maildrop.cc', 'mailnesia.com', 'tempail.com', 'yopmail.com',
  
  // Indonesian disposable
  'emailku.com', 'tempmail.id', 'mailsac.com', 'mohmal.com',
  'sharklasers.com', 'grr.la', 'dispostable.com'
]

const ROLE_ACCOUNTS = [
  'admin', 'administrator', 'info', 'contact', 'support', 'help',
  'sales', 'marketing', 'service', 'customer', 'billing', 'finance',
  'hr', 'recruitment', 'career', 'jobs', 'apply', 'application',
  'noreply', 'no-reply', 'donotreply', 'notification', 'alert',
  'webmaster', 'postmaster', 'hostmaster', 'abuse', 'security'
]

export interface ValidationResult {
  email: string
  isValid: boolean
  score: number // 0-100
  details: {
    syntax: { valid: boolean; error?: string }
    domain: { valid: boolean; exists: boolean; type: DomainType; error?: string }
    mx: { valid: boolean; records: string[]; error?: string }
    smtp: { valid: boolean; deliverable?: boolean; error?: string }
    disposable: { isDisposable: boolean; service?: string }
    role: { isRole: boolean; account?: string }
    reputation: { score: number; risk: RiskLevel }
    suggestions?: string[]
  }
  metadata: {
    country: string
    provider: string
    processingTimeMs: number
    validatedAt: Date
  }
}

export enum DomainType {
  CORPORATE = 'corporate',
  PERSONAL = 'personal',
  EDUCATIONAL = 'educational',
  GOVERNMENT = 'government',
  DISPOSABLE = 'disposable',
  UNKNOWN = 'unknown'
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high'
}

export interface ValidationOptions {
  skipSMTP?: boolean
  skipDNS?: boolean
  timeout?: number
  enableSuggestions?: boolean
  strictMode?: boolean
  indonesianOptimized?: boolean
}

export class EmailValidationEngine {
  private dnsCache = new Map<string, any>()
  private mxCache = new Map<string, string[]>()
  private reputationCache = new Map<string, number>()
  
  constructor(private options: ValidationOptions = {}) {
    this.options = {
      skipSMTP: false,
      skipDNS: false,
      timeout: 5000,
      enableSuggestions: true,
      strictMode: false,
      indonesianOptimized: true,
      ...options
    }
  }

  /**
   * Main validation function
   */
  async validateEmail(email: string): Promise<ValidationResult> {
    const startTime = Date.now()
    
    // Normalize email
    const normalizedEmail = email.toLowerCase().trim()
    
    const result: ValidationResult = {
      email: normalizedEmail,
      isValid: false,
      score: 0,
      details: {
        syntax: { valid: false },
        domain: { valid: false, exists: false, type: DomainType.UNKNOWN },
        mx: { valid: false, records: [] },
        smtp: { valid: false },
        disposable: { isDisposable: false },
        role: { isRole: false },
        reputation: { score: 50, risk: RiskLevel.MEDIUM }
      },
      metadata: {
        country: 'unknown',
        provider: 'unknown',
        processingTimeMs: 0,
        validatedAt: new Date()
      }
    }

    try {
      // Step 1: Syntax validation
      result.details.syntax = await this.validateSyntax(normalizedEmail)
      if (!result.details.syntax.valid) {
        result.isValid = false
        result.score = 0
        return this.finalizeResult(result, startTime)
      }

      const [localPart, domain] = normalizedEmail.split('@')

      // Step 2: Domain validation
      if (!this.options.skipDNS) {
        result.details.domain = await this.validateDomain(domain)
        if (!result.details.domain.exists) {
          result.isValid = false
          result.score = 10
          return this.finalizeResult(result, startTime)
        }
      }

      // Step 3: MX record validation
      if (!this.options.skipDNS) {
        result.details.mx = await this.validateMXRecords(domain)
      }

      // Step 4: SMTP validation (optional, slower)
      if (!this.options.skipSMTP) {
        result.details.smtp = await this.validateSMTP(normalizedEmail, domain)
      }

      // Step 5: Disposable email detection
      result.details.disposable = this.checkDisposable(domain)

      // Step 6: Role account detection
      result.details.role = this.checkRoleAccount(localPart)

      // Step 7: Domain reputation analysis
      result.details.reputation = await this.analyzeDomainReputation(domain)

      // Step 8: Generate suggestions if enabled
      if (this.options.enableSuggestions && !result.details.syntax.valid) {
        result.details.suggestions = this.generateSuggestions(normalizedEmail)
      }

      // Step 9: Calculate final score and validity
      const scoreData = this.calculateValidationScore(result.details)
      result.score = scoreData.score
      result.isValid = scoreData.isValid

      // Step 10: Set metadata
      result.metadata.country = this.detectCountry(domain)
      result.metadata.provider = this.detectProvider(domain)

      return this.finalizeResult(result, startTime)

    } catch (error) {
      console.error('Email validation error:', error)
      result.details.syntax.error = error instanceof Error ? error.message : 'Unknown error'
      return this.finalizeResult(result, startTime)
    }
  }

  /**
   * Bulk email validation with optimized processing
   */
  async validateBulkEmails(
    emails: string[],
    batchSize = 50,
    concurrency = 10
  ): Promise<ValidationResult[]> {
    const results: ValidationResult[] = []
    
    console.log(`🚀 Starting bulk validation of ${emails.length} emails...`)
    
    // Process in batches to manage memory and API limits
    for (let i = 0; i < emails.length; i += batchSize) {
      const batch = emails.slice(i, i + batchSize)
      
      // Process batch with controlled concurrency
      const batchPromises = batch.map((email, index) => {
        return new Promise<ValidationResult>((resolve) => {
          // Stagger requests to prevent overwhelming servers
          setTimeout(async () => {
            try {
              const result = await this.validateEmail(email)
              resolve(result)
            } catch (error) {
              resolve({
                email,
                isValid: false,
                score: 0,
                details: {
                  syntax: { valid: false, error: 'Validation failed' },
                  domain: { valid: false, exists: false, type: DomainType.UNKNOWN },
                  mx: { valid: false, records: [] },
                  smtp: { valid: false },
                  disposable: { isDisposable: false },
                  role: { isRole: false },
                  reputation: { score: 0, risk: RiskLevel.VERY_HIGH }
                },
                metadata: {
                  country: 'unknown',
                  provider: 'unknown',
                  processingTimeMs: 0,
                  validatedAt: new Date()
                }
              })
            }
          }, (index % concurrency) * 100) // Stagger by 100ms
        })
      })

      const batchResults = await Promise.all(batchPromises)
      results.push(...batchResults)
      
      console.log(`✅ Processed batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(emails.length / batchSize)} - ${batchResults.length} emails`)
      
      // Small delay between batches
      if (i + batchSize < emails.length) {
        await new Promise(resolve => setTimeout(resolve, 200))
      }
    }

    console.log(`🎉 Bulk validation completed: ${results.length} emails processed`)
    return results
  }

  /**
   * Syntax validation with Indonesian patterns
   */
  private async validateSyntax(email: string): Promise<{ valid: boolean; error?: string }> {
    try {
      // Basic RFC 5322 pattern with Indonesian optimizations
      const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/
      
      if (!emailRegex.test(email)) {
        return { valid: false, error: 'Invalid email format' }
      }

      const [localPart, domain] = email.split('@')

      // Local part validation
      if (localPart.length > 64) {
        return { valid: false, error: 'Local part too long (max 64 characters)' }
      }
      
      if (localPart.length === 0) {
        return { valid: false, error: 'Local part is empty' }
      }

      // Domain validation
      if (domain.length > 255) {
        return { valid: false, error: 'Domain too long (max 255 characters)' }
      }

      // Check for consecutive dots
      if (email.includes('..')) {
        return { valid: false, error: 'Consecutive dots not allowed' }
      }

      // Indonesian-specific validations
      if (this.options.indonesianOptimized) {
        // Check for common Indonesian email patterns
        if (localPart.includes('_') && localPart.includes('.') && localPart.length > 20) {
          // Indonesian users often use long usernames with underscores and dots
          return { valid: true }
        }
        
        // Allow Indonesian characters in display names (if present)
        // This is more lenient for Indonesian naming conventions
      }

      return { valid: true }

    } catch (error) {
      return { valid: false, error: 'Syntax validation failed' }
    }
  }

  /**
   * Domain existence and type validation
   */
  private async validateDomain(domain: string): Promise<{
    valid: boolean;
    exists: boolean;
    type: DomainType;
    error?: string;
  }> {
    try {
      // Check cache first
      if (this.dnsCache.has(domain)) {
        return this.dnsCache.get(domain)
      }

      let exists = false
      let domainType = DomainType.UNKNOWN

      try {
        // Check if domain has A or AAAA records
        await Promise.race([
          dns.lookup(domain),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('DNS timeout')), this.options.timeout || 5000)
          )
        ])
        exists = true
      } catch (error) {
        // Domain doesn't exist or timeout
        exists = false
      }

      // Determine domain type
      if (exists) {
        domainType = this.categorizeDomain(domain)
      }

      const result = {
        valid: exists,
        exists,
        type: domainType
      }

      // Cache result for 1 hour
      this.dnsCache.set(domain, result)
      setTimeout(() => this.dnsCache.delete(domain), 3600000)

      return result

    } catch (error) {
      return {
        valid: false,
        exists: false,
        type: DomainType.UNKNOWN,
        error: error instanceof Error ? error.message : 'Domain validation failed'
      }
    }
  }

  /**
   * MX record validation
   */
  private async validateMXRecords(domain: string): Promise<{
    valid: boolean;
    records: string[];
    error?: string;
  }> {
    try {
      // Check cache first
      if (this.mxCache.has(domain)) {
        const records = this.mxCache.get(domain) || []
        return { valid: records.length > 0, records }
      }

      const mxRecords = await Promise.race([
        dns.resolveMx(domain),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('MX timeout')), this.options.timeout || 5000)
        )
      ])

      const records = mxRecords
        .sort((a, b) => a.priority - b.priority)
        .map(record => record.exchange)

      // Cache for 30 minutes
      this.mxCache.set(domain, records)
      setTimeout(() => this.mxCache.delete(domain), 1800000)

      return {
        valid: records.length > 0,
        records
      }

    } catch (error) {
      return {
        valid: false,
        records: [],
        error: error instanceof Error ? error.message : 'MX validation failed'
      }
    }
  }

  /**
   * SMTP validation (checks if mailbox exists)
   */
  private async validateSMTP(email: string, domain: string): Promise<{
    valid: boolean;
    deliverable?: boolean;
    error?: string;
  }> {
    try {
      // Get MX records first
      const mxResult = await this.validateMXRecords(domain)
      if (!mxResult.valid || mxResult.records.length === 0) {
        return { valid: false, error: 'No MX records found' }
      }

      // Try connecting to the first MX server
      const mxServer = mxResult.records[0]
      
      return new Promise((resolve) => {
        const socket = new net.Socket()
        let deliverable = false
        
        const cleanup = () => {
          try {
            socket.destroy()
          } catch (e) {
            // Ignore cleanup errors
          }
        }

        const timeout = setTimeout(() => {
          cleanup()
          resolve({ valid: false, error: 'SMTP connection timeout' })
        }, this.options.timeout || 5000)

        socket.connect(25, mxServer, () => {
          socket.write(`EHLO test.com\r\n`)
          socket.write(`MAIL FROM:<test@test.com>\r\n`)
          socket.write(`RCPT TO:<${email}>\r\n`)
        })

        let response = ''
        socket.on('data', (data) => {
          response += data.toString()
          
          // Check for positive response to RCPT TO
          if (response.includes('250') && response.includes('RCPT TO')) {
            deliverable = true
            clearTimeout(timeout)
            cleanup()
            resolve({ valid: true, deliverable: true })
          } else if (response.includes('550') || response.includes('553')) {
            clearTimeout(timeout)
            cleanup()
            resolve({ valid: true, deliverable: false })
          }
        })

        socket.on('error', (error) => {
          clearTimeout(timeout)
          cleanup()
          resolve({ valid: false, error: error.message })
        })
      })

    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : 'SMTP validation failed'
      }
    }
  }

  /**
   * Check if domain is disposable
   */
  private checkDisposable(domain: string): { isDisposable: boolean; service?: string } {
    const isDisposable = DISPOSABLE_DOMAINS.includes(domain.toLowerCase())
    
    if (isDisposable) {
      return { isDisposable: true, service: domain }
    }

    // Check for patterns that might indicate disposable emails
    const disposablePatterns = [
      /temp/i, /disposable/i, /throwaway/i, /fake/i, 
      /test/i, /example/i, /mailinator/i, /10minute/i
    ]
    
    const hasDisposablePattern = disposablePatterns.some(pattern => pattern.test(domain))
    
    return { isDisposable: hasDisposablePattern, service: hasDisposablePattern ? domain : undefined }
  }

  /**
   * Check if email is a role account
   */
  private checkRoleAccount(localPart: string): { isRole: boolean; account?: string } {
    const localLower = localPart.toLowerCase()
    
    const roleAccount = ROLE_ACCOUNTS.find(role => 
      localLower === role || localLower.startsWith(role + '.') || localLower.startsWith(role + '-')
    )
    
    return {
      isRole: !!roleAccount,
      account: roleAccount
    }
  }

  /**
   * Domain reputation analysis
   */
  private async analyzeDomainReputation(domain: string): Promise<{ score: number; risk: RiskLevel }> {
    try {
      // Check cache first
      if (this.reputationCache.has(domain)) {
        const score = this.reputationCache.get(domain)!
        return { score, risk: this.getRiskLevel(score) }
      }

      let score = 50 // Neutral starting point

      // Boost score for known good domains
      if (INDONESIAN_DOMAINS.major_isps.includes(domain)) {
        score += 30
      } else if (INDONESIAN_DOMAINS.corporate.includes(domain)) {
        score += 40
      } else if (INDONESIAN_DOMAINS.educational.includes(domain)) {
        score += 35
      } else if (INDONESIAN_DOMAINS.government.includes(domain)) {
        score += 25
      }

      // Penalty for suspicious patterns
      if (domain.includes('temp') || domain.includes('fake')) {
        score -= 40
      }

      // Age-based scoring (simplified)
      // In a real implementation, you'd query domain age APIs
      
      // TLD-based scoring
      if (domain.endsWith('.id') || domain.endsWith('.co.id')) {
        score += 10 // Indonesian domains
      } else if (domain.endsWith('.gov') || domain.endsWith('.edu')) {
        score += 15 // Government/education
      } else if (domain.endsWith('.tk') || domain.endsWith('.ml')) {
        score -= 20 // Free TLDs often used for spam
      }

      // Ensure score is within bounds
      score = Math.max(0, Math.min(100, score))

      // Cache for 4 hours
      this.reputationCache.set(domain, score)
      setTimeout(() => this.reputationCache.delete(domain), 14400000)

      return { score, risk: this.getRiskLevel(score) }

    } catch (error) {
      return { score: 50, risk: RiskLevel.MEDIUM }
    }
  }

  /**
   * Generate email suggestions for typos
   */
  private generateSuggestions(email: string): string[] {
    const suggestions: string[] = []
    const [localPart, domain] = email.split('@')
    
    if (!domain) return suggestions

    // Common domain typos
    const domainSuggestions = new Map([
      ['gmial.com', 'gmail.com'],
      ['gmai.com', 'gmail.com'],
      ['yahooo.com', 'yahoo.com'],
      ['yahoo.co.idd', 'yahoo.co.id'],
      ['hotmai.com', 'hotmail.com'],
      ['outlok.com', 'outlook.com'],
    ])

    const correctedDomain = domainSuggestions.get(domain.toLowerCase())
    if (correctedDomain) {
      suggestions.push(`${localPart}@${correctedDomain}`)
    }

    // Indonesian domain suggestions
    if (domain.includes('.id') && !domain.includes('.co.id')) {
      suggestions.push(`${localPart}@${domain.replace('.id', '.co.id')}`)
    }

    return suggestions
  }

  /**
   * Categorize domain type
   */
  private categorizeDomain(domain: string): DomainType {
    const domainLower = domain.toLowerCase()

    if (DISPOSABLE_DOMAINS.includes(domainLower)) {
      return DomainType.DISPOSABLE
    }
    
    if (INDONESIAN_DOMAINS.corporate.includes(domainLower)) {
      return DomainType.CORPORATE
    }
    
    if (INDONESIAN_DOMAINS.educational.includes(domainLower)) {
      return DomainType.EDUCATIONAL
    }
    
    if (INDONESIAN_DOMAINS.government.includes(domainLower)) {
      return DomainType.GOVERNMENT
    }
    
    if (INDONESIAN_DOMAINS.major_isps.includes(domainLower)) {
      return DomainType.PERSONAL
    }

    // Pattern-based detection
    if (domainLower.includes('corp') || domainLower.includes('company') || 
        domainLower.includes('biz') || domainLower.endsWith('.co.id')) {
      return DomainType.CORPORATE
    }
    
    if (domainLower.endsWith('.ac.id') || domainLower.includes('university') || 
        domainLower.includes('school')) {
      return DomainType.EDUCATIONAL
    }
    
    if (domainLower.endsWith('.go.id') || domainLower.includes('gov')) {
      return DomainType.GOVERNMENT
    }

    return DomainType.UNKNOWN
  }

  /**
   * Detect country from domain
   */
  private detectCountry(domain: string): string {
    const domainLower = domain.toLowerCase()
    
    if (domainLower.endsWith('.id') || domainLower.endsWith('.co.id') || 
        domainLower.endsWith('.ac.id') || domainLower.endsWith('.go.id') ||
        INDONESIAN_DOMAINS.major_isps.includes(domainLower) ||
        INDONESIAN_DOMAINS.corporate.includes(domainLower)) {
      return 'Indonesia'
    }
    
    // Add more country detection logic here
    return 'unknown'
  }

  /**
   * Detect email provider
   */
  private detectProvider(domain: string): string {
    const domainLower = domain.toLowerCase()
    
    if (['gmail.com'].includes(domainLower)) return 'Google'
    if (['yahoo.com', 'yahoo.co.id'].includes(domainLower)) return 'Yahoo'
    if (['outlook.com', 'hotmail.com'].includes(domainLower)) return 'Microsoft'
    if (['telkom.net.id', 'telkom.co.id'].includes(domainLower)) return 'Telkom'
    if (INDONESIAN_DOMAINS.corporate.includes(domainLower)) return 'Corporate'
    
    return domain
  }

  /**
   * Calculate overall validation score
   */
  private calculateValidationScore(details: ValidationResult['details']): { score: number; isValid: boolean } {
    let score = 0
    
    // Syntax (30 points)
    if (details.syntax.valid) score += 30
    
    // Domain exists (25 points)
    if (details.domain.exists) score += 25
    
    // MX records (20 points)
    if (details.mx.valid && details.mx.records.length > 0) score += 20
    
    // SMTP validation (15 points)
    if (details.smtp.valid && details.smtp.deliverable) score += 15
    else if (details.smtp.valid) score += 5
    
    // Penalties
    if (details.disposable.isDisposable) score -= 30
    if (details.role.isRole) score -= 15
    
    // Reputation bonus/penalty
    const reputationImpact = (details.reputation.score - 50) * 0.2
    score += reputationImpact

    // Ensure score is within bounds
    score = Math.max(0, Math.min(100, score))
    
    // Determine validity threshold
    const isValid = score >= (this.options.strictMode ? 80 : 60) &&
                   details.syntax.valid &&
                   details.domain.exists &&
                   !details.disposable.isDisposable

    return { score: Math.round(score), isValid }
  }

  /**
   * Get risk level from score
   */
  private getRiskLevel(score: number): RiskLevel {
    if (score >= 80) return RiskLevel.LOW
    if (score >= 60) return RiskLevel.MEDIUM
    if (score >= 40) return RiskLevel.HIGH
    return RiskLevel.VERY_HIGH
  }

  /**
   * Finalize result with metadata
   */
  private finalizeResult(result: ValidationResult, startTime: number): ValidationResult {
    result.metadata.processingTimeMs = Date.now() - startTime
    return result
  }

  /**
   * Clear all caches
   */
  clearCache(): void {
    this.dnsCache.clear()
    this.mxCache.clear()
    this.reputationCache.clear()
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    dnsCache: number;
    mxCache: number;
    reputationCache: number;
  } {
    return {
      dnsCache: this.dnsCache.size,
      mxCache: this.mxCache.size,
      reputationCache: this.reputationCache.size
    }
  }
}