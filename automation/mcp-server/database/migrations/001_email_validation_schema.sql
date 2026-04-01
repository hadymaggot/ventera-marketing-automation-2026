-- Email Validation System Database Migration
-- SalesLink Email Validation Enhancement
-- Created: 2026-04-01

-- Enable UUID extension if not exists
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Email validation results table
CREATE TABLE email_validations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL,
  email TEXT NOT NULL,
  validation_result JSONB NOT NULL,
  confidence_score NUMERIC(5,2) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 100),
  validation_type TEXT NOT NULL CHECK (validation_type IN ('single', 'bulk', 'import', 'realtime')),
  is_valid BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Indexes for performance
  CONSTRAINT email_validations_workspace_email_unique UNIQUE (workspace_id, email),
  
  -- Foreign key constraint (assuming workspaces table exists)
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Indexes for email_validations
CREATE INDEX idx_email_validations_workspace_id ON email_validations(workspace_id);
CREATE INDEX idx_email_validations_email ON email_validations(email);
CREATE INDEX idx_email_validations_score ON email_validations(confidence_score DESC);
CREATE INDEX idx_email_validations_valid ON email_validations(is_valid);
CREATE INDEX idx_email_validations_created_at ON email_validations(created_at DESC);
CREATE INDEX idx_email_validations_type ON email_validations(validation_type);

-- Domain reputation table
CREATE TABLE domain_reputation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  domain TEXT UNIQUE NOT NULL,
  reputation_score NUMERIC(5,2) NOT NULL DEFAULT 50.0 CHECK (reputation_score >= 0 AND reputation_score <= 100),
  domain_type TEXT NOT NULL DEFAULT 'unknown' CHECK (domain_type IN ('corporate', 'personal', 'educational', 'government', 'disposable', 'unknown')),
  risk_level TEXT NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low', 'medium', 'high', 'very_high')),
  mx_records JSONB,
  is_disposable BOOLEAN NOT NULL DEFAULT false,
  is_blocked BOOLEAN NOT NULL DEFAULT false,
  validation_count INTEGER NOT NULL DEFAULT 0,
  success_rate NUMERIC(5,2) DEFAULT 0.0,
  last_checked TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for domain_reputation
CREATE INDEX idx_domain_reputation_domain ON domain_reputation(domain);
CREATE INDEX idx_domain_reputation_score ON domain_reputation(reputation_score DESC);
CREATE INDEX idx_domain_reputation_type ON domain_reputation(domain_type);
CREATE INDEX idx_domain_reputation_risk ON domain_reputation(risk_level);
CREATE INDEX idx_domain_reputation_disposable ON domain_reputation(is_disposable);
CREATE INDEX idx_domain_reputation_last_checked ON domain_reputation(last_checked);

-- Validation settings per workspace
CREATE TABLE validation_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID UNIQUE NOT NULL,
  settings JSONB NOT NULL DEFAULT '{
    "skipSMTP": false,
    "skipDNS": false, 
    "timeout": 5000,
    "strictMode": false,
    "indonesianOptimized": true,
    "autoValidateOnImport": true,
    "realTimeValidation": true,
    "cacheEnabled": true,
    "cacheTTL": 3600,
    "enableSuggestions": true,
    "blockedDomains": [],
    "allowedDomains": [],
    "customRoleAccounts": [],
    "minimumScore": 60,
    "enableNotifications": false
  }',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Index for validation_settings
CREATE INDEX idx_validation_settings_workspace_id ON validation_settings(workspace_id);

-- Validation metrics for performance tracking
CREATE TABLE validation_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL,
  metric_date DATE NOT NULL,
  total_validated INTEGER NOT NULL DEFAULT 0,
  valid_emails INTEGER NOT NULL DEFAULT 0,
  invalid_emails INTEGER NOT NULL DEFAULT 0,
  disposable_emails INTEGER NOT NULL DEFAULT 0,
  role_emails INTEGER NOT NULL DEFAULT 0,
  average_score NUMERIC(5,2) DEFAULT 0.0,
  average_processing_time_ms INTEGER DEFAULT 0,
  cache_hit_rate NUMERIC(5,2) DEFAULT 0.0,
  error_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT validation_metrics_workspace_date_unique UNIQUE (workspace_id, metric_date),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Indexes for validation_metrics
CREATE INDEX idx_validation_metrics_workspace_id ON validation_metrics(workspace_id);
CREATE INDEX idx_validation_metrics_date ON validation_metrics(metric_date DESC);

