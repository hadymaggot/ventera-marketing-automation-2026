import { z } from 'zod'
import { EmailValidationEngine, ValidationOptions } from '../services/email-validation'
import { ValidationDatabaseService } from '../services/validation-database'
import type { 
  ValidationResult,
  ValidateSingleEmailRequest,
  ValidateSingleEmailResponse,
  ValidateBulkEmailsRequest,
  ValidateBulkEmailsResponse,
  ValidationHistoryRequest,
  ValidationHistoryResponse,
  DomainAnalysisRequest,
  UpdateValidationSettingsRequest,
  UpdateValidationSettingsResponse,
  RealTimeValidationRequest,
  RealTimeValidationResponse,
  ListHealthRequest,
  ListHealthResponse,
  CampaignValidationRequest,
  CampaignValidationResponse,
  ValidationType,
  JobStatus,
  ValidationSummary,
  BulkValidationResult
} from '../types/validation'

// Validation schemas
const ValidateSingleEmailSchema = z.object({
  email: z.string().email('Invalid email format'),
  workspaceId: z.string().uuid('Invalid workspace ID'),
  options: z.object({
    skipSMTP: z.boolean().optional(),
    skipDNS: z.boolean().optional(),
    timeout: z.number().min(1000).max(30000).optional(),
    enableSuggestions: z.boolean().optional(),
    strictMode: z.boolean().optional(),
    indonesianOptimized: z.boolean().optional()
  }).optional()
})

const ValidateBulkEmailsSchema = z.object({
  emails: z.array(z.string().email()).min(1).max(10000),
  workspaceId: z.string().uuid('Invalid workspace ID'),
  options: z.object({
    skipSMTP: z.boolean().optional(),
    skipDNS: z.boolean().optional(),
    timeout: z.number().min(1000).max(30000).optional(),
    enableSuggestions: z.boolean().optional(),
    strictMode: z.boolean().optional(),
    indonesianOptimized: z.boolean().optional()
  }).optional(),
  batchSize: z.number().min(10).max(500).optional(),
  concurrency: z.number().min(1).max(50).optional(),
  saveToHistory: z.boolean().optional()
})

const ValidationHistorySchema = z.object({
  workspaceId: z.string().uuid('Invalid workspace ID'),
  email: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  limit: z.number().min(1).max(1000).optional(),
  offset: z.number().min(0).optional(),
  validOnly: z.boolean().optional()
})

const DomainAnalysisSchema = z.object({
  domain: z.string().min(1),
  workspaceId: z.string().uuid('Invalid workspace ID'),
  detailed: z.boolean().optional()
})

const UpdateValidationSettingsSchema = z.object({
  workspaceId: z.string().uuid('Invalid workspace ID'),
  settings: z.object({
    skipSMTP: z.boolean().optional(),
    skipDNS: z.boolean().optional(),
    timeout: z.number().min(1000).max(30000).optional(),
    strictMode: z.boolean().optional(),
    indonesianOptimized: z.boolean().optional(),
    autoValidateOnImport: z.boolean().optional(),
    realTimeValidation: z.boolean().optional(),
    cacheEnabled: z.boolean().optional(),
    cacheTTL: z.number().min(300).max(86400).optional(),
    enableSuggestions: z.boolean().optional(),
    blockedDomains: z.array(z.string()).optional(),
    allowedDomains: z.array(z.string()).optional(),
    customRoleAccounts: z.array(z.string()).optional(),
    minimumScore: z.number().min(0).max(100).optional(),
    enableNotifications: z.boolean().optional()
  })
})

const RealTimeValidationSchema = z.object({
  email: z.string().email('Invalid email format'),
  workspaceId: z.string().uuid('Invalid workspace ID'),
  context: z.enum(['contact_creation', 'csv_import', 'campaign_creation', 'list_update', 'manual_validation']).optional()
})

const ListHealthSchema = z.object({
  listId: z.string().uuid('Invalid list ID'),
  workspaceId: z.string().uuid('Invalid workspace ID'),
  forceRefresh: z.boolean().optional()
})

const CampaignValidationSchema = z.object({
  campaignId: z.string().uuid('Invalid campaign ID'),
  workspaceId: z.string().uuid('Invalid workspace ID'),
  validateContacts: z.boolean().optional(),
  optimizeDeliverability: z.boolean().optional()
})

export class EmailValidationTools {
  private validationEngine: EmailValidationEngine
  private database: ValidationDatabaseService

