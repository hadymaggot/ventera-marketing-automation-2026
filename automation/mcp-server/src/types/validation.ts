// Email Validation Types and Interfaces

export interface ValidationResult {
  email: string
  isValid: boolean
  score: number // 0-100
  details: ValidationDetails
  metadata: ValidationMetadata
}

export interface ValidationDetails {
  syntax: SyntaxValidation
  domain: DomainValidation  
  mx: MXValidation
  smtp: SMTPValidation
  disposable: DisposableCheck
  role: RoleCheck
  reputation: ReputationAnalysis
  suggestions?: string[]
}

export interface ValidationMetadata {
  country: string
  provider: string
  processingTimeMs: number
  validatedAt: Date
}

export interface SyntaxValidation {
  valid: boolean
  error?: string
}

export interface DomainValidation {
  valid: boolean
  exists: boolean
  type: DomainType
  error?: string
}

export interface MXValidation {
  valid: boolean
  records: string[]
  error?: string
}

export interface SMTPValidation {
  valid: boolean
  deliverable?: boolean
  error?: string
}

export interface DisposableCheck {
  isDisposable: boolean
  service?: string
}

export interface RoleCheck {
  isRole: boolean
  account?: string
}

export interface ReputationAnalysis {
  score: number
  risk: RiskLevel
}

export enum DomainType {
  CORPORATE = 'corporate',
  PERSONAL = 'personal', 
  EDUCATIONAL = 'educational',
  GOVERNMENT = 'government',
  DISPOSABLE = 'disposable',
  UNKNOWN = 'unknown'
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium', 
  HIGH = 'high',
  VERY_HIGH = 'very_high'
}

export interface ValidationOptions {
  skipSMTP?: boolean
  skipDNS?: boolean
  timeout?: number
  enableSuggestions?: boolean
  strictMode?: boolean
  indonesianOptimized?: boolean
}

// Bulk validation interfaces
export interface BulkValidationRequest {
  emails: string[]
  options?: ValidationOptions
  batchSize?: number
  concurrency?: number
  workspaceId: string
}

export interface BulkValidationResult {
  success: boolean
  results: ValidationResult[]
  summary: ValidationSummary
  processingTimeMs: number
  metadata: BulkValidationMetadata
}

export interface ValidationSummary {
  total: number
  valid: number
  invalid: number
  disposable: number
  roleAccounts: number
  averageScore: number
  validationRate: number // percentage
}

export interface BulkValidationMetadata {
  batchSize: number
  concurrency: number
  startedAt: Date
  completedAt: Date
  cacheHitRate: number
}

// Database interfaces
export interface EmailValidationRecord {
  id: string
  workspace_id: string
  email: string
  validation_result: ValidationResult
  confidence_score: number
  validation_type: ValidationType
  created_at: Date
  updated_at: Date
}

export interface DomainReputationRecord {
  id: string
  domain: string
  reputation_score: number
  domain_type: DomainType
  mx_records: string[]
  last_checked: Date
  metadata: Record<string, any>
}

export interface ValidationSettingsRecord {
  id: string
  workspace_id: string
  settings: ValidationSettings
  created_at: Date
  updated_at: Date
}

export interface ValidationMetricsRecord {
  id: string
  workspace_id: string
  date: Date
  total_validated: number
  valid_emails: number
  invalid_emails: number
  processing_time_ms: number
  created_at: Date
}

export interface ValidationSettings {
  skipSMTP: boolean
  skipDNS: boolean
  timeout: number
  strictMode: boolean
  indonesianOptimized: boolean
  autoValidateOnImport: boolean
  realTimeValidation: boolean
  cacheEnabled: boolean
  cacheTTL: number
  enableSuggestions: boolean
  blockedDomains: string[]
  allowedDomains: string[]
  customRoleAccounts: string[]
  minimumScore: number
  enableNotifications: boolean
}

export enum ValidationType {
  SINGLE = 'single',
  BULK = 'bulk', 
  IMPORT = 'import',
  REALTIME = 'realtime'
}

// API request/response interfaces
export interface ValidateSingleEmailRequest {
  email: string
  options?: ValidationOptions
  workspaceId: string
}

export interface ValidateSingleEmailResponse {
  success: boolean
  result: ValidationResult
  cached: boolean
  processingTimeMs: number
}

export interface ValidateBulkEmailsRequest {
  emails: string[]
  options?: ValidationOptions
  batchSize?: number
  concurrency?: number
  workspaceId: string
  saveToHistory?: boolean
}

export interface ValidateBulkEmailsResponse {
  success: boolean
  jobId: string
  results?: ValidationResult[]
  summary?: ValidationSummary
  status: JobStatus
  estimatedCompletionTime?: number
}

export interface ValidationHistoryRequest {
  workspaceId: string
  email?: string
  startDate?: Date
  endDate?: Date
  limit?: number
  offset?: number
  validOnly?: boolean
}

export interface ValidationHistoryResponse {
  success: boolean
  history: EmailValidationRecord[]
  total: number
  pagination: {
    limit: number
    offset: number
    hasMore: boolean
  }
}

export interface DomainAnalysisRequest {
  domain: string
  workspaceId: string
  detailed?: boolean
}

