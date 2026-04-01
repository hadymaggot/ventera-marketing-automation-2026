// Database types from SalesLink Supabase schema
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Contact {
  id: string
  workspace_id: string
  email: string
  first_name: string | null
  last_name: string | null
  name: string | null
  company: string | null
  title: string | null
  phone: string | null
  city: string | null
  state: string | null
  country: string | null
  linkedin_url: string | null
  organization_name: string | null
  organization_annual_revenue: number | null
  ai_generation_status: string | null
  verification_status: string | null
  created_at: string
  updated_at: string
  custom_1?: string | null
  custom_2?: string | null
  custom_3?: string | null
  custom_4?: string | null
  custom_5?: string | null
}

export interface Campaign {
  id: string
  workspace_id: string
  name: string
  status: 'draft' | 'scheduled' | 'sending' | 'completed' | 'paused' | null
  list_id: string | null
  sequence_id: string | null
  scheduled_start: string | null
  started_at: string | null
  completed_at: string | null
  sender_account_ids: string[] | null
  throttle_per_hour: number | null
  time_window_start: string | null
  time_window_end: string | null
  skip_weekends: boolean | null
  timezone: string | null
  created_at: string
  updated_at: string
}

export interface Template {
  id: string
  workspace_id: string
  name: string
  subject: string
  body_text: string | null
  body_html: string | null
  variables: Json | null
  created_at: string
  updated_at: string
}

export interface List {
  id: string
  workspace_id: string
  name: string
  description: string | null
  contact_count: number | null
  created_at: string
  updated_at: string
}

export interface CampaignSend {
  id: string
  campaign_id: string
  contact_id: string
  status: 'pending' | 'sent' | 'delivered' | 'opened' | 'clicked' | 'bounced' | 'failed' | null
  sender_account_id: string | null
  sent_at: string | null
  subject_line: string | null
  body_text: string | null
  body_html: string | null
  step_number: number
  scheduled_at: string | null
  created_at: string
}

export interface SenderAccount {
  id: string
  workspace_id: string
  name: string
  from_email: string
  from_name: string
  type: string
  status: 'pending' | 'verified' | 'failed' | null
  provider_config: Json
  created_at: string
  updated_at: string
}

export interface AIGeneratedMessage {
  id: string
  workspace_id: string
  contact_id: string
  subject_line: string
  message_body: string
  message_body_html: string | null
  generation_status: string
  system_prompt_id: string
  offer_id: string | null
  used_in_campaign_id: string | null
  created_at: string
}

export interface Workspace {
  id: string
  name: string
  slug: string
  plan: string | null
  created_at: string
  updated_at: string
}

export interface Event {
  id: string
  campaign_send_id: string
  type: 'sent' | 'delivered' | 'opened' | 'clicked' | 'bounced' | 'replied'
  occurred_at: string
  metadata: Json | null
  ip_address: string | null
  user_agent: string | null
  created_at: string
}