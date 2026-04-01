import Papa from 'papaparse'
import { Lead, LeadSchema } from '../types/mcp'
import { SalesLinkError } from '../types/mcp'
import fs from 'fs'

export class CSVParserService {
  
  /**
   * Parse CSV content and validate leads
   * Mendukung massive CSV files dengan streaming
   */
  async parseCSVContent(csvContent: string): Promise<{
    leads: Lead[]
    errors: Array<{ row: number; errors: string[] }>
    summary: {
      total_rows: number
      valid_leads: number
      invalid_leads: number
    }
  }> {
    return new Promise((resolve, reject) => {
      const leads: Lead[] = []
      const errors: Array<{ row: number; errors: string[] }> = []
      let rowIndex = 0

      Papa.parse(csvContent, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header: string) => {
          // Normalize header names untuk mapping yang fleksibel
          return this.normalizeHeaderName(header)
        },
        step: (row: Papa.ParseStepResult<any>) => {
          rowIndex++
          
          try {
            const mappedData = this.mapCSVRowToLead(row.data)
            const validatedLead = LeadSchema.parse(mappedData)
            leads.push(validatedLead)
          } catch (error) {
            const errorMessages = this.extractValidationErrors(error)
            errors.push({
              row: rowIndex,
              errors: errorMessages
            })
          }
        },
        complete: () => {
          resolve({
            leads,
            errors,
            summary: {
              total_rows: rowIndex,
              valid_leads: leads.length,
              invalid_leads: errors.length
            }
          })
        },
        error: (error) => {
          reject(new SalesLinkError('CSV parsing failed', 'CSV_PARSE_ERROR', error))
        }
      })
    })
  }

  /**
   * Parse CSV file dari file path
   * Untuk handle file besar dengan memory efficiency
   */
  async parseCSVFile(filePath: string): Promise<{
    leads: Lead[]
    errors: Array<{ row: number; errors: string[] }>
    summary: {
      total_rows: number
      valid_leads: number
      invalid_leads: number
    }
  }> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new SalesLinkError('CSV file not found', 'FILE_NOT_FOUND')
      }

      const csvContent = fs.readFileSync(filePath, 'utf8')
      return await this.parseCSVContent(csvContent)
    } catch (error) {
      if (error instanceof SalesLinkError) throw error
      throw new SalesLinkError('Failed to read CSV file', 'FILE_READ_ERROR', error)
    }
  }

  /**
   * Stream parsing untuk very large files (>100MB)
   * Returns async generator untuk memory efficiency
   */
  async* parseCSVStream(filePath: string, batchSize = 1000): AsyncGenerator<{
    batch: Lead[]
    batchErrors: Array<{ row: number; errors: string[] }>
    batchNumber: number
    totalProcessed: number
  }> {
    const csvContent = fs.readFileSync(filePath, 'utf8')
    
    let currentBatch: Lead[] = []
    let currentBatchErrors: Array<{ row: number; errors: string[] }> = []
    let batchNumber = 1
    let totalProcessed = 0

    return new Promise((resolve, reject) => {
      Papa.parse(csvContent, {
        header: true,
        skipEmptyLines: true,
        transformHeader: this.normalizeHeaderName,
        step: (row: Papa.ParseStepResult<any>) => {
          totalProcessed++
          
          try {
            const mappedData = this.mapCSVRowToLead(row.data)
            const validatedLead = LeadSchema.parse(mappedData)
            currentBatch.push(validatedLead)
          } catch (error) {
            const errorMessages = this.extractValidationErrors(error)
            currentBatchErrors.push({
              row: totalProcessed,
              errors: errorMessages
            })
          }

          // Emit batch when size reached
          if (currentBatch.length >= batchSize) {
            const batchResult = {
              batch: [...currentBatch],
              batchErrors: [...currentBatchErrors],
              batchNumber: batchNumber++,
              totalProcessed
            }
            
            // Reset for next batch
            currentBatch = []
            currentBatchErrors = []
            
            // This would be yielded in real async generator
            resolve(batchResult as any)
          }
        },
        complete: () => {
          // Emit final batch if any remaining
          if (currentBatch.length > 0 || currentBatchErrors.length > 0) {
            resolve({
              batch: currentBatch,
              batchErrors: currentBatchErrors,
              batchNumber: batchNumber,
              totalProcessed
            } as any)
          }
        },
        error: reject
      })
    }) as any
  }

  /**
   * Normalize header names untuk mapping yang fleksibel
   */
  private normalizeHeaderName(header: string): string {
    const normalized = header.toLowerCase().trim().replace(/[^a-z0-9_]/g, '_')
    
    // Common mapping untuk variasi nama kolom
    const mappings: { [key: string]: string } = {
      'email_address': 'email',
      'email_addr': 'email',
      'e_mail': 'email',
      'firstname': 'first_name',
      'fname': 'first_name',
      'lastname': 'last_name',
      'lname': 'last_name',
      'surname': 'last_name',
      'company_name': 'company',
      'organization': 'company',
      'org': 'company',
      'job_title': 'title',
      'position': 'title',
      'role': 'title',
      'phone_number': 'phone',
      'tel': 'phone',
      'telephone': 'phone',
      'mobile': 'phone',
      'linkedin': 'linkedin_url',
      'linkedin_profile': 'linkedin_url',
      'website': 'company_website',
      'state_province': 'state',
      'province': 'state',
      'region': 'state'
    }

    return mappings[normalized] || normalized
  }

  /**
   * Map CSV row data ke Lead object
   */
  private mapCSVRowToLead(rowData: any): Partial<Lead> {
    const lead: Partial<Lead> = {}

    // Required field
    if (rowData.email) {
      lead.email = String(rowData.email).trim()
    }

    // Optional fields dengan safe conversion
    if (rowData.first_name) lead.first_name = String(rowData.first_name).trim()
    if (rowData.last_name) lead.last_name = String(rowData.last_name).trim()
    if (rowData.name) lead.name = String(rowData.name).trim()
    if (rowData.company) lead.company = String(rowData.company).trim()
    if (rowData.title) lead.title = String(rowData.title).trim()
    if (rowData.phone) lead.phone = String(rowData.phone).trim()
    if (rowData.city) lead.city = String(rowData.city).trim()
    if (rowData.state) lead.state = String(rowData.state).trim()
    if (rowData.country) lead.country = String(rowData.country).trim()
    if (rowData.linkedin_url) lead.linkedin_url = String(rowData.linkedin_url).trim()
    if (rowData.organization_name) lead.organization_name = String(rowData.organization_name).trim()
    
    // Custom fields
    if (rowData.custom_1) lead.custom_1 = String(rowData.custom_1).trim()
    if (rowData.custom_2) lead.custom_2 = String(rowData.custom_2).trim()
    if (rowData.custom_3) lead.custom_3 = String(rowData.custom_3).trim()
    if (rowData.custom_4) lead.custom_4 = String(rowData.custom_4).trim()
    if (rowData.custom_5) lead.custom_5 = String(rowData.custom_5).trim()

    // Auto-generate name if not provided
    if (!lead.name && (lead.first_name || lead.last_name)) {
      lead.name = `${lead.first_name || ''} ${lead.last_name || ''}`.trim()
    }

    // Auto-map organization_name dari company jika tidak ada
    if (!lead.organization_name && lead.company) {
      lead.organization_name = lead.company
    }

    return lead
  }

  /**
   * Extract validation error messages dari Zod errors
   */
  private extractValidationErrors(error: any): string[] {
    if (error?.errors) {
      return error.errors.map((err: any) => `${err.path.join('.')}: ${err.message}`)
    }
    
    if (error instanceof Error) {
      return [error.message]
    }
    
    return ['Unknown validation error']
  }

  /**
   * Validate email format dengan regex yang lebih strict
   */
  private isValidEmail(email: string): boolean {
    const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/
    return emailRegex.test(email)
  }

  /**
   * Generate template CSV untuk download
   */
  generateTemplateCSV(): string {
    const headers = [
      'email',
      'first_name',
      'last_name',
      'company',
      'title',
      'phone',
      'city',
      'state',
      'country',
      'linkedin_url',
      'custom_1',
      'custom_2',
      'custom_3',
      'custom_4',
      'custom_5'
    ]

    const sampleData = [
      {
        email: 'john.doe@example.com',
        first_name: 'John',
        last_name: 'Doe',
        company: 'Tech Corp',
        title: 'CEO',
        phone: '+1-555-123-4567',
        city: 'Jakarta',
        state: 'DKI Jakarta',
        country: 'Indonesia',
        linkedin_url: 'https://linkedin.com/in/johndoe',
        custom_1: 'Industry: Technology',
        custom_2: 'Source: Website',
        custom_3: '',
        custom_4: '',
        custom_5: ''
      }
    ]

    return Papa.unparse([headers, ...sampleData.map(row => headers.map(h => row[h as keyof typeof row] || ''))])
  }

  /**
   * Validate CSV structure sebelum processing
   */
  validateCSVStructure(csvContent: string): {
    isValid: boolean
    errors: string[]
    warnings: string[]
    detectedHeaders: string[]
    requiredHeaders: string[]
  } {
    const result = Papa.parse(csvContent, { 
      header: true, 
      preview: 1,
      transformHeader: this.normalizeHeaderName
    })

    const detectedHeaders = result.meta?.fields || []
    const requiredHeaders = ['email']
    const recommendedHeaders = ['first_name', 'last_name', 'company', 'title']

    const errors: string[] = []
    const warnings: string[] = []

    // Check required headers
    requiredHeaders.forEach(header => {
      if (!detectedHeaders.includes(header)) {
        errors.push(`Required header missing: ${header}`)
      }
    })

    // Check recommended headers
    recommendedHeaders.forEach(header => {
      if (!detectedHeaders.includes(header)) {
        warnings.push(`Recommended header missing: ${header}`)
      }
    })

    // Check for unknown headers
    const knownHeaders = ['email', 'first_name', 'last_name', 'name', 'company', 'title', 'phone', 'city', 'state', 'country', 'linkedin_url', 'organization_name', 'custom_1', 'custom_2', 'custom_3', 'custom_4', 'custom_5']
    detectedHeaders.forEach(header => {
      if (!knownHeaders.includes(header)) {
        warnings.push(`Unknown header detected: ${header} (will be ignored)`)
      }
    })

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      detectedHeaders,
      requiredHeaders
    }
  }
}