import { createClient, SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../types/supabase'
import type { Contact, Campaign, Template, List, CampaignSend, SenderAccount } from '../types/database'
import { SalesLinkError } from '../types/mcp'

export class DatabaseService {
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

  async authenticate(email: string, password: string, workspaceSlug?: string) {
    try {
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email,
        password
      })

      if (error) {
        throw new SalesLinkError('Authentication failed', 'AUTH_ERROR', error)
      }

      // Get user's workspace
      let workspace_id: string

      if (workspaceSlug) {
        const { data: workspace, error: workspaceError } = await this.supabase
          .from('workspaces')
          .select('id')
          .eq('slug', workspaceSlug)
          .single()

        if (workspaceError || !workspace) {
          throw new SalesLinkError('Workspace not found', 'WORKSPACE_NOT_FOUND', workspaceError)
        }

        workspace_id = workspace.id
      } else {
        // Get first workspace for user
        const { data: membership, error: membershipError } = await this.supabase
          .from('workspace_members')
          .select('workspace_id')
          .eq('user_id', data.user.id)
          .limit(1)
          .single()

        if (membershipError || !membership) {
          throw new SalesLinkError('No workspace found for user', 'NO_WORKSPACE', membershipError)
        }

        workspace_id = membership.workspace_id
      }

      return {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        workspace_id,
        user_id: data.user.id,
        expires_at: Date.now() + (3600 * 1000) // 1 hour
      }
    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Database connection failed', 'DB_ERROR', error)
    }
  }

  async createContact(workspaceId: string, contactData: Partial<Contact>): Promise<Contact> {
    try {
      const { data, error } = await this.adminSupabase
        .from('contacts')
        .insert({
          workspace_id: workspaceId,
          email: contactData.email!,
          first_name: contactData.first_name,
          last_name: contactData.last_name,
          name: contactData.name || `${contactData.first_name || ''} ${contactData.last_name || ''}`.trim(),
          company: contactData.company,
          title: contactData.title,
          city: contactData.city,
          state: contactData.state,
          country: contactData.country,
          linkedin_url: contactData.linkedin_url,
          organization_name: contactData.organization_name,
          custom_1: contactData.custom_1,
          custom_2: contactData.custom_2,
          custom_3: contactData.custom_3,
          custom_4: contactData.custom_4,
          custom_5: contactData.custom_5,
          ai_generation_status: 'pending',
          verification_status: 'pending'
        })
        .select()
        .single()

      if (error) {
        throw new SalesLinkError('Failed to create contact', 'CREATE_CONTACT_ERROR', error)
      }

      return data
    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Database error creating contact', 'DB_ERROR', error)
    }
  }

  async bulkCreateContacts(workspaceId: string, contacts: Partial<Contact>[], batchSize = 100): Promise<{
    processed: number
    imported: number
    duplicates: number
    errors: Array<{ row: number; email: string; error: string }>
  }> {
    const results = {
      processed: 0,
      imported: 0,
      duplicates: 0,
      errors: [] as Array<{ row: number; email: string; error: string }>
    }

    // Process in batches to handle massive uploads
    for (let i = 0; i < contacts.length; i += batchSize) {
      const batch = contacts.slice(i, i + batchSize)
      
      try {
        const insertData = batch.map((contact, index) => ({
          workspace_id: workspaceId,
          email: contact.email!,
          first_name: contact.first_name,
          last_name: contact.last_name,
          name: contact.name || `${contact.first_name || ''} ${contact.last_name || ''}`.trim(),
          company: contact.company,
          title: contact.title,
          city: contact.city,
          state: contact.state,
          country: contact.country,
          linkedin_url: contact.linkedin_url,
          organization_name: contact.organization_name,
          custom_1: contact.custom_1,
          custom_2: contact.custom_2,
          custom_3: contact.custom_3,
          custom_4: contact.custom_4,
          custom_5: contact.custom_5,
          ai_generation_status: 'pending',
          verification_status: 'pending'
        }))

        // Use upsert to handle duplicates
        const { data, error } = await this.adminSupabase
          .from('contacts')
          .upsert(insertData, {
            onConflict: 'workspace_id,email',
            ignoreDuplicates: false
          })
          .select('id,email')

        if (error) {
          // Handle individual errors
          batch.forEach((contact, index) => {
            results.errors.push({
              row: i + index + 1,
              email: contact.email!,
              error: error.message
            })
          })
        } else {
          results.imported += data.length
        }

        results.processed += batch.length

        // Add small delay to prevent overwhelming the database
        await new Promise(resolve => setTimeout(resolve, 100))

      } catch (error) {
        batch.forEach((contact, index) => {
          results.errors.push({
            row: i + index + 1,
            email: contact.email!,
            error: error instanceof Error ? error.message : 'Unknown error'
          })
        })
        results.processed += batch.length
      }
    }

    return results
  }

  async createList(workspaceId: string, name: string, description?: string): Promise<List> {
    try {
      const { data, error } = await this.adminSupabase
        .from('lists')
        .insert({
          workspace_id: workspaceId,
          name,
          description
        })
        .select()
        .single()

      if (error) {
        throw new SalesLinkError('Failed to create list', 'CREATE_LIST_ERROR', error)
      }

      return data
    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Database error creating list', 'DB_ERROR', error)
    }
  }

  async addContactsToList(listId: string, contactIds: string[]): Promise<void> {
    try {
      const insertData = contactIds.map(contactId => ({
        list_id: listId,
        contact_id: contactId
      }))

      const { error } = await this.adminSupabase
        .from('list_contacts')
        .upsert(insertData, { onConflict: 'list_id,contact_id' })

      if (error) {
        throw new SalesLinkError('Failed to add contacts to list', 'ADD_TO_LIST_ERROR', error)
      }

      // Update list contact count
      const { error: countError } = await this.adminSupabase
        .rpc('update_list_contact_count', { list_id: listId })

      if (countError) {
        console.warn('Failed to update list contact count:', countError)
      }

    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Database error adding contacts to list', 'DB_ERROR', error)
    }
  }

  async createCampaign(campaignData: {
    workspace_id: string
    name: string
    list_id: string
    sequence_id?: string
    sender_account_ids: string[]
    scheduled_start?: string
    throttle_per_hour?: number
    time_window_start?: string
    time_window_end?: string
    skip_weekends?: boolean
    timezone?: string
  }): Promise<Campaign> {
    try {
      const { data, error } = await this.adminSupabase
        .from('campaigns')
        .insert({
          workspace_id: campaignData.workspace_id,
          name: campaignData.name,
          list_id: campaignData.list_id,
          sequence_id: campaignData.sequence_id,
          sender_account_ids: campaignData.sender_account_ids,
          scheduled_start: campaignData.scheduled_start,
          throttle_per_hour: campaignData.throttle_per_hour || 50,
          time_window_start: campaignData.time_window_start,
          time_window_end: campaignData.time_window_end,
          skip_weekends: campaignData.skip_weekends ?? true,
          timezone: campaignData.timezone || 'Asia/Jakarta',
          status: campaignData.scheduled_start ? 'scheduled' : 'draft'
        })
        .select()
        .single()

      if (error) {
        throw new SalesLinkError('Failed to create campaign', 'CREATE_CAMPAIGN_ERROR', error)
      }

      return data
    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Database error creating campaign', 'DB_ERROR', error)
    }
  }

  async createTemplate(templateData: {
    workspace_id: string
    name: string
    subject: string
    body_text: string
    body_html?: string
    variables?: string[]
  }): Promise<Template> {
    try {
      const { data, error } = await this.adminSupabase
        .from('templates')
        .insert({
          workspace_id: templateData.workspace_id,
          name: templateData.name,
          subject: templateData.subject,
          body_text: templateData.body_text,
          body_html: templateData.body_html,
          variables: templateData.variables
        })
        .select()
        .single()

      if (error) {
        throw new SalesLinkError('Failed to create template', 'CREATE_TEMPLATE_ERROR', error)
      }

      return data
    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Database error creating template', 'DB_ERROR', error)
    }
  }

  async getCampaignStats(campaignId: string): Promise<any> {
    try {
      // Get campaign sends with status counts
      const { data: sends, error: sendsError } = await this.adminSupabase
        .from('campaign_sends')
        .select(`
          status,
          sent_at,
          events (
            type,
            occurred_at
          )
        `)
        .eq('campaign_id', campaignId)

      if (sendsError) {
        throw new SalesLinkError('Failed to get campaign sends', 'GET_SENDS_ERROR', sendsError)
      }

      // Calculate stats
      const stats = {
        total_sends: sends.length,
        delivered: 0,
        opened: 0,
        clicked: 0,
        bounced: 0,
        replies: 0
      }

      const uniqueOpens = new Set()
      const uniqueClicks = new Set()

      sends.forEach(send => {
        if (send.status === 'delivered' || send.status === 'sent') {
          stats.delivered++
        }
        if (send.status === 'bounced') {
          stats.bounced++
        }

        // Process events
        if (send.events) {
          send.events.forEach((event: any) => {
            switch (event.type) {
              case 'opened':
                uniqueOpens.add(send.id)
                break
              case 'clicked':
                uniqueClicks.add(send.id)
                break
              case 'replied':
                stats.replies++
                break
            }
          })
        }
      })

      stats.opened = uniqueOpens.size
      stats.clicked = uniqueClicks.size

      // Calculate rates
      const deliveredCount = stats.delivered || 1 // Prevent division by zero
      
      return {
        campaign_id: campaignId,
        ...stats,
        open_rate: (stats.opened / deliveredCount) * 100,
        click_rate: (stats.clicked / deliveredCount) * 100,
        bounce_rate: (stats.bounced / stats.total_sends) * 100,
        reply_rate: (stats.replies / deliveredCount) * 100
      }

    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Database error getting campaign stats', 'DB_ERROR', error)
    }
  }

  async getEmailPerformance(workspaceId: string, startDate: string, endDate: string): Promise<any> {
    try {
      // Get campaigns in date range
      const { data: campaigns, error: campaignsError } = await this.adminSupabase
        .from('campaigns')
        .select(`
          id,
          name,
          created_at,
          campaign_sends (
            status,
            sent_at,
            events (
              type,
              occurred_at
            )
          )
        `)
        .eq('workspace_id', workspaceId)
        .gte('created_at', startDate)
        .lte('created_at', endDate)

      if (campaignsError) {
        throw new SalesLinkError('Failed to get campaigns', 'GET_CAMPAIGNS_ERROR', campaignsError)
      }

      const performanceData = {
        workspace_id: workspaceId,
        date_range: { start_date: startDate, end_date: endDate },
        campaigns: [] as any[],
        overall_stats: {
          total_sends: 0,
          delivered: 0,
          opened: 0,
          clicked: 0,
          bounced: 0,
          replies: 0,
          open_rate: 0,
          click_rate: 0,
          bounce_rate: 0,
          reply_rate: 0
        }
      }

      let totalOpens = 0
      let totalClicks = 0
      let totalReplies = 0

      campaigns.forEach(campaign => {
        const campaignStats = {
          campaign_id: campaign.id,
          campaign_name: campaign.name,
          sends: campaign.campaign_sends.length,
          opens: 0,
          clicks: 0,
          replies: 0
        }

        const uniqueOpens = new Set()
        const uniqueClicks = new Set()

        campaign.campaign_sends.forEach((send: any) => {
          if (send.status === 'delivered' || send.status === 'sent') {
            performanceData.overall_stats.delivered++
          }
          if (send.status === 'bounced') {
            performanceData.overall_stats.bounced++
          }

          send.events?.forEach((event: any) => {
            switch (event.type) {
              case 'opened':
                uniqueOpens.add(send.id)
                break
              case 'clicked':
                uniqueClicks.add(send.id)
                break
              case 'replied':
                campaignStats.replies++
                totalReplies++
                break
            }
          })
        })

        campaignStats.opens = uniqueOpens.size
        campaignStats.clicks = uniqueClicks.size
        
        totalOpens += campaignStats.opens
        totalClicks += campaignStats.clicks

        performanceData.campaigns.push(campaignStats)
        performanceData.overall_stats.total_sends += campaignStats.sends
      })

      performanceData.overall_stats.opened = totalOpens
      performanceData.overall_stats.clicked = totalClicks
      performanceData.overall_stats.replies = totalReplies

      // Calculate overall rates
      const deliveredCount = performanceData.overall_stats.delivered || 1
      performanceData.overall_stats.open_rate = (totalOpens / deliveredCount) * 100
      performanceData.overall_stats.click_rate = (totalClicks / deliveredCount) * 100
      performanceData.overall_stats.bounce_rate = (performanceData.overall_stats.bounced / performanceData.overall_stats.total_sends) * 100
      performanceData.overall_stats.reply_rate = (totalReplies / deliveredCount) * 100

      return performanceData

    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Database error getting email performance', 'DB_ERROR', error)
    }
  }
}