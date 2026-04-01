import { DatabaseService } from './database'
import { CSVParserService } from './csv-parser'
import type { 
  AuthSession, 
  LoginCredentials,
  Lead,
  BulkUploadOptions,
  CreateCampaignData,
  CreateTemplateData,
  ScheduleCampaignData,
  UploadResult,
  CampaignResult,
  TemplateResult,
  CampaignStats,
  EmailPerformance,
  SalesLinkError
} from '../types/mcp'

export class SalesLinkAPIService {
  private database: DatabaseService
  private csvParser: CSVParserService
  private currentSession: AuthSession | null = null

  constructor(config: {
    supabase_url: string
    supabase_anon_key: string
    supabase_service_key?: string
  }) {
    this.database = new DatabaseService(config)
    this.csvParser = new CSVParserService()
  }

  /**
   * Authenticate dengan SalesLink
   */
  async login(credentials: LoginCredentials): Promise<AuthSession> {
    try {
      const session = await this.database.authenticate(
        credentials.email,
        credentials.password,
        credentials.workspace_slug
      )

      this.currentSession = session
      return session
    } catch (error) {
      throw new SalesLinkError('Login failed', 'LOGIN_ERROR', error)
    }
  }

  /**
   * Check apakah sudah authenticated
   */
  private ensureAuthenticated(): void {
    if (!this.currentSession || Date.now() > this.currentSession.expires_at) {
      throw new SalesLinkError('Not authenticated or session expired', 'AUTH_REQUIRED')
    }
  }

  /**
   * Upload leads dari CSV content atau array
   * Support massive upload dengan batch processing
   */
  async uploadLeads(
    input: string | Lead[],
    options: BulkUploadOptions
  ): Promise<UploadResult> {
    this.ensureAuthenticated()

    try {
      let leads: Lead[]
      let parseErrors: Array<{ row: number; errors: string[] }> = []

      // Parse input
      if (typeof input === 'string') {
        const parseResult = await this.csvParser.parseCSVContent(input)
        leads = parseResult.leads
        parseErrors = parseResult.errors

        console.log(`📊 CSV parsing completed: ${parseResult.summary.valid_leads} valid, ${parseResult.summary.invalid_leads} invalid from ${parseResult.summary.total_rows} total rows`)
      } else {
        leads = input
      }

      if (leads.length === 0) {
        return {
          success: true,
          processed: 0,
          imported: 0,
          duplicates: 0,
          errors: parseErrors.length,
          error_details: parseErrors.map(pe => ({
            row: pe.row,
            email: 'N/A',
            error: pe.errors.join('; ')
          }))
        }
      }

      // Create list if specified
      let listId = options.list_id
      if (!listId) {
        const timestamp = new Date().toISOString().slice(0, 19)
        const list = await this.database.createList(
          options.workspace_id,
          `Imported Leads ${timestamp}`,
          `Automatically created for bulk import on ${timestamp}`
        )
        listId = list.id
        console.log(`📝 Created new list: ${list.name} (${listId})`)
      }

      // Bulk upload contacts
      console.log(`🚀 Starting bulk upload of ${leads.length} leads in batches of ${options.batch_size}`)
      
      const uploadResult = await this.database.bulkCreateContacts(
        options.workspace_id,
        leads,
        options.batch_size
      )

      // Add imported contacts to list
      if (uploadResult.imported > 0) {
        // Get the imported contact IDs (simplified - in real implementation would need to track IDs)
        const { data: importedContacts } = await this.database['adminSupabase']
          .from('contacts')
          .select('id')
          .eq('workspace_id', options.workspace_id)
          .in('email', leads.map(l => l.email))

        if (importedContacts && importedContacts.length > 0) {
          await this.database.addContactsToList(
            listId,
            importedContacts.map(c => c.id)
          )
          console.log(`✅ Added ${importedContacts.length} contacts to list ${listId}`)
        }
      }

      // Combine parse errors and upload errors
      const allErrors = [
        ...parseErrors.map(pe => ({
          row: pe.row,
          email: 'N/A',
          error: pe.errors.join('; ')
        })),
        ...uploadResult.errors
      ]

      console.log(`✅ Upload completed: ${uploadResult.imported} imported, ${uploadResult.duplicates} duplicates, ${allErrors.length} errors`)

      return {
        success: true,
        processed: uploadResult.processed + parseErrors.length,
        imported: uploadResult.imported,
        duplicates: uploadResult.duplicates,
        errors: allErrors.length,
        error_details: allErrors.slice(0, 100) // Limit error details untuk performance
      }

    } catch (error) {
      console.error('❌ Upload failed:', error)
      throw new SalesLinkError('Upload failed', 'UPLOAD_ERROR', error)
    }
  }

