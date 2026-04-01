import { Tool } from '@modelcontextprotocol/sdk/types.js'
import { SalesLinkAPIService } from '../services/saleslink-api'
import { CreateCampaignSchema, ScheduleCampaignSchema } from '../types/mcp'
import { z } from 'zod'

export const campaignsTools: Tool[] = [
  {
    name: 'saleslink_create_campaign',
    description: 'Create email campaign baru untuk automation. Campaign bisa scheduled atau dijalankan immediately',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace SalesLink'
        },
        name: {
          type: 'string',
          description: 'Nama campaign yang descriptive'
        },
        list_id: {
          type: 'string',
          description: 'ID list yang berisi target contacts'
        },
        sequence_id: {
          type: 'string',
          description: 'Optional: ID email sequence untuk multi-step campaigns'
        },
        template_id: {
          type: 'string',
          description: 'Optional: ID template untuk single-email campaigns'
        },
        sender_account_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of sender account IDs untuk email rotation'
        },
        scheduled_start: {
          type: 'string',
          format: 'date-time',
          description: 'Optional: ISO datetime untuk scheduled start (UTC). Jika kosong, campaign dibuat sebagai draft'
        },
        throttle_per_hour: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          default: 50,
          description: 'Maksimum emails per jam untuk rate limiting'
        },
        time_window_start: {
          type: 'string',
          pattern: '^\\d{2}:\\d{2}$',
          description: 'Optional: Waktu mulai kirim (HH:MM format, contoh: 09:00)'
        },
        time_window_end: {
          type: 'string',
          pattern: '^\\d{2}:\\d{2}$',
          description: 'Optional: Waktu akhir kirim (HH:MM format, contoh: 17:00)'
        },
        skip_weekends: {
          type: 'boolean',
          default: true,
          description: 'Skip pengiriman di weekend (Saturday & Sunday)'
        },
        timezone: {
          type: 'string',
          default: 'Asia/Jakarta',
          description: 'Timezone untuk scheduling (default: Asia/Jakarta)'
        }
      },
      required: ['workspace_id', 'name', 'list_id', 'sender_account_ids']
    }
  },

  {
    name: 'saleslink_schedule_campaign',
    description: 'Schedule existing campaign untuk start di waktu tertentu',
    inputSchema: {
      type: 'object',
      properties: {
        campaign_id: {
          type: 'string',
          description: 'ID campaign yang akan dijadwalkan'
        },
        scheduled_start: {
          type: 'string',
          format: 'date-time',
          description: 'ISO datetime untuk start time (UTC)'
        },
        timezone: {
          type: 'string',
          default: 'Asia/Jakarta',
          description: 'Timezone untuk scheduling'
        }
      },
      required: ['campaign_id', 'scheduled_start']
    }
  },

  {
    name: 'saleslink_start_campaign',
    description: 'Start campaign immediately untuk pengiriman langsung',
    inputSchema: {
      type: 'object',
      properties: {
        campaign_id: {
          type: 'string',
          description: 'ID campaign yang akan dimulai'
        }
      },
      required: ['campaign_id']
    }
  },

  {
    name: 'saleslink_pause_campaign',
    description: 'Pause active campaign untuk menghentikan sementara',
    inputSchema: {
      type: 'object',
      properties: {
        campaign_id: {
          type: 'string',
          description: 'ID campaign yang akan di-pause'
        }
      },
      required: ['campaign_id']
    }
  },

  {
    name: 'saleslink_get_campaign_status',
    description: 'Cek status dan progress campaign',
    inputSchema: {
      type: 'object',
      properties: {
        campaign_id: {
          type: 'string',
          description: 'ID campaign untuk dicek status'
        }
      },
      required: ['campaign_id']
    }
  },

  {
    name: 'saleslink_list_campaigns',
    description: 'List campaigns dengan filtering options',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace'
        },
        status: {
          type: 'string',
          enum: ['draft', 'scheduled', 'sending', 'completed', 'paused'],
          description: 'Optional: Filter by campaign status'
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description: 'Jumlah campaigns yang ditampilkan'
        },
        offset: {
          type: 'integer',
          minimum: 0,
          default: 0,
          description: 'Offset untuk pagination'
        }
      },
      required: ['workspace_id']
    }
  }
]

