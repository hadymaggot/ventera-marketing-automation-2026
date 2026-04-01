import { Tool } from '@modelcontextprotocol/sdk/types.js'
import { SalesLinkAPIService } from '../services/saleslink-api'
import { BulkUploadOptionsSchema, LeadSchema } from '../types/mcp'
import { z } from 'zod'

export const leadsTools: Tool[] = [
  {
    name: 'saleslink_upload_leads',
    description: 'Upload bulk leads dari CSV content atau JSON array. Mendukung massive upload (2000+ leads) dengan batch processing',
    inputSchema: {
      type: 'object',
      properties: {
        input: {
          oneOf: [
            {
              type: 'string',
              description: 'CSV content dengan headers: email, first_name, last_name, company, title, phone, city, state, country, linkedin_url, custom_1-5'
            },
            {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  email: { type: 'string', format: 'email' },
                  first_name: { type: 'string' },
                  last_name: { type: 'string' },
                  name: { type: 'string' },
                  company: { type: 'string' },
                  title: { type: 'string' },
                  phone: { type: 'string' },
                  city: { type: 'string' },
                  state: { type: 'string' },
                  country: { type: 'string' },
                  linkedin_url: { type: 'string' },
                  organization_name: { type: 'string' },
                  custom_1: { type: 'string' },
                  custom_2: { type: 'string' },
                  custom_3: { type: 'string' },
                  custom_4: { type: 'string' },
                  custom_5: { type: 'string' }
                },
                required: ['email']
              },
              description: 'Array of lead objects'
            }
          ]
        },
        workspace_id: {
          type: 'string',
          description: 'ID workspace SalesLink target'
        },
        list_id: {
          type: 'string',
          description: 'Optional: ID list untuk menambahkan leads. Jika kosong akan create list baru'
        },
        skip_duplicates: {
          type: 'boolean',
          default: true,
          description: 'Skip duplicate emails (berdasarkan workspace + email)'
        },
        batch_size: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          default: 100,
          description: 'Batch size untuk processing (optimal: 100-500 untuk massive uploads)'
        },
        auto_verify: {
          type: 'boolean',
          default: false,
          description: 'Auto-verify email addresses (memerlukan additional processing time)'
        }
      },
      required: ['input', 'workspace_id']
    }
  },

  {
    name: 'saleslink_validate_csv',
    description: 'Validate CSV structure dan preview parsing sebelum upload',
    inputSchema: {
      type: 'object',
      properties: {
        csv_content: {
          type: 'string',
          description: 'Raw CSV content untuk divalidasi'
        },
        preview_rows: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 5,
          description: 'Jumlah rows untuk preview parsing'
        }
      },
      required: ['csv_content']
    }
  },

  {
    name: 'saleslink_get_csv_template',
    description: 'Generate template CSV dengan sample data untuk lead upload',
    inputSchema: {
      type: 'object',
      properties: {},
      required: []
    }
  }
]

const UploadRequestSchema = z.object({
  input: z.union([
    z.string(), // CSV content
    z.array(LeadSchema) // Array of leads
  ]),
  workspace_id: z.string(),
  list_id: z.string().optional(),
  skip_duplicates: z.boolean().default(true),
  batch_size: z.number().min(1).max(1000).default(100),
  auto_verify: z.boolean().default(false)
})

const ValidateCSVSchema = z.object({
  csv_content: z.string(),
  preview_rows: z.number().min(1).max(50).default(5)
})

export async function handleLeadsTool(
  name: string,
  arguments_: unknown,
  apiService: SalesLinkAPIService
): Promise<any> {
  switch (name) {
    case 'saleslink_upload_leads': {
      try {
        const request = UploadRequestSchema.parse(arguments_)
        
        // Validate session
        const session = apiService.getCurrentSession()
        if (!session) {
          return {
            success: false,
            error: 'Not authenticated. Please login first using saleslink_login',
            code: 'AUTH_REQUIRED'
          }
        }

        const options = BulkUploadOptionsSchema.parse({
          workspace_id: request.workspace_id,
          list_id: request.list_id,
          skip_duplicates: request.skip_duplicates,
          batch_size: request.batch_size,
          auto_verify: request.auto_verify
        })

        console.log(`🚀 Starting bulk upload: ${typeof request.input === 'string' ? 'CSV' : 'JSON'} input, batch size: ${options.batch_size}`)

        const result = await apiService.uploadLeads(request.input, options)

        return {
          ...result,
          message: `Upload completed: ${result.imported} leads imported, ${result.duplicates} duplicates, ${result.errors} errors`,
          performance: {
            batch_size: options.batch_size,
            total_processed: result.processed,
            success_rate: ((result.imported / result.processed) * 100).toFixed(1) + '%'
          }
        }

      } catch (error: any) {
        console.error('❌ Upload failed:', error)
        return {
          success: false,
          error: error.message || 'Upload failed',
          code: error.code || 'UPLOAD_ERROR',
          details: error.details
        }
      }
    }

    case 'saleslink_validate_csv': {
      try {
        const request = ValidateCSVSchema.parse(arguments_)
        
        // Import CSV parser service directly untuk validation
        const { CSVParserService } = await import('../services/csv-parser')
        const csvParser = new CSVParserService()
        
        // Validate structure
        const structureValidation = csvParser.validateCSVStructure(request.csv_content)
        
        if (!structureValidation.isValid) {
          return {
            success: false,
            validation: structureValidation,
            message: 'CSV structure validation failed'
          }
        }

        // Preview parsing
        const lines = request.csv_content.split('\n')
        const previewContent = lines.slice(0, request.preview_rows + 1).join('\n') // +1 for header
        
        const previewResult = await csvParser.parseCSVContent(previewContent)

        return {
          success: true,
          validation: structureValidation,
          preview: {
            total_rows_detected: lines.length - 1, // Exclude header
            preview_rows: previewResult.leads.length,
            valid_leads: previewResult.leads,
            parsing_errors: previewResult.errors,
            sample_leads: previewResult.leads.slice(0, 3) // Show first 3 for preview
          },
          message: `CSV validation passed. Detected ${structureValidation.detectedHeaders.length} columns, ${lines.length - 1} data rows`
        }

      } catch (error: any) {
        return {
          success: false,
          error: error.message || 'CSV validation failed',
          code: 'VALIDATION_ERROR'
        }
      }
    }

    case 'saleslink_get_csv_template': {
      try {
        const { CSVParserService } = await import('../services/csv-parser')
        const csvParser = new CSVParserService()
        
        const templateCSV = csvParser.generateTemplateCSV()
        
        return {
          success: true,
          template_csv: templateCSV,
          instructions: {
            required_columns: ['email'],
            recommended_columns: ['first_name', 'last_name', 'company', 'title'],
            optional_columns: ['phone', 'city', 'state', 'country', 'linkedin_url', 'custom_1', 'custom_2', 'custom_3', 'custom_4', 'custom_5'],
            notes: [
              'Email column is required and must contain valid email addresses',
              'Custom columns (custom_1 to custom_5) can store additional lead data',
              'LinkedIn URL should be full URL format',
              'Use this template as starting point for your lead data'
            ]
          },
          message: 'CSV template generated with sample data'
        }

      } catch (error: any) {
        return {
          success: false,
          error: error.message || 'Failed to generate template',
          code: 'TEMPLATE_ERROR'
        }
      }
    }

    default:
      throw new Error(`Unknown leads tool: ${name}`)
  }
}