  /**
   * Create email campaign
   */
  async createCampaign(campaignData: CreateCampaignData): Promise<CampaignResult> {
    this.ensureAuthenticated()

    try {
      const campaign = await this.database.createCampaign({
        workspace_id: campaignData.workspace_id,
        name: campaignData.name,
        list_id: campaignData.list_id,
        sequence_id: campaignData.sequence_id,
        sender_account_ids: campaignData.sender_account_ids,
        scheduled_start: campaignData.scheduled_start,
        throttle_per_hour: campaignData.throttle_per_hour,
        time_window_start: campaignData.time_window_start,
        time_window_end: campaignData.time_window_end,
        skip_weekends: campaignData.skip_weekends,
        timezone: campaignData.timezone
      })

      console.log(`✅ Campaign created: ${campaign.name} (${campaign.id})`)

      return {
        success: true,
        campaign_id: campaign.id,
        campaign_name: campaign.name,
        status: campaign.status || 'draft',
        scheduled_start: campaign.scheduled_start || undefined
      }

    } catch (error) {
      console.error('❌ Campaign creation failed:', error)
      throw new SalesLinkError('Campaign creation failed', 'CREATE_CAMPAIGN_ERROR', error)
    }
  }

  /**
   * Schedule campaign untuk delayed start
   */
  async scheduleCampaign(scheduleData: ScheduleCampaignData): Promise<CampaignResult> {
    this.ensureAuthenticated()

    try {
      const { data: campaign, error } = await this.database['adminSupabase']
        .from('campaigns')
        .update({
          scheduled_start: scheduleData.scheduled_start,
          timezone: scheduleData.timezone,
          status: 'scheduled'
        })
        .eq('id', scheduleData.campaign_id)
        .eq('workspace_id', this.currentSession!.workspace_id)
        .select()
        .single()

      if (error || !campaign) {
        throw new SalesLinkError('Campaign not found or update failed', 'CAMPAIGN_NOT_FOUND', error)
      }

      console.log(`⏰ Campaign scheduled: ${campaign.name} for ${scheduleData.scheduled_start}`)

      return {
        success: true,
        campaign_id: campaign.id,
        campaign_name: campaign.name,
        status: campaign.status,
        scheduled_start: campaign.scheduled_start
      }

    } catch (error) {
      console.error('❌ Campaign scheduling failed:', error)
      throw new SalesLinkError('Campaign scheduling failed', 'SCHEDULE_CAMPAIGN_ERROR', error)
    }
  }

  /**
   * Create email template
   */
  async createTemplate(templateData: CreateTemplateData): Promise<TemplateResult> {
    this.ensureAuthenticated()

    try {
      // Convert variables array to JSON if provided
      const variables = templateData.variables ? templateData.variables : null

      const template = await this.database.createTemplate({
        workspace_id: templateData.workspace_id,
        name: templateData.name,
        subject: templateData.subject,
        body_text: templateData.body_text,
        body_html: templateData.body_html,
        variables
      })

      console.log(`✅ Template created: ${template.name} (${template.id})`)

      return {
        success: true,
        template_id: template.id,
        template_name: template.name
      }

    } catch (error) {
      console.error('❌ Template creation failed:', error)
      throw new SalesLinkError('Template creation failed', 'CREATE_TEMPLATE_ERROR', error)
    }
  }

