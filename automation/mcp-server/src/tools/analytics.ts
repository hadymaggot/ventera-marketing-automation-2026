import { Tool } from '@modelcontextprotocol/sdk/types.js'
import { SalesLinkAPIService } from '../services/saleslink-api'
import { z } from 'zod'

export const analyticsTools: Tool[] = [
  {
    name: 'saleslink_get_campaign_stats',
    description: 'Get detailed statistics untuk specific campaign (sends, opens, clicks, bounces, replies)',
    inputSchema: {
      type: 'object',
      properties: {
        campaign_id: {
          type: 'string',
          description: 'ID campaign untuk analytics'
        }
      },
      required: ['campaign_id']
    }
  },

  {
    name: 'saleslink_get_email_performance',
    description: 'Get overall email performance analytics untuk workspace dalam date range tertentu',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace'
        },
        start_date: {
          type: 'string',
          format: 'date',
          description: 'Start date (YYYY-MM-DD format)'
        },
        end_date: {
          type: 'string',
          format: 'date',
          description: 'End date (YYYY-MM-DD format)'
        }
      },
      required: ['workspace_id', 'start_date', 'end_date']
    }
  },

  {
    name: 'saleslink_get_sender_performance',
    description: 'Get performance analytics per sender account untuk deliverability insights',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace'
        },
        sender_account_id: {
          type: 'string',
          description: 'Optional: Specific sender account ID. Jika kosong, akan return semua sender accounts'
        },
        date_range_days: {
          type: 'integer',
          minimum: 1,
          maximum: 365,
          default: 30,
          description: 'Jumlah hari ke belakang untuk analytics'
        }
      },
      required: ['workspace_id']
    }
  },

  {
    name: 'saleslink_get_list_performance',
    description: 'Get performance analytics per contact list untuk segmentation insights',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace'
        },
        list_id: {
          type: 'string',
          description: 'Optional: Specific list ID. Jika kosong, akan return semua lists'
        }
      },
      required: ['workspace_id']
    }
  },

  {
    name: 'saleslink_get_engagement_trends',
    description: 'Get engagement trends over time untuk strategic insights',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace'
        },
        granularity: {
          type: 'string',
          enum: ['day', 'week', 'month'],
          default: 'day',
          description: 'Time granularity untuk trends'
        },
        period_days: {
          type: 'integer',
          minimum: 7,
          maximum: 365,
          default: 30,
          description: 'Period dalam hari untuk analysis'
        }
      },
      required: ['workspace_id']
    }
  },

  {
    name: 'saleslink_get_real_time_stats',
    description: 'Get real-time campaign performance untuk monitoring aktif campaigns',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace'
        }
      },
      required: ['workspace_id']
    }
  }
]

const GetCampaignStatsSchema = z.object({
  campaign_id: z.string()
})

