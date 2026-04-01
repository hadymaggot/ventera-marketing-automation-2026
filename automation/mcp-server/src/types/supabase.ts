// Re-export database types untuk compatibility dengan existing SalesLink schema
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      contacts: {
        Row: {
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
          custom_1: string | null
          custom_2: string | null
          custom_3: string | null
          custom_4: string | null
          custom_5: string | null
        }
        Insert: {
          id?: string
          workspace_id: string
          email: string
          first_name?: string | null
          last_name?: string | null
          name?: string | null
          company?: string | null
          title?: string | null
          phone?: string | null
          city?: string | null
          state?: string | null
          country?: string | null
          linkedin_url?: string | null
          organization_name?: string | null
          organization_annual_revenue?: number | null
          ai_generation_status?: string | null
          verification_status?: string | null
          created_at?: string
          updated_at?: string
          custom_1?: string | null
          custom_2?: string | null
          custom_3?: string | null
          custom_4?: string | null
          custom_5?: string | null
        }
        Update: {
          id?: string
          workspace_id?: string
          email?: string
          first_name?: string | null
          last_name?: string | null
          name?: string | null
          company?: string | null
          title?: string | null
          phone?: string | null
          city?: string | null
          state?: string | null
          country?: string | null
          linkedin_url?: string | null
          organization_name?: string | null
          organization_annual_revenue?: number | null
          ai_generation_status?: string | null
          verification_status?: string | null
          created_at?: string
          updated_at?: string
          custom_1?: string | null
          custom_2?: string | null
          custom_3?: string | null
          custom_4?: string | null
          custom_5?: string | null
        }
      }
      campaigns: {
        Row: {
          id: string
          workspace_id: string
          name: string
          status: string | null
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
        Insert: {
          id?: string
          workspace_id: string
          name: string
          status?: string | null
          list_id?: string | null
          sequence_id?: string | null
          scheduled_start?: string | null
          started_at?: string | null
          completed_at?: string | null
          sender_account_ids?: string[] | null
          throttle_per_hour?: number | null
          time_window_start?: string | null
          time_window_end?: string | null
          skip_weekends?: boolean | null
          timezone?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          workspace_id?: string
          name?: string
          status?: string | null
          list_id?: string | null
          sequence_id?: string | null
          scheduled_start?: string | null
          started_at?: string | null
          completed_at?: string | null
          sender_account_ids?: string[] | null
          throttle_per_hour?: number | null
          time_window_start?: string | null
          time_window_end?: string | null
          skip_weekends?: boolean | null
          timezone?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      templates: {
        Row: {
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
        Insert: {
          id?: string
          workspace_id: string
          name: string
          subject: string
          body_text?: string | null
          body_html?: string | null
          variables?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          workspace_id?: string
          name?: string
          subject?: string
          body_text?: string | null
          body_html?: string | null
          variables?: Json | null
          created_at?: string
          updated_at?: string
        }
      }
      lists: {
        Row: {
          id: string
          workspace_id: string
          name: string
          description: string | null
          contact_count: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          workspace_id: string
          name: string
          description?: string | null
          contact_count?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          workspace_id?: string
          name?: string
          description?: string | null
          contact_count?: number | null
          created_at?: string
          updated_at?: string
        }
      }
      campaign_sends: {
        Row: {
          id: string
          campaign_id: string
          contact_id: string
          status: string | null
          sender_account_id: string | null
          sent_at: string | null
          subject_line: string | null
          body_text: string | null
          body_html: string | null
          step_number: number
          scheduled_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          campaign_id: string
          contact_id: string
          status?: string | null
          sender_account_id?: string | null
          sent_at?: string | null
          subject_line?: string | null
          body_text?: string | null
          body_html?: string | null
          step_number: number
          scheduled_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          campaign_id?: string
          contact_id?: string
          status?: string | null
          sender_account_id?: string | null
          sent_at?: string | null
          subject_line?: string | null
          body_text?: string | null
          body_html?: string | null
          step_number?: number
          scheduled_at?: string | null
          created_at?: string
        }
      }
      sender_accounts: {
        Row: {
          id: string
          workspace_id: string
          name: string
          from_email: string
          from_name: string
          type: string
          status: string | null
          provider_config: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          workspace_id: string
          name: string
          from_email: string
          from_name: string
          type: string
          status?: string | null
          provider_config?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          workspace_id?: string
          name?: string
          from_email?: string
          from_name?: string
          type?: string
          status?: string | null
          provider_config?: Json
          created_at?: string
          updated_at?: string
        }
      }
      events: {
        Row: {
          id: string
          campaign_send_id: string
          type: string
          occurred_at: string
          metadata: Json | null
          ip_address: string | null
          user_agent: string | null
          created_at: string
        }
        Insert: {
          id?: string
          campaign_send_id: string
          type: string
          occurred_at?: string
          metadata?: Json | null
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          campaign_send_id?: string
          type?: string
          occurred_at?: string
          metadata?: Json | null
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
      }
      workspaces: {
        Row: {
          id: string
          name: string
          slug: string
          plan: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          slug: string
          plan?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          plan?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      workspace_members: {
        Row: {
          id: string
          workspace_id: string
          user_id: string
          role: string
          created_at: string
        }
        Insert: {
          id?: string
          workspace_id: string
          user_id: string
          role?: string
          created_at?: string
        }
        Update: {
          id?: string
          workspace_id?: string
          user_id?: string
          role?: string
          created_at?: string
        }
      }
      list_contacts: {
        Row: {
          id: string
          list_id: string
          contact_id: string
          added_at: string
        }
        Insert: {
          id?: string
          list_id: string
          contact_id: string
          added_at?: string
        }
        Update: {
          id?: string
          list_id?: string
          contact_id?: string
          added_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      update_list_contact_count: {
        Args: { list_id: string }
        Returns: void
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}