export interface DomainAnalysisResponse {
  success: boolean
  domain: string
  analysis: {
    reputation: ReputationAnalysis
    type: DomainType
    mxRecords: string[]
    validationHistory: ValidationSummary
    riskFactors: RiskFactor[]
    recommendations: string[]
  }
}

export interface RiskFactor {
  factor: string
  severity: RiskLevel
  description: string
  impact: number
}

export interface UpdateValidationSettingsRequest {
  workspaceId: string
  settings: Partial<ValidationSettings>
}

export interface UpdateValidationSettingsResponse {
  success: boolean
  settings: ValidationSettings
  message: string
}

// Real-time validation interfaces
export interface RealTimeValidationRequest {
  email: string
  workspaceId: string
  context?: ValidationContext
}

export interface RealTimeValidationResponse {
  valid: boolean
  score: number
  suggestions?: string[]
  warnings?: string[]
  processingTimeMs: number
}

export enum ValidationContext {
  CONTACT_CREATION = 'contact_creation',
  CSV_IMPORT = 'csv_import',
  CAMPAIGN_CREATION = 'campaign_creation',
  LIST_UPDATE = 'list_update',
  MANUAL_VALIDATION = 'manual_validation'
}

// List health interfaces
export interface ListHealthRequest {
  listId: string
  workspaceId: string
  forceRefresh?: boolean
}

export interface ListHealthResponse {
  success: boolean
  listId: string
  health: ListHealthMetrics
  recommendations: HealthRecommendation[]
  lastUpdated: Date
}

export interface ListHealthMetrics {
  totalContacts: number
  validEmails: number
  invalidEmails: number
  disposableEmails: number
  roleAccounts: number
  averageScore: number
  healthScore: number // 0-100
  deliverabilityPrediction: number // 0-100
  riskDistribution: {
    low: number
    medium: number
    high: number
    veryHigh: number
  }
}

export interface HealthRecommendation {
  type: RecommendationType
  priority: Priority
  title: string
  description: string
  action: string
  impact: string
}

export enum RecommendationType {
  CLEANUP = 'cleanup',
  SEGMENT = 'segment',
  RE_VALIDATE = 're_validate',
  EXCLUDE = 'exclude',
  MONITOR = 'monitor'
}

export enum Priority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

export enum JobStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled'
}

// Campaign optimization interfaces
export interface CampaignValidationRequest {
  campaignId: string
  workspaceId: string
  validateContacts?: boolean
  optimizeDeliverability?: boolean
}

export interface CampaignValidationResponse {
  success: boolean
  campaignId: string
  validation: CampaignValidationResult
  optimizations: CampaignOptimization[]
}

export interface CampaignValidationResult {
  totalContacts: number
  validContacts: number
  invalidContacts: number
  disposableContacts: number
  roleContacts: number
  predictedDeliverability: number
  riskScore: number
  readinessScore: number
}

export interface CampaignOptimization {
  type: OptimizationType
  description: string
  impact: string
  action: string
  estimatedImprovement: number
}

export enum OptimizationType {
  EXCLUDE_INVALID = 'exclude_invalid',
  EXCLUDE_DISPOSABLE = 'exclude_disposable',
  EXCLUDE_ROLE = 'exclude_role',
  SEGMENT_BY_SCORE = 'segment_by_score',
  THROTTLE_ADJUSTMENT = 'throttle_adjustment',
  SENDER_OPTIMIZATION = 'sender_optimization'
}

// Performance monitoring
export interface ValidationPerformanceMetrics {
  workspaceId: string
  period: MetricsPeriod
  metrics: {
    totalValidations: number
    validationRate: number // emails/minute
    averageProcessingTime: number // ms
    cacheHitRate: number // percentage
    accuracy: number // percentage
    errorRate: number // percentage
  }
  trends: {
    validations: TimeSeriesData[]
    performance: TimeSeriesData[]
    accuracy: TimeSeriesData[]
  }
}

export interface TimeSeriesData {
  timestamp: Date
  value: number
}

export enum MetricsPeriod {
  HOUR = 'hour',
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month'
}

// Error types
export class ValidationError extends Error {
  constructor(
    message: string,
    public code: ValidationErrorCode,
    public details?: any
  ) {
    super(message)
    this.name = 'ValidationError'
  }
}

export enum ValidationErrorCode {
  INVALID_EMAIL = 'INVALID_EMAIL',
  DNS_ERROR = 'DNS_ERROR',
  SMTP_ERROR = 'SMTP_ERROR',
  TIMEOUT_ERROR = 'TIMEOUT_ERROR',
  RATE_LIMIT = 'RATE_LIMIT',
  DATABASE_ERROR = 'DATABASE_ERROR',
  CONFIGURATION_ERROR = 'CONFIGURATION_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

// Events for real-time updates
export interface ValidationEvent {
  type: ValidationEventType
  workspaceId: string
  timestamp: Date
  data: any
}

export enum ValidationEventType {
  VALIDATION_COMPLETED = 'validation_completed',
  BULK_VALIDATION_PROGRESS = 'bulk_validation_progress',
  LIST_HEALTH_UPDATED = 'list_health_updated',
  DOMAIN_REPUTATION_UPDATED = 'domain_reputation_updated',
  SETTINGS_UPDATED = 'settings_updated'
}