const GetEmailPerformanceSchema = z.object({
  workspace_id: z.string(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
})

const GetSenderPerformanceSchema = z.object({
  workspace_id: z.string(),
  sender_account_id: z.string().optional(),
  date_range_days: z.number().min(1).max(365).default(30)
})

const GetListPerformanceSchema = z.object({
  workspace_id: z.string(),
  list_id: z.string().optional()
})

const GetEngagementTrendsSchema = z.object({
  workspace_id: z.string(),
  granularity: z.enum(['day', 'week', 'month']).default('day'),
  period_days: z.number().min(7).max(365).default(30)
})

const GetRealTimeStatsSchema = z.object({
  workspace_id: z.string()
})

export async function handleAnalyticsTool(
  name: string,
  arguments_: unknown,
  apiService: SalesLinkAPIService
): Promise<any> {
  // Check authentication for all analytics tools
  const session = apiService.getCurrentSession()
  if (!session) {
    return {
      success: false,
      error: 'Not authenticated. Please login first using saleslink_login',
      code: 'AUTH_REQUIRED'
    }
  }

  switch (name) {
    case 'saleslink_get_campaign_stats': {
      try {
        const request = GetCampaignStatsSchema.parse(arguments_)
        
        console.log(`📊 Getting campaign stats: ${request.campaign_id}`)
        
        const stats = await apiService.getCampaignStats(request.campaign_id)

        return {
          success: true,
          campaign_stats: stats,
          insights: generateCampaignInsights(stats),
          message: `Campaign statistics retrieved successfully`
        }

      } catch (error: any) {
        console.error('❌ Failed to get campaign stats:', error)
        return {
          success: false,
          error: error.message || 'Failed to get campaign stats',
          code: error.code || 'STATS_ERROR',
          details: error.details
        }
      }
    }

    case 'saleslink_get_email_performance': {
      try {
        const request = GetEmailPerformanceSchema.parse(arguments_)
        
        console.log(`📈 Getting email performance: ${request.start_date} to ${request.end_date}`)
        
        // Convert date format untuk database
        const startDateTime = request.start_date + 'T00:00:00Z'
        const endDateTime = request.end_date + 'T23:59:59Z'
        
        const performance = await apiService.getEmailPerformance(
          request.workspace_id,
          startDateTime,
          endDateTime
        )

        return {
          success: true,
          email_performance: performance,
          insights: generatePerformanceInsights(performance),
          date_range: {
            start_date: request.start_date,
            end_date: request.end_date,
            period_days: calculateDateDifference(request.start_date, request.end_date)
          },
          message: `Email performance data retrieved for ${performance.campaigns.length} campaigns`
        }

      } catch (error: any) {
        console.error('❌ Failed to get email performance:', error)
        return {
          success: false,
          error: error.message || 'Failed to get email performance',
          code: error.code || 'PERFORMANCE_ERROR',
          details: error.details
        }
      }
    }

    case 'saleslink_get_sender_performance': {
      try {
        const request = GetSenderPerformanceSchema.parse(arguments_)
        
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        // Calculate date range
        const endDate = new Date()
        const startDate = new Date(endDate.getTime() - (request.date_range_days * 24 * 60 * 60 * 1000))

        // Get sender performance data
        let senderQuery = database['adminSupabase']
          .from('sender_accounts')
          .select(`
            id,
            name,
            from_email,
            status,
            campaign_sends!inner (
              id,
              status,
              sent_at,
              events (
                type,
                occurred_at
              )
            )
          `)
          .eq('workspace_id', request.workspace_id)
          .gte('campaign_sends.sent_at', startDate.toISOString())
          .lte('campaign_sends.sent_at', endDate.toISOString())

        if (request.sender_account_id) {
          senderQuery = senderQuery.eq('id', request.sender_account_id)
        }

        const { data: senderData, error } = await senderQuery

        if (error) {
          return {
            success: false,
            error: 'Failed to fetch sender performance',
            code: 'FETCH_ERROR',
            details: error
          }
        }

        // Process sender performance
        const senderPerformance = processSenderPerformanceData(senderData || [])

        return {
          success: true,
          sender_performance: senderPerformance,
          date_range: {
            start_date: startDate.toISOString().split('T')[0],
            end_date: endDate.toISOString().split('T')[0],
            days: request.date_range_days
          },
          insights: generateSenderInsights(senderPerformance),
          message: `Sender performance data retrieved for ${senderPerformance.length} sender accounts`
        }

      } catch (error: any) {
        console.error('❌ Failed to get sender performance:', error)
        return {
          success: false,
          error: error.message || 'Failed to get sender performance',
          code: error.code || 'SENDER_PERFORMANCE_ERROR'
        }
      }
    }

    case 'saleslink_get_list_performance': {
      try {
        const request = GetListPerformanceSchema.parse(arguments_)
        
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        // Get list performance data
        let listQuery = database['adminSupabase']
          .from('lists')
          .select(`
            id,
            name,
            contact_count,
            campaigns!inner (
              id,
              name,
              status,
              campaign_sends (
                status,
                events (
                  type
                )
              )
            )
          `)
          .eq('workspace_id', request.workspace_id)

        if (request.list_id) {
          listQuery = listQuery.eq('id', request.list_id)
        }

        const { data: listData, error } = await listQuery

        if (error) {
          return {
            success: false,
            error: 'Failed to fetch list performance',
            code: 'FETCH_ERROR',
            details: error
          }
        }

        // Process list performance
        const listPerformance = processListPerformanceData(listData || [])

        return {
          success: true,
          list_performance: listPerformance,
          insights: generateListInsights(listPerformance),
          message: `List performance data retrieved for ${listPerformance.length} lists`
        }

      } catch (error: any) {
        console.error('❌ Failed to get list performance:', error)
        return {
          success: false,
          error: error.message || 'Failed to get list performance',
          code: error.code || 'LIST_PERFORMANCE_ERROR'
        }
      }
    }

    case 'saleslink_get_engagement_trends': {
      try {
        const request = GetEngagementTrendsSchema.parse(arguments_)
        
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        // Calculate date range
        const endDate = new Date()
        const startDate = new Date(endDate.getTime() - (request.period_days * 24 * 60 * 60 * 1000))

        // Get engagement data
        const { data: campaignSends, error } = await database['adminSupabase']
          .from('campaign_sends')
          .select(`
            sent_at,
            status,
            events (
              type,
              occurred_at
            ),
            campaigns!inner (
              workspace_id
            )
          `)
          .eq('campaigns.workspace_id', request.workspace_id)
          .gte('sent_at', startDate.toISOString())
          .lte('sent_at', endDate.toISOString())

        if (error) {
          return {
            success: false,
            error: 'Failed to fetch engagement trends',
            code: 'FETCH_ERROR',
            details: error
          }
        }

        // Process trends data
        const trends = processEngagementTrends(campaignSends || [], request.granularity)

        return {
          success: true,
          engagement_trends: trends,
          parameters: {
            granularity: request.granularity,
            period_days: request.period_days,
            start_date: startDate.toISOString().split('T')[0],
            end_date: endDate.toISOString().split('T')[0]
          },
          insights: generateTrendInsights(trends),
          message: `Engagement trends retrieved for ${request.period_days} days`
        }

      } catch (error: any) {
        console.error('❌ Failed to get engagement trends:', error)
        return {
          success: false,
          error: error.message || 'Failed to get engagement trends',
          code: error.code || 'TRENDS_ERROR'
        }
      }
    }

    case 'saleslink_get_real_time_stats': {
      try {
        const request = GetRealTimeStatsSchema.parse(arguments_)
        
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        // Get active campaigns
        const { data: activeCampaigns, error: campaignsError } = await database['adminSupabase']
          .from('campaigns')
          .select(`
            id,
            name,
            status,
            started_at,
            throttle_per_hour,
            campaign_sends (
              status,
              sent_at
            )
          `)
          .eq('workspace_id', request.workspace_id)
          .in('status', ['sending', 'scheduled'])

        if (campaignsError) {
          return {
            success: false,
            error: 'Failed to fetch real-time stats',
            code: 'FETCH_ERROR',
            details: campaignsError
          }
        }

        // Get today's overall stats
        const today = new Date().toISOString().split('T')[0]
        const { data: todayStats, error: todayError } = await database['adminSupabase']
          .from('campaign_sends')
          .select(`
            status,
            events (
              type
            ),
            campaigns!inner (
              workspace_id
            )
          `)
          .eq('campaigns.workspace_id', request.workspace_id)
          .gte('sent_at', today + 'T00:00:00Z')

        if (todayError) {
          console.warn('Failed to get today stats:', todayError)
        }

        // Process real-time data
        const realTimeData = processRealTimeStats(activeCampaigns || [], todayStats || [])

        return {
          success: true,
          real_time_stats: realTimeData,
          timestamp: new Date().toISOString(),
          message: `Real-time stats retrieved for ${realTimeData.active_campaigns.length} active campaigns`
        }

      } catch (error: any) {
        console.error('❌ Failed to get real-time stats:', error)
        return {
          success: false,
          error: error.message || 'Failed to get real-time stats',
          code: error.code || 'REALTIME_ERROR'
        }
      }
    }

    default:
      throw new Error(`Unknown analytics tool: ${name}`)
  }
}

// Helper functions untuk processing dan insights

function generateCampaignInsights(stats: any): string[] {
  const insights: string[] = []
  
  if (stats.open_rate > 25) {
    insights.push(`Excellent open rate (${stats.open_rate.toFixed(1)}%) - above industry average`)
  } else if (stats.open_rate < 15) {
    insights.push(`Low open rate (${stats.open_rate.toFixed(1)}%) - consider improving subject lines`)
  }

  if (stats.click_rate > 3) {
    insights.push(`Good click rate (${stats.click_rate.toFixed(1)}%) - engaging content`)
  } else if (stats.click_rate < 1) {
    insights.push(`Low click rate (${stats.click_rate.toFixed(1)}%) - improve call-to-action`)
  }

  if (stats.bounce_rate > 5) {
    insights.push(`High bounce rate (${stats.bounce_rate.toFixed(1)}%) - check email list quality`)
  }

  if (stats.reply_rate > 1) {
    insights.push(`Excellent reply rate (${stats.reply_rate.toFixed(1)}%) - strong personalization`)
  }

  return insights
}

function generatePerformanceInsights(performance: any): string[] {
  const insights: string[] = []
  const stats = performance.overall_stats

  insights.push(`Total ${stats.total_sends} emails sent across ${performance.campaigns.length} campaigns`)
  
  if (stats.open_rate > 20) {
    insights.push('Strong overall email performance')
  }
  
  // Find best performing campaign
  const bestCampaign = performance.campaigns.reduce((best: any, current: any) => 
    (current.opens / current.sends) > (best.opens / best.sends) ? current : best
  )
  
  if (bestCampaign) {
    insights.push(`Best performing campaign: "${bestCampaign.campaign_name}" with ${((bestCampaign.opens / bestCampaign.sends) * 100).toFixed(1)}% open rate`)
  }

  return insights
}

function generateSenderInsights(senderData: any[]): string[] {
  const insights: string[] = []
  
  if (senderData.length === 0) return ['No sender performance data available']
  
  // Find best and worst performing sender
  const sortedSenders = senderData.sort((a, b) => b.deliverability_score - a.deliverability_score)
  
  if (sortedSenders.length > 1) {
    insights.push(`Best sender: ${sortedSenders[0].from_email} (${sortedSenders[0].deliverability_score.toFixed(1)}% deliverability)`)
    insights.push(`Needs improvement: ${sortedSenders[sortedSenders.length - 1].from_email}`)
  }

  return insights
}

function generateListInsights(listData: any[]): string[] {
  const insights: string[] = []
  
  if (listData.length === 0) return ['No list performance data available']
  
  // Find most engaged list
  const sortedLists = listData.sort((a, b) => b.engagement_rate - a.engagement_rate)
  
  if (sortedLists.length > 0) {
    insights.push(`Most engaged list: "${sortedLists[0].name}" with ${sortedLists[0].engagement_rate.toFixed(1)}% engagement`)
  }

  const totalContacts = listData.reduce((sum, list) => sum + (list.contact_count || 0), 0)
  insights.push(`Total contacts across all lists: ${totalContacts}`)

  return insights
}

function generateTrendInsights(trends: any): string[] {
  const insights: string[] = []
  
  if (trends.length > 1) {
    const firstPoint = trends[0]
    const lastPoint = trends[trends.length - 1]
    
    const openTrend = lastPoint.open_rate - firstPoint.open_rate
    if (openTrend > 2) {
      insights.push('📈 Open rates trending upward')
    } else if (openTrend < -2) {
      insights.push('📉 Open rates declining - review email strategy')
    }
  }

  return insights
}

function processSenderPerformanceData(senderData: any[]): any[] {
  return senderData.map(sender => {
    const sends = sender.campaign_sends || []
    const totalSends = sends.length
    const deliveredSends = sends.filter((s: any) => s.status === 'delivered').length
    const bouncedSends = sends.filter((s: any) => s.status === 'bounced').length
    
    return {
      id: sender.id,
      name: sender.name,
      from_email: sender.from_email,
      status: sender.status,
      total_sends: totalSends,
      delivered: deliveredSends,
      bounced: bouncedSends,
      deliverability_score: totalSends > 0 ? (deliveredSends / totalSends) * 100 : 0,
      bounce_rate: totalSends > 0 ? (bouncedSends / totalSends) * 100 : 0
    }
  })
}

function processListPerformanceData(listData: any[]): any[] {
  return listData.map(list => {
    const campaigns = list.campaigns || []
    let totalSends = 0
    let totalOpens = 0
    let totalClicks = 0

    campaigns.forEach((campaign: any) => {
      campaign.campaign_sends?.forEach((send: any) => {
        totalSends++
        const events = send.events || []
        if (events.some((e: any) => e.type === 'opened')) totalOpens++
        if (events.some((e: any) => e.type === 'clicked')) totalClicks++
      })
    })

    return {
      id: list.id,
      name: list.name,
      contact_count: list.contact_count,
      total_campaigns: campaigns.length,
      total_sends: totalSends,
      total_opens: totalOpens,
      total_clicks: totalClicks,
      engagement_rate: totalSends > 0 ? ((totalOpens + totalClicks) / totalSends) * 100 : 0
    }
  })
}

function processEngagementTrends(campaignSends: any[], granularity: string): any[] {
  // Group by date based on granularity
  const groupedData: { [key: string]: any } = {}

  campaignSends.forEach(send => {
    const date = new Date(send.sent_at)
    let key: string

    switch (granularity) {
      case 'day':
        key = date.toISOString().split('T')[0]
        break
      case 'week':
        const weekStart = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay())
        key = weekStart.toISOString().split('T')[0]
        break
      case 'month':
        key = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`
        break
      default:
        key = date.toISOString().split('T')[0]
    }

    if (!groupedData[key]) {
      groupedData[key] = {
        period: key,
        total_sends: 0,
        opens: 0,
        clicks: 0,
        replies: 0
      }
    }

    groupedData[key].total_sends++
    
    const events = send.events || []
    if (events.some((e: any) => e.type === 'opened')) groupedData[key].opens++
    if (events.some((e: any) => e.type === 'clicked')) groupedData[key].clicks++
    if (events.some((e: any) => e.type === 'replied')) groupedData[key].replies++
  })

  // Convert to array and calculate rates
  return Object.values(groupedData).map((period: any) => ({
    ...period,
    open_rate: period.total_sends > 0 ? (period.opens / period.total_sends) * 100 : 0,
    click_rate: period.total_sends > 0 ? (period.clicks / period.total_sends) * 100 : 0,
    reply_rate: period.total_sends > 0 ? (period.replies / period.total_sends) * 100 : 0
  })).sort((a, b) => a.period.localeCompare(b.period))
}

function processRealTimeStats(activeCampaigns: any[], todayStats: any[]): any {
  const now = new Date()
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000)

  // Process active campaigns
  const activeCampaignData = activeCampaigns.map(campaign => {
    const sends = campaign.campaign_sends || []
    const recentSends = sends.filter((s: any) => new Date(s.sent_at) > hourAgo)
    
    return {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      total_sends: sends.length,
      sends_last_hour: recentSends.length,
      throttle_per_hour: campaign.throttle_per_hour,
      utilization: campaign.throttle_per_hour > 0 ? (recentSends.length / campaign.throttle_per_hour) * 100 : 0
    }
  })

  // Process today's stats
  let todayTotalSends = 0
  let todayOpens = 0
  let todayClicks = 0

  todayStats.forEach(send => {
    todayTotalSends++
    const events = send.events || []
    if (events.some((e: any) => e.type === 'opened')) todayOpens++
    if (events.some((e: any) => e.type === 'clicked')) todayClicks++
  })

  return {
    active_campaigns: activeCampaignData,
    today_summary: {
      total_sends: todayTotalSends,
      opens: todayOpens,
      clicks: todayClicks,
      open_rate: todayTotalSends > 0 ? (todayOpens / todayTotalSends) * 100 : 0,
      click_rate: todayTotalSends > 0 ? (todayClicks / todayTotalSends) * 100 : 0
    },
    system_health: {
      active_campaigns_count: activeCampaigns.length,
      total_hourly_capacity: activeCampaigns.reduce((sum, c) => sum + (c.throttle_per_hour || 0), 0)
    }
  }
}

function calculateDateDifference(startDate: string, endDate: string): number {
  const start = new Date(startDate)
  const end = new Date(endDate)
  const diffTime = Math.abs(end.getTime() - start.getTime())
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
}