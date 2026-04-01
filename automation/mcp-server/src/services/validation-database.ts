import { createClient, SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../types/supabase'
import type { 
  ValidationResult, 
  EmailValidationRecord, 
  DomainReputationRecord,
  ValidationSettingsRecord,
  ValidationMetricsRecord,
  ValidationSettings,
  BulkValidationResult,
  ListHealthMetrics,
  ValidationSummary,
  ValidationHistoryRequest,
  DomainAnalysisResponse,
  JobStatus,
  ValidationType,
  DomainType,
  RiskLevel
} from '../types/validation'
import { ValidationError, ValidationErrorCode } from '../types/validation'

export class ValidationDatabaseService {
  private supabase: SupabaseClient<Database>
  private adminSupabase: SupabaseClient<Database>

  constructor(
    private config: {
      supabase_url: string
      supabase_anon_key: string
      supabase_service_key?: string
    }
  ) {
    this.supabase = createClient(config.supabase_url, config.supabase_anon_key)
    
    if (config.supabase_service_key) {
      this.adminSupabase = createClient(config.supabase_url, config.supabase_service_key)
    } else {
      this.adminSupabase = this.supabase
    }
  }

  /**
   * Save email validation result
   */
  async saveValidationResult(
    workspaceId: string,
    email: string,
    result: ValidationResult,
    validationType: ValidationType = ValidationType.SINGLE
  ): Promise<EmailValidationRecord> {
    try {
      const { data, error } = await this.adminSupabase
        .from('email_validations')
        .upsert({
          workspace_id: workspaceId,
          email: email.toLowerCase().trim(),
          validation_result: result as any,
          confidence_score: result.score,
          validation_type: validationType,
          is_valid: result.isValid,
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (error) {
        throw new ValidationError(
          'Failed to save validation result',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      console.log(`✅ Validation result saved for ${email}: score ${result.score}, valid: ${result.isValid}`)
      return data as EmailValidationRecord

    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError(
        'Database error saving validation result',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Get cached validation result
   */
  async getCachedValidation(
    workspaceId: string,
    email: string,
    maxAgeHours = 24
  ): Promise<ValidationResult | null> {
    try {
      const cutoffTime = new Date()
      cutoffTime.setHours(cutoffTime.getHours() - maxAgeHours)

      const { data, error } = await this.adminSupabase
        .from('email_validations')
        .select('validation_result, created_at')
        .eq('workspace_id', workspaceId)
        .eq('email', email.toLowerCase().trim())
        .gte('created_at', cutoffTime.toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error) {
        console.warn('Error fetching cached validation:', error)
        return null
      }

      if (!data) {
        return null
      }

      console.log(`💾 Cache hit for ${email} (age: ${Math.round((Date.now() - new Date(data.created_at).getTime()) / 1000 / 60)} minutes)`)
      return data.validation_result as ValidationResult

    } catch (error) {
      console.warn('Failed to get cached validation:', error)
      return null
    }
  }

  /**
   * Save or update domain reputation
   */
  async saveDomainReputation(
    domain: string,
    reputationScore: number,
    domainType: DomainType = DomainType.UNKNOWN,
    isDisposable = false,
    mxRecords: string[] = []
  ): Promise<DomainReputationRecord> {
    try {
      const riskLevel = this.calculateRiskLevel(reputationScore)

      const { data, error } = await this.adminSupabase
        .from('domain_reputation')
        .upsert({
          domain: domain.toLowerCase().trim(),
          reputation_score: reputationScore,
          domain_type: domainType,
          risk_level: riskLevel,
          mx_records: mxRecords,
          is_disposable: isDisposable,
          last_checked: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (error) {
        throw new ValidationError(
          'Failed to save domain reputation',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      return data as DomainReputationRecord

    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError(
        'Database error saving domain reputation',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Get domain reputation
   */
  async getDomainReputation(domain: string): Promise<DomainReputationRecord | null> {
    try {
      const { data, error } = await this.adminSupabase
        .from('domain_reputation')
        .select('*')
        .eq('domain', domain.toLowerCase().trim())
        .maybeSingle()

      if (error) {
        console.warn('Error fetching domain reputation:', error)
        return null
      }

      return data as DomainReputationRecord | null

    } catch (error) {
      console.warn('Failed to get domain reputation:', error)
      return null
    }
  }

  /**
   * Get validation settings for workspace
   */
  async getValidationSettings(workspaceId: string): Promise<ValidationSettings> {
    try {
      const { data, error } = await this.adminSupabase
        .from('validation_settings')
        .select('settings')
        .eq('workspace_id', workspaceId)
        .maybeSingle()

      if (error) {
        throw new ValidationError(
          'Failed to get validation settings',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      // Return settings or default values
      const defaultSettings: ValidationSettings = {
        skipSMTP: false,
        skipDNS: false,
        timeout: 5000,
        strictMode: false,
        indonesianOptimized: true,
        autoValidateOnImport: true,
        realTimeValidation: true,
        cacheEnabled: true,
        cacheTTL: 3600,
        enableSuggestions: true,
        blockedDomains: [],
        allowedDomains: [],
        customRoleAccounts: [],
        minimumScore: 60,
        enableNotifications: false
      }

      return data ? { ...defaultSettings, ...data.settings } : defaultSettings

    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError(
        'Database error getting validation settings',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Update validation settings
   */
  async updateValidationSettings(
    workspaceId: string,
    settings: Partial<ValidationSettings>
  ): Promise<ValidationSettings> {
    try {
      // Get current settings first
      const currentSettings = await this.getValidationSettings(workspaceId)
      const newSettings = { ...currentSettings, ...settings }

      const { data, error } = await this.adminSupabase
        .from('validation_settings')
        .upsert({
          workspace_id: workspaceId,
          settings: newSettings as any,
          updated_at: new Date().toISOString()
        })
        .select('settings')
        .single()

      if (error) {
        throw new ValidationError(
          'Failed to update validation settings',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      console.log(`⚙️ Validation settings updated for workspace ${workspaceId}`)
      return data.settings as ValidationSettings

    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError(
        'Database error updating validation settings',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Save bulk validation results
   */
  async saveBulkValidationResults(
    workspaceId: string,
    results: ValidationResult[],
    validationType: ValidationType = ValidationType.BULK
  ): Promise<number> {
    try {
      const batchSize = 100
      let savedCount = 0

      // Process in batches to avoid overwhelming the database
      for (let i = 0; i < results.length; i += batchSize) {
        const batch = results.slice(i, i + batchSize)
        
        const insertData = batch.map(result => ({
          workspace_id: workspaceId,
          email: result.email.toLowerCase().trim(),
          validation_result: result as any,
          confidence_score: result.score,
          validation_type: validationType,
          is_valid: result.isValid
        }))

        const { error } = await this.adminSupabase
          .from('email_validations')
          .upsert(insertData, {
            onConflict: 'workspace_id,email',
            ignoreDuplicates: false
          })

        if (error) {
          console.error(`❌ Batch ${i / batchSize + 1} failed:`, error)
          continue
        }

        savedCount += batch.length
        
        // Small delay to prevent overwhelming the database
        await new Promise(resolve => setTimeout(resolve, 50))
      }

      console.log(`✅ Bulk validation results saved: ${savedCount}/${results.length}`)
      return savedCount

    } catch (error) {
      throw new ValidationError(
        'Database error saving bulk validation results',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Get validation history
   */
  async getValidationHistory(request: ValidationHistoryRequest): Promise<{
    history: EmailValidationRecord[]
    total: number
    hasMore: boolean
  }> {
    try {
      let query = this.adminSupabase
        .from('email_validations')
        .select('*', { count: 'exact' })
        .eq('workspace_id', request.workspaceId)

      // Apply filters
      if (request.email) {
        query = query.eq('email', request.email.toLowerCase().trim())
      }

      if (request.startDate) {
        query = query.gte('created_at', request.startDate.toISOString())
      }

      if (request.endDate) {
        query = query.lte('created_at', request.endDate.toISOString())
      }

      if (request.validOnly) {
        query = query.eq('is_valid', true)
      }

      // Apply pagination
      const limit = Math.min(request.limit || 50, 1000) // Max 1000 records
      const offset = request.offset || 0

      query = query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1)

      const { data, error, count } = await query

      if (error) {
        throw new ValidationError(
          'Failed to get validation history',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      return {
        history: data as EmailValidationRecord[],
        total: count || 0,
        hasMore: (offset + limit) < (count || 0)
      }

    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError(
        'Database error getting validation history',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Get domain analysis
   */
  async getDomainAnalysis(
    workspaceId: string,
    domain: string
  ): Promise<DomainAnalysisResponse> {
    try {
      // Get domain reputation
      const domainRep = await this.getDomainReputation(domain)
      
      // Get validation history for this domain
      const { data: validations, error } = await this.adminSupabase
        .from('email_validations')
        .select('is_valid, confidence_score, created_at')
        .eq('workspace_id', workspaceId)
        .ilike('email', `%@${domain}`)
        .order('created_at', { ascending: false })
        .limit(1000)

      if (error) {
        throw new ValidationError(
          'Failed to get domain analysis',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      // Calculate validation summary
      const summary: ValidationSummary = {
        total: validations.length,
        valid: validations.filter(v => v.is_valid).length,
        invalid: validations.filter(v => !v.is_valid).length,
        disposable: 0, // Would need to analyze validation_result details
        roleAccounts: 0, // Would need to analyze validation_result details
        averageScore: validations.length > 0 
          ? validations.reduce((sum, v) => sum + v.confidence_score, 0) / validations.length
          : 0,
        validationRate: validations.length > 0
          ? (validations.filter(v => v.is_valid).length / validations.length) * 100
          : 0
      }

      // Generate risk factors and recommendations
      const riskFactors = []
      const recommendations = []

      if (domainRep?.is_disposable) {
        riskFactors.push({
          factor: 'Disposable Email Service',
          severity: RiskLevel.VERY_HIGH,
          description: 'This domain is known to provide temporary email services',
          impact: -30
        })
        recommendations.push('Block this domain to improve deliverability')
      }

      if (summary.validationRate < 50) {
        riskFactors.push({
          factor: 'Low Validation Rate',
          severity: RiskLevel.HIGH,
          description: `Only ${summary.validationRate.toFixed(1)}% of emails from this domain are valid`,
          impact: -20
        })
        recommendations.push('Consider excluding emails from this domain in campaigns')
      }

      if (domainRep?.reputation_score && domainRep.reputation_score < 40) {
        riskFactors.push({
          factor: 'Poor Domain Reputation',
          severity: RiskLevel.HIGH,
          description: 'This domain has a low reputation score',
          impact: -15
        })
        recommendations.push('Monitor this domain closely and consider manual review')
      }

      return {
        success: true,
        domain,
        analysis: {
          reputation: {
            score: domainRep?.reputation_score || 50,
            risk: domainRep?.risk_level as RiskLevel || RiskLevel.MEDIUM
          },
          type: domainRep?.domain_type as DomainType || DomainType.UNKNOWN,
          mxRecords: domainRep?.mx_records as string[] || [],
          validationHistory: summary,
          riskFactors,
          recommendations
        }
      }

    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError(
        'Database error getting domain analysis',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Get validation metrics for a workspace
   */
  async getValidationMetrics(
    workspaceId: string,
    days = 30
  ): Promise<ValidationMetricsRecord[]> {
    try {
      const startDate = new Date()
      startDate.setDate(startDate.getDate() - days)

      const { data, error } = await this.adminSupabase
        .from('validation_metrics')
        .select('*')
        .eq('workspace_id', workspaceId)
        .gte('metric_date', startDate.toISOString().split('T')[0])
        .order('metric_date', { ascending: true })

      if (error) {
        throw new ValidationError(
          'Failed to get validation metrics',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      return data as ValidationMetricsRecord[]

    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError(
        'Database error getting validation metrics',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Create validation job
   */
  async createValidationJob(
    workspaceId: string,
    jobType: string,
    totalItems: number,
    jobData: any = {}
  ): Promise<string> {
    try {
      const { data, error } = await this.adminSupabase
        .from('validation_jobs')
        .insert({
          workspace_id: workspaceId,
          job_type: jobType,
          total_items: totalItems,
          job_data: jobData as any,
          status: JobStatus.PENDING
        })
        .select('id')
        .single()

      if (error) {
        throw new ValidationError(
          'Failed to create validation job',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      console.log(`📋 Created validation job ${data.id} for ${totalItems} items`)
      return data.id

    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError(
        'Database error creating validation job',
        ValidationErrorCode.DATABASE_ERROR,
        error
      )
    }
  }

  /**
   * Update validation job progress
   */
  async updateValidationJobProgress(
    jobId: string,
    processedItems: number,
    successfulItems: number,
    failedItems: number,
    status: JobStatus = JobStatus.PROCESSING
  ): Promise<void> {
    try {
      const updateData: any = {
        processed_items: processedItems,
        successful_items: successfulItems,
        failed_items: failedItems,
        status,
        updated_at: new Date().toISOString()
      }

      if (status === JobStatus.PROCESSING && !updateData.started_at) {
        updateData.started_at = new Date().toISOString()
      }

      if (status === JobStatus.COMPLETED || status === JobStatus.FAILED) {
        updateData.completed_at = new Date().toISOString()
      }

      const { error } = await this.adminSupabase
        .from('validation_jobs')
        .update(updateData)
        .eq('id', jobId)

      if (error) {
        throw new ValidationError(
          'Failed to update validation job',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

    } catch (error) {
      if (error instanceof ValidationError) throw error
      console.error('Database error updating validation job:', error)
    }
  }

  /**
   * Get list health metrics
   */
  async getListHealthMetrics(listId: string): Promise<ListHealthMetrics | null> {
    try {
      const { data, error } = await this.adminSupabase
        .from('list_health')
        .select('*')
        .eq('list_id', listId)
        .maybeSingle()

      if (error) {
        console.warn('Error fetching list health:', error)
        return null
      }

      if (!data) {
        return null
      }

      return {
        totalContacts: data.total_contacts,
        validEmails: data.valid_contacts,
        invalidEmails: data.invalid_contacts,
        disposableEmails: data.disposable_contacts,
        roleAccounts: data.role_contacts,
        averageScore: 0, // Would calculate from contact data
        healthScore: data.health_score,
        deliverabilityPrediction: data.deliverability_prediction || 0,
        riskDistribution: data.risk_distribution as any || {
          low: 0,
          medium: 0,
          high: 0,
          veryHigh: 0
        }
      }

    } catch (error) {
      console.warn('Failed to get list health metrics:', error)
      return null
    }
  }

  /**
   * Calculate risk level from score
   */
  private calculateRiskLevel(score: number): RiskLevel {
    if (score >= 80) return RiskLevel.LOW
    if (score >= 60) return RiskLevel.MEDIUM
    if (score >= 40) return RiskLevel.HIGH
    return RiskLevel.VERY_HIGH
  }

  /**
   * Clean up old validation records (housekeeping)
   */
  async cleanupOldValidations(days = 90): Promise<number> {
    try {
      const cutoffDate = new Date()
      cutoffDate.setDate(cutoffDate.getDate() - days)

      const { error, count } = await this.adminSupabase
        .from('email_validations')
        .delete()
        .lt('created_at', cutoffDate.toISOString())

      if (error) {
        throw new ValidationError(
          'Failed to cleanup old validations',
          ValidationErrorCode.DATABASE_ERROR,
          error
        )
      }

      console.log(`🧹 Cleaned up ${count || 0} old validation records`)
      return count || 0

    } catch (error) {
      console.error('Error cleaning up old validations:', error)
      return 0
    }
  }
}