  /**
   * Get campaign statistics
   */
  async getCampaignStats(campaignId: string): Promise<CampaignStats> {
    this.ensureAuthenticated()

    try {
      const stats = await this.database.getCampaignStats(campaignId)
      
      console.log(`📊 Retrieved stats for campaign ${campaignId}:`, {
        sends: stats.total_sends,
        opens: stats.opened,
        clicks: stats.clicked,
        open_rate: `${stats.open_rate.toFixed(1)}%`
      })

      return stats

    } catch (error) {
      console.error('❌ Failed to get campaign stats:', error)
      throw new SalesLinkError('Failed to get campaign stats', 'GET_STATS_ERROR', error)
    }
  }

  /**
   * Get email performance analytics
   */
  async getEmailPerformance(
    workspaceId: string, 
    startDate: string, 
    endDate: string
  ): Promise<EmailPerformance> {
    this.ensureAuthenticated()

    try {
      const performance = await this.database.getEmailPerformance(workspaceId, startDate, endDate)
      
      console.log(`📈 Retrieved email performance for workspace ${workspaceId}:`, {
        campaigns: performance.campaigns.length,
        total_sends: performance.overall_stats.total_sends,
        overall_open_rate: `${performance.overall_stats.open_rate.toFixed(1)}%`
      })

      return performance

    } catch (error) {
      console.error('❌ Failed to get email performance:', error)
      throw new SalesLinkError('Failed to get email performance', 'GET_PERFORMANCE_ERROR', error)
    }
  }

  /**
   * Start campaign manually (for immediate sending)
   */
  async startCampaign(campaignId: string): Promise<CampaignResult> {
    this.ensureAuthenticated()

    try {
      const { data: campaign, error } = await this.database['adminSupabase']
        .from('campaigns')
        .update({
          status: 'sending',
          started_at: new Date().toISOString()
        })
        .eq('id', campaignId)
        .eq('workspace_id', this.currentSession!.workspace_id)
        .select()
        .single()

      if (error || !campaign) {
        throw new SalesLinkError('Campaign not found or update failed', 'CAMPAIGN_NOT_FOUND', error)
      }

      // Trigger campaign dispatcher (in real implementation)
      console.log(`🚀 Campaign started: ${campaign.name} (${campaign.id})`)

      return {
        success: true,
        campaign_id: campaign.id,
        campaign_name: campaign.name,
        status: campaign.status
      }

    } catch (error) {
      console.error('❌ Failed to start campaign:', error)
      throw new SalesLinkError('Failed to start campaign', 'START_CAMPAIGN_ERROR', error)
    }
  }

  /**
   * Pause campaign
   */
  async pauseCampaign(campaignId: string): Promise<CampaignResult> {
    this.ensureAuthenticated()

    try {
      const { data: campaign, error } = await this.database['adminSupabase']
        .from('campaigns')
        .update({ status: 'paused' })
        .eq('id', campaignId)
        .eq('workspace_id', this.currentSession!.workspace_id)
        .select()
        .single()

      if (error || !campaign) {
        throw new SalesLinkError('Campaign not found or update failed', 'CAMPAIGN_NOT_FOUND', error)
      }

      console.log(`⏸️ Campaign paused: ${campaign.name} (${campaign.id})`)

      return {
        success: true,
        campaign_id: campaign.id,
        campaign_name: campaign.name,
        status: campaign.status
      }

    } catch (error) {
      console.error('❌ Failed to pause campaign:', error)
      throw new SalesLinkError('Failed to pause campaign', 'PAUSE_CAMPAIGN_ERROR', error)
    }
  }

  /**
   * Get current session info
   */
  getCurrentSession(): AuthSession | null {
    return this.currentSession
  }

  /**
   * Logout dan clear session
   */
  logout(): void {
    this.currentSession = null
    console.log('👋 Logged out from SalesLink')
  }
}