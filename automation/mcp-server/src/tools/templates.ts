import { Tool } from '@modelcontextprotocol/sdk/types.js'
import { SalesLinkAPIService } from '../services/saleslink-api'
import { CreateTemplateSchema } from '../types/mcp'
import { z } from 'zod'

export const templatesTools: Tool[] = [
  {
    name: 'saleslink_create_template',
    description: 'Create email template baru untuk campaigns. Template bisa menggunakan variables untuk personalization',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace SalesLink'
        },
        name: {
          type: 'string',
          description: 'Nama template yang descriptive'
        },
        subject: {
          type: 'string',
          description: 'Subject line email (bisa menggunakan variables seperti {{first_name}})'
        },
        body_text: {
          type: 'string',
          description: 'Plain text content email dengan support untuk variables'
        },
        body_html: {
          type: 'string',
          description: 'Optional: HTML content untuk rich email formatting'
        },
        variables: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional: Array variables yang digunakan (contoh: ["first_name", "company", "title"])'
        }
      },
      required: ['workspace_id', 'name', 'subject', 'body_text']
    }
  },

  {
    name: 'saleslink_list_templates',
    description: 'List email templates dengan filtering dan pagination',
    inputSchema: {
      type: 'object',
      properties: {
        workspace_id: {
          type: 'string',
          description: 'ID workspace'
        },
        search: {
          type: 'string',
          description: 'Optional: Search template by name atau content'
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description: 'Jumlah templates yang ditampilkan'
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
  },

  {
    name: 'saleslink_get_template',
    description: 'Get detail template tertentu',
    inputSchema: {
      type: 'object',
      properties: {
        template_id: {
          type: 'string',
          description: 'ID template yang akan diambil'
        }
      },
      required: ['template_id']
    }
  },

  {
    name: 'saleslink_update_template',
    description: 'Update existing email template',
    inputSchema: {
      type: 'object',
      properties: {
        template_id: {
          type: 'string',
          description: 'ID template yang akan diupdate'
        },
        name: {
          type: 'string',
          description: 'Optional: Update nama template'
        },
        subject: {
          type: 'string',
          description: 'Optional: Update subject line'
        },
        body_text: {
          type: 'string',
          description: 'Optional: Update plain text content'
        },
        body_html: {
          type: 'string',
          description: 'Optional: Update HTML content'
        },
        variables: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional: Update variables array'
        }
      },
      required: ['template_id']
    }
  },

  {
    name: 'saleslink_delete_template',
    description: 'Delete email template (hati-hati: tidak bisa di-undo)',
    inputSchema: {
      type: 'object',
      properties: {
        template_id: {
          type: 'string',
          description: 'ID template yang akan dihapus'
        }
      },
      required: ['template_id']
    }
  },

  {
    name: 'saleslink_preview_template',
    description: 'Preview template dengan sample data untuk testing personalization',
    inputSchema: {
      type: 'object',
      properties: {
        template_id: {
          type: 'string',
          description: 'ID template untuk preview'
        },
        sample_data: {
          type: 'object',
          description: 'Optional: Sample contact data untuk testing variables (contoh: {"first_name": "John", "company": "Tech Corp"})'
        }
      },
      required: ['template_id']
    }
  }
]

const ListTemplatesSchema = z.object({
  workspace_id: z.string(),
  search: z.string().optional(),
  limit: z.number().min(1).max(100).default(20),
  offset: z.number().min(0).default(0)
})

const GetTemplateSchema = z.object({
  template_id: z.string()
})

const UpdateTemplateSchema = z.object({
  template_id: z.string(),
  name: z.string().optional(),
  subject: z.string().optional(),
  body_text: z.string().optional(),
  body_html: z.string().optional(),
  variables: z.array(z.string()).optional()
})

const DeleteTemplateSchema = z.object({
  template_id: z.string()
})

const PreviewTemplateSchema = z.object({
  template_id: z.string(),
  sample_data: z.record(z.string()).optional()
})

export async function handleTemplatesTool(
  name: string,
  arguments_: unknown,
  apiService: SalesLinkAPIService
): Promise<any> {
  // Check authentication for all template tools
  const session = apiService.getCurrentSession()
  if (!session) {
    return {
      success: false,
      error: 'Not authenticated. Please login first using saleslink_login',
      code: 'AUTH_REQUIRED'
    }
  }

  switch (name) {
    case 'saleslink_create_template': {
      try {
        const templateData = CreateTemplateSchema.parse(arguments_)
        
        console.log(`📝 Creating template: ${templateData.name}`)
        
        const result = await apiService.createTemplate(templateData)

        // Extract variables from content if not provided
        const detectedVariables = extractVariablesFromContent(
          templateData.subject + ' ' + templateData.body_text + ' ' + (templateData.body_html || '')
        )

        return {
          ...result,
          detected_variables: detectedVariables,
          message: `Template "${result.template_name}" created successfully`,
          usage_tips: [
            'Use variables like {{first_name}} for personalization',
            'Preview template before using in campaigns',
            'Test with sample data using saleslink_preview_template'
          ]
        }

      } catch (error: any) {
        console.error('❌ Template creation failed:', error)
        return {
          success: false,
          error: error.message || 'Failed to create template',
          code: error.code || 'CREATE_TEMPLATE_ERROR',
          details: error.details
        }
      }
    }

    case 'saleslink_list_templates': {
      try {
        const request = ListTemplatesSchema.parse(arguments_)
        
        // Get templates from database
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        let query = database['adminSupabase']
          .from('templates')
          .select('id, name, subject, created_at, updated_at, variables')
          .eq('workspace_id', request.workspace_id)
          .order('updated_at', { ascending: false })
          .range(request.offset, request.offset + request.limit - 1)

        if (request.search) {
          query = query.ilike('name', `%${request.search}%`)
        }

        const { data: templates, error } = await query

        if (error) {
          return {
            success: false,
            error: 'Failed to fetch templates',
            code: 'FETCH_ERROR',
            details: error
          }
        }

        return {
          success: true,
          templates: templates || [],
          pagination: {
            offset: request.offset,
            limit: request.limit,
            total_returned: templates?.length || 0
          },
          filters: {
            workspace_id: request.workspace_id,
            search: request.search || null
          },
          message: `Found ${templates?.length || 0} templates`
        }

      } catch (error: any) {
        console.error('❌ Failed to list templates:', error)
        return {
          success: false,
          error: error.message || 'Failed to list templates',
          code: error.code || 'LIST_ERROR'
        }
      }
    }

    case 'saleslink_get_template': {
      try {
        const request = GetTemplateSchema.parse(arguments_)
        
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        const { data: template, error } = await database['adminSupabase']
          .from('templates')
          .select('*')
          .eq('id', request.template_id)
          .eq('workspace_id', session.workspace_id)
          .single()

        if (error || !template) {
          return {
            success: false,
            error: 'Template not found or access denied',
            code: 'TEMPLATE_NOT_FOUND'
          }
        }

        // Extract variables from content
        const detectedVariables = extractVariablesFromContent(
          template.subject + ' ' + template.body_text + ' ' + (template.body_html || '')
        )

        return {
          success: true,
          template: {
            id: template.id,
            name: template.name,
            subject: template.subject,
            body_text: template.body_text,
            body_html: template.body_html,
            variables: template.variables,
            created_at: template.created_at,
            updated_at: template.updated_at
          },
          detected_variables: detectedVariables,
          message: `Template "${template.name}" retrieved successfully`
        }

      } catch (error: any) {
        console.error('❌ Failed to get template:', error)
        return {
          success: false,
          error: error.message || 'Failed to get template',
          code: error.code || 'GET_ERROR'
        }
      }
    }

    case 'saleslink_update_template': {
      try {
        const request = UpdateTemplateSchema.parse(arguments_)
        
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        // Build update object
        const updateData: any = {}
        if (request.name !== undefined) updateData.name = request.name
        if (request.subject !== undefined) updateData.subject = request.subject
        if (request.body_text !== undefined) updateData.body_text = request.body_text
        if (request.body_html !== undefined) updateData.body_html = request.body_html
        if (request.variables !== undefined) updateData.variables = request.variables

        if (Object.keys(updateData).length === 0) {
          return {
            success: false,
            error: 'No fields provided for update',
            code: 'NO_UPDATE_DATA'
          }
        }

        updateData.updated_at = new Date().toISOString()

        const { data: template, error } = await database['adminSupabase']
          .from('templates')
          .update(updateData)
          .eq('id', request.template_id)
          .eq('workspace_id', session.workspace_id)
          .select()
          .single()

        if (error || !template) {
          return {
            success: false,
            error: 'Template not found or update failed',
            code: 'UPDATE_FAILED',
            details: error
          }
        }

        console.log(`✅ Template updated: ${template.name} (${template.id})`)

        return {
          success: true,
          template: {
            id: template.id,
            name: template.name,
            subject: template.subject,
            updated_at: template.updated_at
          },
          message: `Template "${template.name}" updated successfully`
        }

      } catch (error: any) {
        console.error('❌ Failed to update template:', error)
        return {
          success: false,
          error: error.message || 'Failed to update template',
          code: error.code || 'UPDATE_ERROR'
        }
      }
    }

    case 'saleslink_delete_template': {
      try {
        const request = DeleteTemplateSchema.parse(arguments_)
        
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        // First get template name for response
        const { data: template } = await database['adminSupabase']
          .from('templates')
          .select('name')
          .eq('id', request.template_id)
          .eq('workspace_id', session.workspace_id)
          .single()

        const { error } = await database['adminSupabase']
          .from('templates')
          .delete()
          .eq('id', request.template_id)
          .eq('workspace_id', session.workspace_id)

        if (error) {
          return {
            success: false,
            error: 'Template not found or delete failed',
            code: 'DELETE_FAILED',
            details: error
          }
        }

        const templateName = template?.name || 'Unknown'
        console.log(`🗑️ Template deleted: ${templateName} (${request.template_id})`)

        return {
          success: true,
          template_id: request.template_id,
          template_name: templateName,
          message: `Template "${templateName}" deleted successfully`,
          warning: 'This action cannot be undone'
        }

      } catch (error: any) {
        console.error('❌ Failed to delete template:', error)
        return {
          success: false,
          error: error.message || 'Failed to delete template',
          code: error.code || 'DELETE_ERROR'
        }
      }
    }

    case 'saleslink_preview_template': {
      try {
        const request = PreviewTemplateSchema.parse(arguments_)
        
        const { DatabaseService } = await import('../services/database')
        const dbConfig = {
          supabase_url: process.env.SUPABASE_URL!,
          supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
          supabase_service_key: process.env.SUPABASE_SERVICE_KEY
        }
        const database = new DatabaseService(dbConfig)

        const { data: template, error } = await database['adminSupabase']
          .from('templates')
          .select('*')
          .eq('id', request.template_id)
          .eq('workspace_id', session.workspace_id)
          .single()

        if (error || !template) {
          return {
            success: false,
            error: 'Template not found',
            code: 'TEMPLATE_NOT_FOUND'
          }
        }

        // Default sample data
        const defaultSampleData = {
          first_name: 'John',
          last_name: 'Doe',
          name: 'John Doe',
          company: 'Tech Corp',
          title: 'CEO',
          email: 'john@techcorp.com',
          city: 'Jakarta',
          country: 'Indonesia'
        }

        const sampleData = { ...defaultSampleData, ...(request.sample_data || {}) }

        // Replace variables in content
        const previewSubject = replaceVariables(template.subject, sampleData)
        const previewBodyText = replaceVariables(template.body_text, sampleData)
        const previewBodyHtml = template.body_html ? replaceVariables(template.body_html, sampleData) : null

        // Detect variables
        const detectedVariables = extractVariablesFromContent(
          template.subject + ' ' + template.body_text + ' ' + (template.body_html || '')
        )

        return {
          success: true,
          template_info: {
            id: template.id,
            name: template.name
          },
          preview: {
            subject: previewSubject,
            body_text: previewBodyText,
            body_html: previewBodyHtml
          },
          sample_data_used: sampleData,
          detected_variables: detectedVariables,
          message: `Preview generated for template "${template.name}"`
        }

      } catch (error: any) {
        console.error('❌ Failed to preview template:', error)
        return {
          success: false,
          error: error.message || 'Failed to preview template',
          code: error.code || 'PREVIEW_ERROR'
        }
      }
    }

    default:
      throw new Error(`Unknown templates tool: ${name}`)
  }
}

// Helper functions
function extractVariablesFromContent(content: string): string[] {
  const variableRegex = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g
  const variables = new Set<string>()
  let match

  while ((match = variableRegex.exec(content)) !== null) {
    variables.add(match[1])
  }

  return Array.from(variables)
}

function replaceVariables(content: string, data: Record<string, any>): string {
  return content.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (match, variable) => {
    return data[variable] !== undefined ? String(data[variable]) : match
  })
}