  constructor(
    private config: {
      supabase_url: string
      supabase_anon_key: string
      supabase_service_key?: string
    }
  ) {
    this.database = new ValidationDatabaseService(config)
    
    // Initialize validation engine with default settings
    this.validationEngine = new EmailValidationEngine({
      skipSMTP: false,
      skipDNS: false,
      timeout: 5000,
      enableSuggestions: true,
      strictMode: false,
      indonesianOptimized: true
    })
  }

  /**
   * Validate single email
   */
  async validateSingleEmail(params: any): Promise<ValidateSingleEmailResponse> {
    const startTime = Date.now()
    
    try {
      const { email, workspaceId, options } = ValidateSingleEmailSchema.parse(params)
      
      // Get workspace validation settings
      const settings = await this.database.getValidationSettings(workspaceId)
      
      // Check cache first if enabled
      let result: ValidationResult | null = null
      let cached = false
      
      if (settings.cacheEnabled) {
        result = await this.database.getCachedValidation(
          workspaceId, 
          email, 
          settings.cacheTTL / 3600 // Convert seconds to hours
        )
        cached = !!result
      }
      
      // Perform validation if not cached
      if (!result) {
        const validationOptions: ValidationOptions = {
          ...settings,
          ...options // Override with request-specific options
        }
        
        // Create new engine instance with current settings
        const engine = new EmailValidationEngine(validationOptions)
        result = await engine.validateEmail(email)
        
        // Save to database
        await this.database.saveValidationResult(
          workspaceId,
          email,
          result,
          ValidationType.SINGLE
        )
      }
      
      const processingTime = Date.now() - startTime
      
      console.log(`✅ Single email validation completed: ${email} (${processingTime}ms, cached: ${cached})`)
      
      return {
        success: true,
        result,
        cached,
        processingTimeMs: processingTime
      }

    } catch (error) {
      console.error('❌ Single email validation failed:', error)
      
      if (error instanceof z.ZodError) {
        throw new Error(`Validation error: ${error.errors.map(e => e.message).join(', ')}`)
      }
      
      throw new Error(`Email validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Validate bulk emails
   */
  async validateBulkEmails(params: any): Promise<ValidateBulkEmailsResponse> {
    try {
      const { 
        emails, 
        workspaceId, 
        options, 
        batchSize = 100, 
        concurrency = 10,
        saveToHistory = true 
      } = ValidateBulkEmailsSchema.parse(params)
      
      console.log(`🚀 Starting bulk validation of ${emails.length} emails`)
      
      // Create validation job
      const jobId = await this.database.createValidationJob(
        workspaceId,
        'bulk_validation',
        emails.length,
        { emails: emails.length, options, batchSize, concurrency }
      )
      
      // Get workspace settings
      const settings = await this.database.getValidationSettings(workspaceId)
      const validationOptions: ValidationOptions = { ...settings, ...options }
      
      // Start validation in background
      this.performBulkValidation(
        jobId,
        workspaceId,
        emails,
        validationOptions,
        batchSize,
        concurrency,
        saveToHistory
      ).catch(error => {
        console.error('❌ Bulk validation failed:', error)
        this.database.updateValidationJobProgress(
          jobId, 
          emails.length, 
          0, 
          emails.length, 
          JobStatus.FAILED
        )
      })
      
      return {
        success: true,
        jobId,
        status: JobStatus.PENDING,
        estimatedCompletionTime: Math.ceil(emails.length / 10) // Rough estimate: 10 emails/second
      }

    } catch (error) {
      console.error('❌ Bulk email validation setup failed:', error)
      
      if (error instanceof z.ZodError) {
        throw new Error(`Validation error: ${error.errors.map(e => e.message).join(', ')}`)
      }
      
      throw new Error(`Bulk validation setup failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Get validation history
   */
  async getValidationHistory(params: any): Promise<ValidationHistoryResponse> {
    try {
      const validatedParams = ValidationHistorySchema.parse(params)
      
      const request: ValidationHistoryRequest = {
        ...validatedParams,
        startDate: validatedParams.startDate ? new Date(validatedParams.startDate) : undefined,
        endDate: validatedParams.endDate ? new Date(validatedParams.endDate) : undefined
      }
      
      const { history, total, hasMore } = await this.database.getValidationHistory(request)
      
      return {
        success: true,
        history,
        total,
        pagination: {
          limit: validatedParams.limit || 50,
          offset: validatedParams.offset || 0,
          hasMore
        }
      }

    } catch (error) {
      console.error('❌ Get validation history failed:', error)
      
      if (error instanceof z.ZodError) {
        throw new Error(`Validation error: ${error.errors.map(e => e.message).join(', ')}`)
      }
      
      throw new Error(`Get validation history failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Analyze domain
   */
  async analyzeDomain(params: any) {
    try {
      const { domain, workspaceId, detailed = false } = DomainAnalysisSchema.parse(params)
      
      const analysis = await this.database.getDomainAnalysis(workspaceId, domain)
      
      // If detailed analysis requested, perform additional checks
      if (detailed) {
        const engine = new EmailValidationEngine()
        // Could add more detailed domain analysis here
      }
      
      return analysis

    } catch (error) {
      console.error('❌ Domain analysis failed:', error)
      
      if (error instanceof z.ZodError) {
        throw new Error(`Validation error: ${error.errors.map(e => e.message).join(', ')}`)
      }
      
      throw new Error(`Domain analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Update validation settings
   */
  async updateValidationSettings(params: any): Promise<UpdateValidationSettingsResponse> {
    try {
      const { workspaceId, settings } = UpdateValidationSettingsSchema.parse(params)
      
      const updatedSettings = await this.database.updateValidationSettings(workspaceId, settings)
      
      return {
        success: true,
        settings: updatedSettings,
        message: 'Validation settings updated successfully'
      }

    } catch (error) {
      console.error('❌ Update validation settings failed:', error)
      
      if (error instanceof z.ZodError) {
        throw new Error(`Validation error: ${error.errors.map(e => e.message).join(', ')}`)
      }
      
      throw new Error(`Update validation settings failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Real-time validation (lightweight)
   */
  async realTimeValidation(params: any): Promise<RealTimeValidationResponse> {
    const startTime = Date.now()
    
    try {
      const { email, workspaceId, context } = RealTimeValidationSchema.parse(params)
      
      // Get cached result first for speed
      const cachedResult = await this.database.getCachedValidation(workspaceId, email, 1) // 1 hour cache
      
      if (cachedResult) {
        return {
          valid: cachedResult.isValid,
          score: cachedResult.score,
          suggestions: cachedResult.details.suggestions,
          warnings: this.generateWarnings(cachedResult),
          processingTimeMs: Date.now() - startTime
        }
      }
      
      // Perform lightweight validation (syntax + basic checks)
      const engine = new EmailValidationEngine({
        skipSMTP: true, // Skip slow SMTP checks for real-time
        skipDNS: false,
        timeout: 2000, // Shorter timeout for real-time
        enableSuggestions: true,
        indonesianOptimized: true
      })
      
      const result = await engine.validateEmail(email)
      
      // Save result for future cache hits
      this.database.saveValidationResult(
        workspaceId,
        email,
        result,
        ValidationType.REALTIME
      ).catch(error => console.warn('Failed to save real-time validation:', error))
      
      return {
        valid: result.isValid,
        score: result.score,
        suggestions: result.details.suggestions,
        warnings: this.generateWarnings(result),
        processingTimeMs: Date.now() - startTime
      }

    } catch (error) {
      console.error('❌ Real-time validation failed:', error)
      
      return {
        valid: false,
        score: 0,
        suggestions: [],
        warnings: ['Validation service temporarily unavailable'],
        processingTimeMs: Date.now() - startTime
      }
    }
  }

  /**
   * Get list health
   */
  async getListHealth(params: any): Promise<ListHealthResponse> {
    try {
      const { listId, workspaceId, forceRefresh = false } = ListHealthSchema.parse(params)
      
      // Get cached health metrics
      let health = await this.database.getListHealthMetrics(listId)
      
      if (!health || forceRefresh) {
        // TODO: Calculate fresh list health metrics
        // This would involve querying all contacts in the list and their validation status
        console.log(`🔄 Refreshing list health for ${listId}...`)
      }
      
      const recommendations = []
      
      if (health) {
        // Generate recommendations based on health metrics
        if (health.healthScore < 70) {
          recommendations.push({
            type: 'cleanup' as const,
            priority: 'high' as const,
            title: 'List Health Issues Detected',
            description: 'Your list health score is below 70%',
            action: 'Remove invalid emails to improve deliverability',
            impact: 'Improved inbox placement and sender reputation'
          })
        }
        
        if (health.disposableEmails > health.totalContacts * 0.1) {
          recommendations.push({
            type: 'cleanup' as const,
            priority: 'medium' as const,
            title: 'High Disposable Email Rate',
            description: 'More than 10% of emails are from disposable services',
            action: 'Exclude disposable emails from campaigns',
            impact: 'Reduced bounce rate and improved engagement'
          })
        }
      }
      
      return {
        success: true,
        listId,
        health: health || {
          totalContacts: 0,
          validEmails: 0,
          invalidEmails: 0,
          disposableEmails: 0,
          roleAccounts: 0,
          averageScore: 0,
          healthScore: 0,
          deliverabilityPrediction: 0,
          riskDistribution: {
            low: 0,
            medium: 0,
            high: 0,
            veryHigh: 0
          }
        },
        recommendations,
        lastUpdated: new Date()
      }

    } catch (error) {
      console.error('❌ Get list health failed:', error)
      
      if (error instanceof z.ZodError) {
        throw new Error(`Validation error: ${error.errors.map(e => e.message).join(', ')}`)
      }
      
      throw new Error(`Get list health failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Validate campaign
   */
  async validateCampaign(params: any): Promise<CampaignValidationResponse> {
    try {
      const { campaignId, workspaceId, validateContacts = true, optimizeDeliverability = true } = CampaignValidationSchema.parse(params)
      
      // TODO: Implement campaign validation
      // This would check all contacts in the campaign list and provide optimization suggestions
      
      const mockValidation = {
        totalContacts: 0,
        validContacts: 0,
        invalidContacts: 0,
        disposableContacts: 0,
        roleContacts: 0,
        predictedDeliverability: 85,
        riskScore: 25,
        readinessScore: 75
      }
      
      const optimizations = []
      
      if (optimizeDeliverability) {
        optimizations.push({
          type: 'exclude_invalid' as const,
          description: 'Exclude invalid email addresses',
          impact: 'Improved deliverability rate',
          action: 'Automatically exclude emails with validation score < 60',
          estimatedImprovement: 15
        })
      }
      
      return {
        success: true,
        campaignId,
        validation: mockValidation,
        optimizations
      }

    } catch (error) {
      console.error('❌ Campaign validation failed:', error)
      
      if (error instanceof z.ZodError) {
        throw new Error(`Validation error: ${error.errors.map(e => e.message).join(', ')}`)
      }
      
      throw new Error(`Campaign validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Perform bulk validation in background
   */
  private async performBulkValidation(
    jobId: string,
    workspaceId: string,
    emails: string[],
    options: ValidationOptions,
    batchSize: number,
    concurrency: number,
    saveToHistory: boolean
  ): Promise<void> {
    console.log(`📊 Starting bulk validation job ${jobId}`)
    
    try {
      // Update job status to processing
      await this.database.updateValidationJobProgress(
        jobId, 0, 0, 0, JobStatus.PROCESSING
      )
      
      // Create validation engine
      const engine = new EmailValidationEngine(options)
      
      // Perform validation
      const results = await engine.validateBulkEmails(emails, batchSize, concurrency)
      
      // Save results to database if requested
      if (saveToHistory) {
        await this.database.saveBulkValidationResults(
          workspaceId, 
          results, 
          ValidationType.BULK
        )
      }
      
      // Calculate summary
      const summary: ValidationSummary = {
        total: results.length,
        valid: results.filter(r => r.isValid).length,
        invalid: results.filter(r => !r.isValid).length,
        disposable: results.filter(r => r.details.disposable.isDisposable).length,
        roleAccounts: results.filter(r => r.details.role.isRole).length,
        averageScore: results.reduce((sum, r) => sum + r.score, 0) / results.length,
        validationRate: (results.filter(r => r.isValid).length / results.length) * 100
      }
      
      // Update job as completed
      await this.database.updateValidationJobProgress(
        jobId, 
        results.length, 
        summary.valid, 
        summary.invalid, 
        JobStatus.COMPLETED
      )
      
      console.log(`✅ Bulk validation job ${jobId} completed successfully`)
      
    } catch (error) {
      console.error(`❌ Bulk validation job ${jobId} failed:`, error)
      
      await this.database.updateValidationJobProgress(
        jobId, 
        emails.length, 
        0, 
        emails.length, 
        JobStatus.FAILED
      )
    }
  }

  /**
   * Generate warnings based on validation result
   */
  private generateWarnings(result: ValidationResult): string[] {
    const warnings: string[] = []
    
    if (result.details.disposable.isDisposable) {
      warnings.push('This appears to be a disposable email address')
    }
    
    if (result.details.role.isRole) {
      warnings.push('This appears to be a role-based email account')
    }
    
    if (result.score < 60) {
      warnings.push('Low validation score - email may not be deliverable')
    }
    
    if (!result.details.mx.valid) {
      warnings.push('Domain does not have valid MX records')
    }
    
    if (result.details.reputation.risk === 'very_high') {
      warnings.push('Domain has a poor reputation score')
    }
    
    return warnings
  }
}