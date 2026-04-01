import { z } from 'zod'

// Authentication types
export const LoginCredentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  workspace_slug: z.string().optional()
})

export type LoginCredentials = z.infer<typeof LoginCredentialsSchema>

// Lead upload types
export const LeadSchema = z.object({
  email: z.string().email(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  name: z.string().optional(),
  company: z.string().optional(),
  title: z.string().optional(),
  phone: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  linkedin_url: z.string().url().optional(),
  organization_name: z.string().optional(),
  custom_1: z.string().optional(),
  custom_2: z.string().optional(),
  custom_3: z.string().optional(),
  custom_4: z.string().optional(),
  custom_5: z.string().optional()
})

export type Lead = z.infer<typeof LeadSchema>

export const BulkUploadOptionsSchema = z.object({
  workspace_id: z.string(),
  list_id: z.string().optional(),
  skip_duplicates: z.boolean().default(true),
  batch_size: z.number().min(1).max(1000).default(100),
  auto_verify: z.boolean().default(false)
})

export type BulkUploadOptions = z.infer<typeof BulkUploadOptionsSchema>

// Campaign types
export const CreateCampaignSchema = z.object({
  workspace_id: z.string(),
  name: z.string().min(1),
  list_id: z.string(),
  sequence_id: z.string().optional(),
  template_id: z.string().optional(),
  sender_account_ids: z.array(z.string()),
  scheduled_start: z.string().datetime().optional(),
  throttle_per_hour: z.number().min(1).max(1000).default(50),
  time_window_start: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  time_window_end: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  skip_weekends: z.boolean().default(true),
  timezone: z.string().default('Asia/Jakarta')
})

export type CreateCampaignData = z.infer<typeof CreateCampaignSchema>

export const ScheduleCampaignSchema = z.object({
  campaign_id: z.string(),
  scheduled_start: z.string().datetime(),
  timezone: z.string().default('Asia/Jakarta')
})

export type ScheduleCampaignData = z.infer<typeof ScheduleCampaignSchema>

// Template types
export const CreateTemplateSchema = z.object({
  workspace_id: z.string(),
  name: z.string().min(1),
  subject: z.string().min(1),
  body_text: z.string().min(1),
  body_html: z.string().optional(),
  variables: z.array(z.string()).optional()
})

export type CreateTemplateData = z.infer<typeof CreateTemplateSchema>

// Analytics types
export const CampaignStatsSchema = z.object({
  campaign_id: z.string(),
  total_sends: z.number(),
  delivered: z.number(),
  opened: z.number(),
  clicked: z.number(),
  bounced: z.number(),
  replies: z.number(),
  open_rate: z.number(),
  click_rate: z.number(),
  bounce_rate: z.number(),
  reply_rate: z.number()
})

export type CampaignStats = z.infer<typeof CampaignStatsSchema>

export const EmailPerformanceSchema = z.object({
  workspace_id: z.string(),
  date_range: z.object({
    start_date: z.string().datetime(),
    end_date: z.string().datetime()
  }),
  campaigns: z.array(z.object({
    campaign_id: z.string(),
    campaign_name: z.string(),
    sends: z.number(),
    opens: z.number(),
    clicks: z.number(),
    replies: z.number()
  })),
  overall_stats: CampaignStatsSchema.omit({ campaign_id: true })
})

export type EmailPerformance = z.infer<typeof EmailPerformanceSchema>

// Error types
export class SalesLinkError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: any
  ) {
    super(message)
    this.name = 'SalesLinkError'
  }
}

export interface AuthSession {
  access_token: string
  refresh_token: string
  workspace_id: string
  user_id: string
  expires_at: number
}

// Response types
export interface UploadResult {
  success: true
  processed: number
  imported: number
  duplicates: number
  errors: number
  error_details?: Array<{
    row: number
    email: string
    error: string
  }>
}

export interface CampaignResult {
  success: true
  campaign_id: string
  campaign_name: string
  status: string
  scheduled_start?: string
}

export interface TemplateResult {
  success: true
  template_id: string
  template_name: string
}

// Configuration types
export interface MCPServerConfig {
  supabase_url: string
  supabase_anon_key: string
  supabase_service_key?: string
  rate_limit: {
    requests_per_minute: number
    burst_limit: number
  }
  batch_processing: {
    default_batch_size: number
    max_batch_size: number
    processing_delay_ms: number
  }
  logging: {
    level: 'debug' | 'info' | 'warn' | 'error'
    file_path?: string
  }
}