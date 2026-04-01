const dns = require('dns').promises;
const SMTPChecker = require('./SMTPChecker');
const IndonesianPatterns = require('./IndonesianPatterns');
const ReputationEngine = require('./ReputationEngine');

class EmailValidator {
    constructor(options = {}) {
        this.confidenceThreshold = options.confidenceThreshold || 70;
        this.smtpChecker = new SMTPChecker();
        this.indonesianPatterns = new IndonesianPatterns();
        this.reputation = new ReputationEngine();
        
        // Load blacklists
        this.disposableProviders = new Set();
        this.roleAccounts = new Set(['admin', 'info', 'support', 'noreply', 'no-reply', 'contact', 'help', 'sales']);
        this.loadBlacklists();
    }

    async loadBlacklists() {
        try {
            // Load disposable email providers
            const disposableList = await require('fs').promises.readFile(
                require('path').join(__dirname, '../data/disposable-domains.json'), 
                'utf8'
            );
            JSON.parse(disposableList).forEach(domain => this.disposableProviders.add(domain.toLowerCase()));
        } catch (error) {
            console.warn('Gagal load disposable email list:', error.message);
        }
    }

    async validateEmail(email) {
        const startTime = Date.now();
        const result = {
            email: email.toLowerCase().trim(),
            valid: false,
            confidence: 0,
            reasons: [],
            checks: {},
            processingTime: 0,
            timestamp: new Date().toISOString()
        };

        try {
            // 1. Basic Syntax Validation
            const syntaxResult = this.validateSyntax(email);
            result.checks.syntax = syntaxResult;
            if (!syntaxResult.valid) {
                result.reasons.push(`Syntax invalid: ${syntaxResult.reason}`);
                result.processingTime = Date.now() - startTime;
                return result;
            }

            const [localPart, domain] = email.toLowerCase().split('@');

            // 2. Role Account Check
            const roleCheck = this.checkRoleAccount(localPart);
            result.checks.roleAccount = roleCheck;
            if (roleCheck.isRole) {
                result.confidence -= 30;
                result.reasons.push('Role account detected');
            }

            // 3. Disposable Email Check
            const disposableCheck = this.checkDisposableEmail(domain);
            result.checks.disposable = disposableCheck;
            if (disposableCheck.isDisposable) {
                result.reasons.push('Disposable email provider');
                result.processingTime = Date.now() - startTime;
                return result;
            }

            // 4. Domain Validation
            const domainResult = await this.validateDomain(domain);
            result.checks.domain = domainResult;
            if (!domainResult.valid) {
                result.reasons.push(`Domain invalid: ${domainResult.reason}`);
                result.processingTime = Date.now() - startTime;
                return result;
            }

            // 5. SMTP Verification
            const smtpResult = await this.smtpChecker.verifyEmail(email);
            result.checks.smtp = smtpResult;
            if (!smtpResult.deliverable) {
                result.confidence -= 40;
                result.reasons.push(`SMTP check failed: ${smtpResult.reason}`);
            }

            // 6. Indonesian Market Optimization
            const indonesianResult = this.indonesianPatterns.analyzeEmail(email);
            result.checks.indonesian = indonesianResult;
            result.confidence += indonesianResult.confidenceBoost;

            // 7. Reputation Check
            const reputationResult = await this.reputation.checkReputation(email, domain);
            result.checks.reputation = reputationResult;
            if (reputationResult.blacklisted) {
                result.reasons.push('Email in blacklist');
                result.processingTime = Date.now() - startTime;
                return result;
            }

            // 8. Calculate Final Confidence Score
            result.confidence = this.calculateConfidence(result.checks);
            result.valid = result.confidence >= this.confidenceThreshold;

            if (!result.valid) {
                result.reasons.push(`Confidence score too low: ${result.confidence}/${this.confidenceThreshold}`);
            }

        } catch (error) {
            result.reasons.push(`Validation error: ${error.message}`);
            console.error('Email validation error:', error);
        }

        result.processingTime = Date.now() - startTime;
        
        // Log hasil untuk monitoring
        this.logValidationResult(result);
        
        return result;
    }