-- Bulk validation jobs tracking
CREATE TABLE validation_jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL,
  job_type TEXT NOT NULL CHECK (job_type IN ('bulk_validation', 'list_health_check', 'domain_analysis')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')),
  total_items INTEGER NOT NULL DEFAULT 0,
  processed_items INTEGER NOT NULL DEFAULT 0,
  successful_items INTEGER NOT NULL DEFAULT 0,
  failed_items INTEGER NOT NULL DEFAULT 0,
  job_data JSONB DEFAULT '{}',
  result_data JSONB DEFAULT '{}',
  error_message TEXT,
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  estimated_completion_time TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Indexes for validation_jobs
CREATE INDEX idx_validation_jobs_workspace_id ON validation_jobs(workspace_id);
CREATE INDEX idx_validation_jobs_status ON validation_jobs(status);
CREATE INDEX idx_validation_jobs_type ON validation_jobs(job_type);
CREATE INDEX idx_validation_jobs_created_at ON validation_jobs(created_at DESC);

-- List health tracking
CREATE TABLE list_health (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  list_id UUID NOT NULL,
  workspace_id UUID NOT NULL,
  health_score NUMERIC(5,2) NOT NULL DEFAULT 50.0 CHECK (health_score >= 0 AND health_score <= 100),
  total_contacts INTEGER NOT NULL DEFAULT 0,
  valid_contacts INTEGER NOT NULL DEFAULT 0,
  invalid_contacts INTEGER NOT NULL DEFAULT 0,
  disposable_contacts INTEGER NOT NULL DEFAULT 0,
  role_contacts INTEGER NOT NULL DEFAULT 0,
  deliverability_prediction NUMERIC(5,2) DEFAULT 0.0,
  risk_distribution JSONB DEFAULT '{"low": 0, "medium": 0, "high": 0, "very_high": 0}',
  last_validated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  validation_job_id UUID,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT list_health_list_id_unique UNIQUE (list_id),
  FOREIGN KEY (list_id) REFERENCES lists(id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (validation_job_id) REFERENCES validation_jobs(id) ON DELETE SET NULL
);

-- Indexes for list_health
CREATE INDEX idx_list_health_list_id ON list_health(list_id);
CREATE INDEX idx_list_health_workspace_id ON list_health(workspace_id);
CREATE INDEX idx_list_health_score ON list_health(health_score DESC);
CREATE INDEX idx_list_health_last_validated ON list_health(last_validated DESC);

-- Add email validation columns to existing contacts table
ALTER TABLE contacts 
ADD COLUMN IF NOT EXISTS email_validation_score NUMERIC(5,2) DEFAULT NULL CHECK (email_validation_score IS NULL OR (email_validation_score >= 0 AND email_validation_score <= 100)),
ADD COLUMN IF NOT EXISTS email_validation_status TEXT DEFAULT 'pending' CHECK (email_validation_status IN ('pending', 'valid', 'invalid', 'disposable', 'role', 'unknown')),
ADD COLUMN IF NOT EXISTS email_validation_date TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS email_validation_details JSONB DEFAULT NULL,
ADD COLUMN IF NOT EXISTS domain_type TEXT DEFAULT 'unknown' CHECK (domain_type IN ('corporate', 'personal', 'educational', 'government', 'disposable', 'unknown')),
ADD COLUMN IF NOT EXISTS risk_level TEXT DEFAULT 'medium' CHECK (risk_level IN ('low', 'medium', 'high', 'very_high'));

-- Indexes for new contacts columns
CREATE INDEX IF NOT EXISTS idx_contacts_validation_score ON contacts(email_validation_score DESC);
CREATE INDEX IF NOT EXISTS idx_contacts_validation_status ON contacts(email_validation_status);
CREATE INDEX IF NOT EXISTS idx_contacts_domain_type ON contacts(domain_type);
CREATE INDEX IF NOT EXISTS idx_contacts_risk_level ON contacts(risk_level);

-- Add validation columns to existing lists table
ALTER TABLE lists
ADD COLUMN IF NOT EXISTS validation_health_score NUMERIC(5,2) DEFAULT NULL CHECK (validation_health_score IS NULL OR (validation_health_score >= 0 AND validation_health_score <= 100)),
ADD COLUMN IF NOT EXISTS last_validation_check TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS total_valid_emails INTEGER DEFAULT NULL,
ADD COLUMN IF NOT EXISTS total_invalid_emails INTEGER DEFAULT NULL,
ADD COLUMN IF NOT EXISTS validation_status TEXT DEFAULT 'pending' CHECK (validation_status IN ('pending', 'validating', 'completed', 'failed'));

-- Index for new lists columns
CREATE INDEX IF NOT EXISTS idx_lists_health_score ON lists(validation_health_score DESC);
CREATE INDEX IF NOT EXISTS idx_lists_validation_status ON lists(validation_status);

-- Campaign validation enhancement
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS validation_required BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS min_validation_score NUMERIC(5,2) DEFAULT 60.0 CHECK (min_validation_score >= 0 AND min_validation_score <= 100),
ADD COLUMN IF NOT EXISTS exclude_disposable BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS exclude_role_accounts BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS predicted_deliverability NUMERIC(5,2) DEFAULT NULL CHECK (predicted_deliverability IS NULL OR (predicted_deliverability >= 0 AND predicted_deliverability <= 100)),
ADD COLUMN IF NOT EXISTS validation_job_id UUID DEFAULT NULL,
ADD COLUMN IF NOT EXISTS last_validation_check TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Index for campaign validation columns
CREATE INDEX IF NOT EXISTS idx_campaigns_validation_required ON campaigns(validation_required);
CREATE INDEX IF NOT EXISTS idx_campaigns_min_score ON campaigns(min_validation_score);

-- Functions for automatic updates

-- Function to update validation metrics
CREATE OR REPLACE FUNCTION update_validation_metrics()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO validation_metrics (
    workspace_id, 
    metric_date, 
    total_validated, 
    valid_emails, 
    invalid_emails,
    average_score,
    updated_at
  )
  VALUES (
    NEW.workspace_id,
    DATE(NEW.created_at),
    1,
    CASE WHEN NEW.is_valid THEN 1 ELSE 0 END,
    CASE WHEN NEW.is_valid THEN 0 ELSE 1 END,
    NEW.confidence_score,
    NOW()
  )
  ON CONFLICT (workspace_id, metric_date)
  DO UPDATE SET
    total_validated = validation_metrics.total_validated + 1,
    valid_emails = validation_metrics.valid_emails + CASE WHEN NEW.is_valid THEN 1 ELSE 0 END,
    invalid_emails = validation_metrics.invalid_emails + CASE WHEN NEW.is_valid THEN 0 ELSE 1 END,
    average_score = (validation_metrics.average_score * validation_metrics.total_validated + NEW.confidence_score) / (validation_metrics.total_validated + 1),
    updated_at = NOW();
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for automatic metrics update
CREATE TRIGGER trigger_update_validation_metrics
  AFTER INSERT ON email_validations
  FOR EACH ROW
  EXECUTE FUNCTION update_validation_metrics();

-- Function to update domain reputation
CREATE OR REPLACE FUNCTION update_domain_reputation()
RETURNS TRIGGER AS $$
DECLARE
  email_domain TEXT;
  validation_data JSONB;
BEGIN
  -- Extract domain from email
  email_domain := split_part(NEW.email, '@', 2);
  validation_data := NEW.validation_result;
  
  -- Update or insert domain reputation
  INSERT INTO domain_reputation (
    domain,
    reputation_score,
    domain_type,
    validation_count,
    success_rate,
    last_checked,
    updated_at
  )
  VALUES (
    email_domain,
    (validation_data->>'score')::NUMERIC,
    COALESCE((validation_data->'details'->'domain'->>'type')::TEXT, 'unknown'),
    1,
    CASE WHEN NEW.is_valid THEN 100.0 ELSE 0.0 END,
    NOW(),
    NOW()
  )
  ON CONFLICT (domain)
  DO UPDATE SET
    validation_count = domain_reputation.validation_count + 1,
    success_rate = (domain_reputation.success_rate * domain_reputation.validation_count + CASE WHEN NEW.is_valid THEN 100.0 ELSE 0.0 END) / (domain_reputation.validation_count + 1),
    reputation_score = (domain_reputation.reputation_score + (validation_data->>'score')::NUMERIC) / 2,
    last_checked = NOW(),
    updated_at = NOW();
    
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for automatic domain reputation update
CREATE TRIGGER trigger_update_domain_reputation
  AFTER INSERT ON email_validations
  FOR EACH ROW
  EXECUTE FUNCTION update_domain_reputation();

-- Function to update contact validation data
CREATE OR REPLACE FUNCTION update_contact_validation()
RETURNS TRIGGER AS $$
DECLARE
  validation_data JSONB;
BEGIN
  validation_data := NEW.validation_result;
  
  -- Update contact validation fields
  UPDATE contacts 
  SET 
    email_validation_score = NEW.confidence_score,
    email_validation_status = CASE 
      WHEN NEW.is_valid THEN 'valid'
      WHEN (validation_data->'details'->'disposable'->>'isDisposable')::BOOLEAN THEN 'disposable'
      WHEN (validation_data->'details'->'role'->>'isRole')::BOOLEAN THEN 'role'
      ELSE 'invalid'
    END,
    email_validation_date = NEW.created_at,
    email_validation_details = validation_data->'details',
    domain_type = COALESCE((validation_data->'details'->'domain'->>'type')::TEXT, 'unknown'),
    risk_level = COALESCE((validation_data->'details'->'reputation'->>'risk')::TEXT, 'medium'),
    updated_at = NOW()
  WHERE workspace_id = NEW.workspace_id AND email = NEW.email;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update contact validation data
CREATE TRIGGER trigger_update_contact_validation
  AFTER INSERT ON email_validations
  FOR EACH ROW
  EXECUTE FUNCTION update_contact_validation();

-- Function to update list health scores
CREATE OR REPLACE FUNCTION update_list_health_scores()
RETURNS TRIGGER AS $$
BEGIN
  -- Update list health for all lists containing this contact
  UPDATE lists 
  SET 
    validation_health_score = (
      SELECT COALESCE(AVG(c.email_validation_score), 50.0)
      FROM list_contacts lc
      JOIN contacts c ON c.id = lc.contact_id
      WHERE lc.list_id = lists.id 
        AND c.email_validation_score IS NOT NULL
    ),
    total_valid_emails = (
      SELECT COUNT(*)
      FROM list_contacts lc
      JOIN contacts c ON c.id = lc.contact_id
      WHERE lc.list_id = lists.id 
        AND c.email_validation_status = 'valid'
    ),
    total_invalid_emails = (
      SELECT COUNT(*)
      FROM list_contacts lc
      JOIN contacts c ON c.id = lc.contact_id
      WHERE lc.list_id = lists.id 
        AND c.email_validation_status IN ('invalid', 'disposable', 'role')
    ),
    last_validation_check = NOW(),
    updated_at = NOW()
  WHERE id IN (
    SELECT DISTINCT lc.list_id 
    FROM list_contacts lc
    JOIN contacts c ON c.id = lc.contact_id
    WHERE c.workspace_id = NEW.workspace_id AND c.email = NEW.email
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update list health when contact validation changes
CREATE TRIGGER trigger_update_list_health
  AFTER UPDATE OF email_validation_score, email_validation_status ON contacts
  FOR EACH ROW
  EXECUTE FUNCTION update_list_health_scores();

-- Insert default validation settings for existing workspaces
INSERT INTO validation_settings (workspace_id)
SELECT id FROM workspaces 
WHERE id NOT IN (SELECT workspace_id FROM validation_settings);

-- Add comments for documentation
COMMENT ON TABLE email_validations IS 'Stores email validation results with detailed analysis';
COMMENT ON TABLE domain_reputation IS 'Tracks domain reputation scores and metadata for faster lookups';
COMMENT ON TABLE validation_settings IS 'Per-workspace validation configuration';
COMMENT ON TABLE validation_metrics IS 'Daily aggregated validation performance metrics';
COMMENT ON TABLE validation_jobs IS 'Tracks bulk validation and analysis jobs';
COMMENT ON TABLE list_health IS 'List health scores and metrics for email lists';

COMMENT ON COLUMN email_validations.validation_result IS 'Full JSON validation result including all checks';
COMMENT ON COLUMN email_validations.confidence_score IS 'Overall validation confidence score (0-100)';
COMMENT ON COLUMN domain_reputation.reputation_score IS 'Domain reputation score (0-100)';
COMMENT ON COLUMN domain_reputation.success_rate IS 'Percentage of successful validations for this domain';

-- Create indexes for performance optimization
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_email_validations_composite 
ON email_validations(workspace_id, is_valid, confidence_score DESC, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_domain_reputation_composite
ON domain_reputation(domain_type, reputation_score DESC, is_disposable);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_contacts_validation_composite
ON contacts(workspace_id, email_validation_status, email_validation_score DESC) 
WHERE email_validation_score IS NOT NULL;

-- Grant appropriate permissions (adjust as needed for your setup)
-- GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO saleslink_app;
-- GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO saleslink_app;

-- Migration completed
SELECT 'Email Validation Schema Migration Completed Successfully' as result;