const StartCampaignSchema = z.object({
  campaign_id: z.string()
})

const PauseCampaignSchema = z.object({
  campaign_id: z.string()
})

const GetCampaignStatusSchema = z.object({
  campaign_id: z.string()
})

const ListCampaignsSchema = z.object({
  workspace_id: z.string(),
  status: z.enum(['draft', 'scheduled', 'sending', 'completed', 'paused']).optional(),
  limit: z.number().min(1).max(100).default(20),
  offset: z.number().min(0).default(0)
})

export async function handleCampaignsTool(
  name: string,
  arguments_: unknown,
  apiService: SalesLinkAPIService
): Promise<any> {
  // Check authentication for all campaign tools
  const session = apiService.getCurrentSession()
  if (!session) {
    return {
      success: false,
      error: 'Not authenticated. Please login first using saleslink_login',
      code: 'AUTH_REQUIRED'
    }
  }

  switch (name) {
    case 'saleslink_create_campaign': {
      try {
        const campaignData = CreateCampaignSchema.parse(arguments_)
        
        console.log(`🎯 Creating campaign: ${campaignData.name}`)
        
        const result = await apiService.createCampaign(campaignData)

        return {
          ...result,
          message: `Campaign "${result.campaign_name}" created successfully${result.scheduled_start ? ' and scheduled' : ' as draft'}`,
          next_steps: result.scheduled_start 
            ? ['Campaign will start automatically at scheduled time']
            : ['Use saleslink_start_campaign to begin sending', 'Or use saleslink_schedule_campaign to set start time']
        }

      } catch (error: any) {
        console.error('❌ Campaign creation failed:', error)
        return {
          success: false,
          error: error.message || 'Failed to create campaign',
          code: error.code || 'CREATE_CAMPAIGN_ERROR',
          details: error.details
        }
      }
    }

    case 'saleslink_schedule_campaign': {
      try {
        const scheduleData = ScheduleCampaignSchema.parse(arguments_)
        
        console.log(`⏰ Scheduling campaign: ${scheduleData.campaign_id} for ${scheduleData.scheduled_start}`)
        
        const result = await apiService.scheduleCampaign(scheduleData)

        return {
          ...result,
          message: `Campaign "${result.campaign_name}" scheduled for ${result.scheduled_start}`,
          timezone: scheduleData.timezone,
          next_steps: ['Campaign will start automatically at scheduled time']
        }

      } catch (error: any) {
        console.error('❌ Campaign scheduling failed:', error)
        return {
          success: false,
          error: error.message || 'Failed to schedule campaign',
          code: error.code || 'SCHEDULE_ERROR',
          details: error.details
        }
      }
    }

    case 'saleslink_start_campaign': {
      try {
        const request = StartCampaignSchema.parse(arguments_)
        
        console.log(`🚀 Starting campaign immediately: ${request.campaign_id}`)
        
        const result = await apiService.startCampaign(request.campaign_id)

        return {
          ...result,
          message: `Campaign "${result.campaign_name}" started successfully`,
          next_steps: [
            'Campaign is now sending emails according to throttle settings',
            'Monitor progress with saleslink_get_campaign_status',
            'View performance with saleslink_get_campaign_stats'
          ]
        }

      } catch (error: any) {
        console.error('❌ Failed to start campaign:', error)
        return {
          success: false,
          error: error.message || 'Failed to start campaign',
          code: error.code || 'START_ERROR',
          details: error.details
        }
      }
    }

    case 'saleslink_pause_campaign': {
      try {
        const request = PauseCampaignSchema.parse(arguments_)
        
        console.log(`⏸️ Pausing campaign: ${request.campaign_id}`)
        
        const result = await apiService.pauseCampaign(request.campaign_id)

        return {
          ...result,
          message: `Campaign "${result.campaign_name}" paused successfully`,
          next_steps: [
            'No new emails will be sent',
            'Use saleslink_start_campaign to resume sending'
          ]
        }

      } catch (error: any) {
        console.error('❌ Failed to pause campaign:', error)
        return {
          success: false,
          error: error.message || 'Failed to pause campaign',
          code: error.code || 'PAUSE_ERROR',
          details: error.details
        }
      }
    }

    case 'saleslink_get_campaign_status': {
      try {
        const request = GetCampaignStatusSchema.parse(arguments_)
        
        // Get campaign details from database
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        const { data: campaign, error } = await database['adminSupabase']
          .from('campaigns')
          .select(`
            id,
            name,
            status,
            created_at,
            scheduled_start,
            started_at,
            completed_at,
            throttle_per_hour,
            campaign_sends (count)
          `)
          .eq('id', request.campaign_id)
          .eq('workspace_id', session.workspace_id)
          .single()

        if (error || !campaign) {
          return {
            success: false,
            error: 'Campaign not found or access denied',
            code: 'CAMPAIGN_NOT_FOUND'
          }
        }

        // Get sending progress
        const { data: sends } = await database['adminSupabase']
          .from('campaign_sends')
          .select('status')
          .eq('campaign_id', request.campaign_id)

        const sendStats = {
          total: sends?.length || 0,
          sent: sends?.filter(s => s.status === 'sent').length || 0,
          delivered: sends?.filter(s => s.status === 'delivered').length || 0,
          pending: sends?.filter(s => s.status === 'pending').length || 0,
          failed: sends?.filter(s => s.status === 'failed').length || 0
        }

        return {
          success: true,
          campaign: {
            id: campaign.id,
            name: campaign.name,
            status: campaign.status,
            created_at: campaign.created_at,
            scheduled_start: campaign.scheduled_start,
            started_at: campaign.started_at,
            completed_at: campaign.completed_at,
            throttle_per_hour: campaign.throttle_per_hour
          },
          sending_progress: sendStats,
          completion_percentage: sendStats.total > 0 ? ((sendStats.sent + sendStats.delivered) / sendStats.total * 100).toFixed(1) : '0',
          message: `Campaign status: ${campaign.status}. ${sendStats.sent + sendStats.delivered}/${sendStats.total} emails sent`
        }

      } catch (error: any) {
        console.error('❌ Failed to get campaign status:', error)
        return {
          success: false,
          error: error.message || 'Failed to get campaign status',
          code: error.code || 'STATUS_ERROR'
        }
      }
    }

    case 'saleslink_list_campaigns': {
      try {
        const request = ListCampaignsSchema.parse(arguments_)
        
        // Get campaigns from database
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        let query = database['adminSupabase']
          .from('campaigns')
          .select(`
            id,
            name,
            status,
            created_at,
            scheduled_start,
            started_at,
            completed_at,
            throttle_per_hour,
            campaign_sends (count)
          `)
          .eq('workspace_id', request.workspace_id)
          .order('created_at', { ascending: false })
          .range(request.offset, request.offset + request.limit - 1)

        if (request.status) {
          query = query.eq('status', request.status)
        }

        const { data: campaigns, error } = await query

        if (error) {
          return {
            success: false,
            error: 'Failed to fetch campaigns',
            code: 'FETCH_ERROR',
            details: error
          }
        }

        const campaignList = campaigns?.map(campaign => ({
          id: campaign.id,
          name: campaign.name,
          status: campaign.status,
          created_at: campaign.created_at,
          scheduled_start: campaign.scheduled_start,
          started_at: campaign.started_at,
          completed_at: campaign.completed_at,
          total_sends: campaign.campaign_sends?.[0]?.count || 0
        })) || []

        return {
          success: true,
          campaigns: campaignList,
          pagination: {
            offset: request.offset,
            limit: request.limit,
            total_returned: campaignList.length
          },
          filters: {
            workspace_id: request.workspace_id,
            status: request.status || 'all'
          },
          message: `Found ${campaignList.length} campaigns`
        }

      } catch (error: any) {
        console.error('❌ Failed to list campaigns:', error)
        return {
          success: false,
          error: error.message || 'Failed to list campaigns',
          code: error.code || 'LIST_ERROR'
        }
      }
    }

    default:
      throw new Error(`Unknown campaigns tool: ${name}`)
  }
}