    validateSyntax(email) {
        const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
        
        if (!email || typeof email !== 'string') {
            return { valid: false, reason: 'Email kosong atau invalid type' };
        }

        if (email.length > 254) {
            return { valid: false, reason: 'Email terlalu panjang (>254 karakter)' };
        }

        if (!emailRegex.test(email)) {
            return { valid: false, reason: 'Format email tidak valid' };
        }

        const [localPart, domain] = email.split('@');
        
        if (localPart.length > 64) {
            return { valid: false, reason: 'Local part terlalu panjang (>64 karakter)' };
        }

        if (domain.length > 253) {
            return { valid: false, reason: 'Domain terlalu panjang (>253 karakter)' };
        }

        // Check for consecutive dots
        if (email.includes('..')) {
            return { valid: false, reason: 'Consecutive dots tidak diizinkan' };
        }

        return { valid: true, reason: 'Syntax valid' };
    }

    checkRoleAccount(localPart) {
        const isRole = this.roleAccounts.has(localPart.toLowerCase());
        return {
            isRole,
            type: isRole ? 'role' : 'personal',
            confidence: isRole ? -30 : 0
        };
    }

    checkDisposableEmail(domain) {
        const isDisposable = this.disposableProviders.has(domain.toLowerCase());
        return {
            isDisposable,
            confidence: isDisposable ? -100 : 10
        };
    }

    async validateDomain(domain) {
        try {
            // Check domain exists
            const addresses = await dns.resolve4(domain).catch(() => null);
            if (!addresses) {
                return { valid: false, reason: 'Domain tidak ditemukan' };
            }

            // Check MX records
            const mxRecords = await dns.resolveMx(domain).catch(() => []);
            if (mxRecords.length === 0) {
                return { valid: false, reason: 'Tidak ada MX record' };
            }

            return { 
                valid: true, 
                reason: 'Domain valid',
                mxRecords: mxRecords.map(mx => mx.exchange),
                confidence: 15
            };

        } catch (error) {
            return { valid: false, reason: `DNS lookup error: ${error.message}` };
        }
    }

    calculateConfidence(checks) {
        let confidence = 50; // Base confidence

        // Syntax check
        if (checks.syntax?.valid) confidence += 10;

        // Domain check
        if (checks.domain?.valid) confidence += checks.domain.confidence || 15;

        // SMTP check
        if (checks.smtp?.deliverable) {
            confidence += 25;
        } else {
            confidence -= 20;
        }

        // Role account penalty
        if (checks.roleAccount?.isRole) {
            confidence += checks.roleAccount.confidence || -30;
        }

        // Disposable email penalty
        if (checks.disposable?.isDisposable) {
            confidence = 0; // Auto-reject
        } else {
            confidence += checks.disposable?.confidence || 10;
        }

        // Indonesian optimization bonus
        if (checks.indonesian) {
            confidence += checks.indonesian.confidenceBoost || 0;
        }

        // Reputation check
        if (checks.reputation?.blacklisted) {
            confidence = 0; // Auto-reject
        } else {
            confidence += checks.reputation?.confidenceBoost || 0;
        }

        // Ensure confidence stays within bounds
        return Math.max(0, Math.min(100, confidence));
    }

    logValidationResult(result) {
        // Log untuk monitoring dan analytics
        const logEntry = {
            timestamp: result.timestamp,
            email: result.email,
            valid: result.valid,
            confidence: result.confidence,
            processingTime: result.processingTime,
            reasons: result.reasons,
            checks: Object.keys(result.checks).reduce((acc, key) => {
                acc[key] = result.checks[key]?.valid !== undefined ? result.checks[key].valid : result.checks[key];
                return acc;
            }, {})
        };

        // Bisa dikirim ke monitoring system atau database
        console.log('Email validation:', logEntry);
    }

    // Batch validation untuk prospect database
    async validateBatch(emails, options = {}) {
        const results = [];
        const batchSize = options.batchSize || 50;
        const delay = options.delay || 100; // ms delay between requests

        for (let i = 0; i < emails.length; i += batchSize) {
            const batch = emails.slice(i, i + batchSize);
            const batchPromises = batch.map(async (email, index) => {
                // Add small delay to avoid overwhelming SMTP servers
                if (index > 0) {
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
                return this.validateEmail(email);
            });

            const batchResults = await Promise.allSettled(batchPromises);
            results.push(...batchResults.map(result => 
                result.status === 'fulfilled' ? result.value : {
                    email: '',
                    valid: false,
                    confidence: 0,
                    reasons: ['Batch validation failed'],
                    error: result.reason
                }
            ));

            // Progress reporting
            console.log(`Validated ${Math.min(i + batchSize, emails.length)}/${emails.length} emails`);
        }

        return results;
    }
}

module.exports = EmailValidator;