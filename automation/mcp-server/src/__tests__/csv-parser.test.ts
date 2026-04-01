import { CSVParserService } from '../services/csv-parser'

describe('CSVParserService', () => {
  let csvParser: CSVParserService

  beforeEach(() => {
    csvParser = new CSVParserService()
  })

  describe('parseCSVContent', () => {
    it('should parse valid CSV content correctly', async () => {
      const csvContent = `email,first_name,last_name,company
john@example.com,John,Doe,Tech Corp
jane@example.com,Jane,Smith,Design Co`

      const result = await csvParser.parseCSVContent(csvContent)

      expect(result.leads).toHaveLength(2)
      expect(result.leads[0]).toEqual({
        email: 'john@example.com',
        first_name: 'John',
        last_name: 'Doe',
        name: 'John Doe',
        company: 'Tech Corp',
        organization_name: 'Tech Corp'
      })
      expect(result.errors).toHaveLength(0)
      expect(result.summary.valid_leads).toBe(2)
      expect(result.summary.invalid_leads).toBe(0)
    })

    it('should handle invalid email addresses', async () => {
      const csvContent = `email,first_name,last_name
invalid-email,John,Doe
jane@example.com,Jane,Smith`

      const result = await csvParser.parseCSVContent(csvContent)

      expect(result.leads).toHaveLength(1)
      expect(result.errors).toHaveLength(1)
      expect(result.errors[0].row).toBe(1)
      expect(result.errors[0].errors[0]).toContain('email')
    })

    it('should normalize header names', async () => {
      const csvContent = `Email Address,First Name,Last Name,Company Name
john@example.com,John,Doe,Tech Corp`

      const result = await csvParser.parseCSVContent(csvContent)

      expect(result.leads).toHaveLength(1)
      expect(result.leads[0].email).toBe('john@example.com')
      expect(result.leads[0].first_name).toBe('John')
    })

    it('should handle empty and missing values', async () => {
      const csvContent = `email,first_name,last_name,company
john@example.com,,Doe,
jane@example.com,Jane,,Tech Corp`

      const result = await csvParser.parseCSVContent(csvContent)

      expect(result.leads).toHaveLength(2)
      expect(result.leads[0].first_name).toBeUndefined()
      expect(result.leads[0].last_name).toBe('Doe')
      expect(result.leads[1].last_name).toBeUndefined()
    })
  })

  describe('validateCSVStructure', () => {
    it('should validate required headers', () => {
      const csvContent = `first_name,last_name,company
John,Doe,Tech Corp`

      const validation = csvParser.validateCSVStructure(csvContent)

      expect(validation.isValid).toBe(false)
      expect(validation.errors).toContain('Required header missing: email')
    })

    it('should pass validation with required headers', () => {
      const csvContent = `email,first_name,last_name
john@example.com,John,Doe`

      const validation = csvParser.validateCSVStructure(csvContent)

      expect(validation.isValid).toBe(true)
      expect(validation.errors).toHaveLength(0)
      expect(validation.detectedHeaders).toContain('email')
    })

    it('should warn about unknown headers', () => {
      const csvContent = `email,unknown_field,first_name
john@example.com,value,John`

      const validation = csvParser.validateCSVStructure(csvContent)

      expect(validation.isValid).toBe(true)
      expect(validation.warnings.some(w => w.includes('unknown_field'))).toBe(true)
    })
  })

  describe('generateTemplateCSV', () => {
    it('should generate valid template CSV', () => {
      const template = csvParser.generateTemplateCSV()

      expect(template).toContain('email,first_name,last_name')
      expect(template).toContain('john.doe@example.com')
      expect(template).toContain('Tech Corp')
    })
  })
})