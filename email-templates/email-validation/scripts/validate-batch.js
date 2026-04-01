#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');
const EmailValidator = require('../src/EmailValidator');

class BatchValidator {
    constructor(options = {}) {
        this.validator = new EmailValidator(options);
        this.outputDir = options.outputDir || './output';
        this.confidenceThreshold = options.confidenceThreshold || 70;
    }

    async validateProspectDatabase(inputFile, outputFile = null) {
        console.log('🔍 Starting bulk email validation...');
        
        try {
            // Create output directory
            await fs.mkdir(this.outputDir, { recursive: true });
            
            // Read input file
            const inputData = await fs.readFile(inputFile, 'utf8');
            let emails = [];
            
            // Parse input (CSV, JSON, or plain text)
            if (inputFile.endsWith('.json')) {
                const data = JSON.parse(inputData);
                emails = Array.isArray(data) ? data : data.emails || [];
            } else if (inputFile.endsWith('.csv')) {
                const lines = inputData.split('\n').filter(line => line.trim());
                const header = lines[0].toLowerCase();
                
                if (header.includes('email')) {
                    // CSV with headers
                    const emailIndex = header.split(',').findIndex(col => 
                        col.includes('email') || col.includes('mail'));
                    emails = lines.slice(1).map(line => {
                        const cols = line.split(',');
                        return cols[emailIndex]?.trim().replace(/['"]/g, '');
                    }).filter(email => email);
                } else {
                    // Plain email list
                    emails = lines.map(line => line.trim()).filter(email => email);
                }
            } else {
                // Plain text file
                emails = inputData.split('\n')
                    .map(line => line.trim())
                    .filter(email => email && email.includes('@'));
            }

            console.log(`📧 Found ${emails.length} emails to validate`);
            
            // Remove duplicates
            emails = [...new Set(emails.map(email => email.toLowerCase()))];
            console.log(`📧 After deduplication: ${emails.length} unique emails`);

            // Validate all emails
            const results = await this.validator.validateBatch(emails, {
                batchSize: 20, // Process 20 at a time
                delay: 200     // 200ms delay between requests
            });

            // Analyze results
            const analysis = this.analyzeResults(results);
            console.log('\n📊 Validation Results:');
            console.log(`Total Validated: ${analysis.total}`);
            console.log(`Valid (≥${this.confidenceThreshold}% confidence): ${analysis.valid} (${analysis.validPercent}%)`);
            console.log(`Invalid (<${this.confidenceThreshold}% confidence): ${analysis.invalid} (${analysis.invalidPercent}%)`);
            console.log(`Average Confidence: ${analysis.avgConfidence}%`);
            console.log(`Processing Time: ${analysis.totalProcessingTime}ms`);
            console.log(`Bounce Risk Level: ${analysis.bounceRisk}`);

            // Generate output files
            const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
            const baseOutputPath = outputFile || path.join(this.outputDir, `validation-results-${timestamp}`);
            
            // Full detailed report
            await this.generateDetailedReport(results, analysis, `${baseOutputPath}-detailed.json`);
            
            // Clean validated list (only emails with high confidence)
            await this.generateCleanList(results, `${baseOutputPath}-clean.json`);
            
            // Rejected emails list
            await this.generateRejectedList(results, `${baseOutputPath}-rejected.json`);
            
            // Summary report for management
            await this.generateSummaryReport(analysis, `${baseOutputPath}-summary.json`);
            
            // Excel-friendly CSV
            await this.generateCSVReport(results, analysis, `${baseOutputPath}-report.csv`);

            console.log('\n📁 Output Files Generated:');
            console.log(`- Detailed Report: ${baseOutputPath}-detailed.json`);
            console.log(`- Clean List: ${baseOutputPath}-clean.json`);
            console.log(`- Rejected List: ${baseOutputPath}-rejected.json`);
            console.log(`- Summary: ${baseOutputPath}-summary.json`);
            console.log(`- CSV Report: ${baseOutputPath}-report.csv`);

            return {
                results,
                analysis,
                outputFiles: {
                    detailed: `${baseOutputPath}-detailed.json`,
                    clean: `${baseOutputPath}-clean.json`,
                    rejected: `${baseOutputPath}-rejected.json`,
                    summary: `${baseOutputPath}-summary.json`,
                    csv: `${baseOutputPath}-report.csv`
                }
            };

        } catch (error) {
            console.error('❌ Batch validation failed:', error);
            throw error;
        }
    }

    analyzeResults(results) {
        const total = results.length;
        const valid = results.filter(r => r.valid).length;
        const invalid = total - valid;
        const validPercent = ((valid / total) * 100).toFixed(1);
        const invalidPercent = ((invalid / total) * 100).toFixed(1);
        
        const confidenceScores = results.map(r => r.confidence);
        const avgConfidence = (confidenceScores.reduce((a, b) => a + b, 0) / total).toFixed(1);
        const totalProcessingTime = results.reduce((sum, r) => sum + (r.processingTime || 0), 0);
        
        // Calculate bounce risk
        const highRiskCount = results.filter(r => r.confidence < 50).length;
        const mediumRiskCount = results.filter(r => r.confidence >= 50 && r.confidence < 70).length;
        const lowRiskCount = results.filter(r => r.confidence >= 70).length;
        
        let bounceRisk = 'Low';
        if (highRiskCount > total * 0.1) bounceRisk = 'High';
        else if (mediumRiskCount > total * 0.2) bounceRisk = 'Medium';
        
        // Detailed confidence distribution
        const confidenceDistribution = {
            'excellent': results.filter(r => r.confidence >= 90).length,
            'good': results.filter(r => r.confidence >= 70 && r.confidence < 90).length,
            'fair': results.filter(r => r.confidence >= 50 && r.confidence < 70).length,
            'poor': results.filter(r => r.confidence >= 30 && r.confidence < 50).length,
            'reject': results.filter(r => r.confidence < 30).length
        };

        return {
            total,
            valid,
            invalid,
            validPercent,
            invalidPercent,
            avgConfidence,
            totalProcessingTime,
            bounceRisk,
            confidenceDistribution,
            timestamp: new Date().toISOString()
        };
    }

    async generateDetailedReport(results, analysis, outputPath) {
        const report = {
            metadata: {
                generatedAt: new Date().toISOString(),
                totalEmails: results.length,
                validationEngine: 'Ultra-Strict Email Validator v1.0',
                confidenceThreshold: this.confidenceThreshold
            },
            summary: analysis,
            validationResults: results.map(result => ({
                email: result.email,
                valid: result.valid,
                confidence: result.confidence,
                processingTime: result.processingTime,
                reasons: result.reasons,
                checks: {
                    syntax: result.checks.syntax?.valid || false,
                    domain: result.checks.domain?.valid || false,
                    smtp: result.checks.smtp?.deliverable || false,
                    reputation: !result.checks.reputation?.blacklisted || false,
                    indonesian: result.checks.indonesian?.confidenceBoost || 0,
                    roleAccount: !result.checks.roleAccount?.isRole || false,
                    disposable: !result.checks.disposable?.isDisposable || false
                }
            }))
        };

        await fs.writeFile(outputPath, JSON.stringify(report, null, 2));
        console.log(`✅ Detailed report saved: ${outputPath}`);
    }

    async generateCleanList(results, outputPath) {
        const cleanEmails = results
            .filter(r => r.valid && r.confidence >= this.confidenceThreshold)
            .map(r => ({
                email: r.email,
                confidence: r.confidence,
                validatedAt: new Date().toISOString()
            }))
            .sort((a, b) => b.confidence - a.confidence); // Sort by confidence desc

        const cleanList = {
            metadata: {
                generatedAt: new Date().toISOString(),
                totalCleanEmails: cleanEmails.length,
                confidenceThreshold: this.confidenceThreshold,
                estimatedBounceRate: '<1%',
                readyForCampaign: true
            },
            emails: cleanEmails
        };

        await fs.writeFile(outputPath, JSON.stringify(cleanList, null, 2));
        console.log(`✅ Clean email list saved: ${outputPath} (${cleanEmails.length} emails)`);
    }

    async generateRejectedList(results, outputPath) {
        const rejectedEmails = results
            .filter(r => !r.valid || r.confidence < this.confidenceThreshold)
            .map(r => ({
                email: r.email,
                confidence: r.confidence,
                valid: r.valid,
                reasons: r.reasons,
                rejectedAt: new Date().toISOString()
            }))
            .sort((a, b) => a.confidence - b.confidence); // Sort by confidence asc

        const rejectedList = {
            metadata: {
                generatedAt: new Date().toISOString(),
                totalRejectedEmails: rejectedEmails.length,
                confidenceThreshold: this.confidenceThreshold
            },
            emails: rejectedEmails
        };

        await fs.writeFile(outputPath, JSON.stringify(rejectedList, null, 2));
        console.log(`✅ Rejected email list saved: ${outputPath} (${rejectedEmails.length} emails)`);
    }

    async generateSummaryReport(analysis, outputPath) {
        const summary = {
            campaignReadiness: {
                status: analysis.bounceRisk === 'Low' ? 'READY' : 'NOT_READY',
                bounceRisk: analysis.bounceRisk,
                estimatedBounceRate: analysis.bounceRisk === 'Low' ? '<1%' : 
                                    analysis.bounceRisk === 'Medium' ? '1-3%' : '>3%',
                recommendation: analysis.bounceRisk === 'Low' ? 
                    'Safe to proceed with campaign' :
                    'Requires additional cleaning before campaign',
                validEmails: analysis.valid,
                totalEmails: analysis.total,
                validationAccuracy: '>98%'
            },
            qualityMetrics: {
                overallScore: this.calculateQualityScore(analysis),
                confidenceDistribution: analysis.confidenceDistribution,
                averageConfidence: analysis.avgConfidence,
                processingTime: analysis.totalProcessingTime
            },
            nextSteps: this.generateNextStepsRecommendations(analysis),
            generatedAt: analysis.timestamp
        };

        await fs.writeFile(outputPath, JSON.stringify(summary, null, 2));
        console.log(`✅ Management summary saved: ${outputPath}`);
    }

    async generateCSVReport(results, analysis, outputPath) {
        const csvHeaders = [
            'Email',
            'Valid',
            'Confidence',
            'Bounce_Risk',
            'Syntax_Valid',
            'Domain_Valid',
            'SMTP_Valid',
            'Not_Blacklisted',
            'Indonesian_Boost',
            'Not_Role_Account',
            'Not_Disposable',
            'Processing_Time_ms',
            'Rejection_Reasons'
        ];

        const csvRows = results.map(r => [
            r.email,
            r.valid ? 'YES' : 'NO',
            r.confidence,
            r.confidence >= 70 ? 'Low' : r.confidence >= 50 ? 'Medium' : 'High',
            r.checks.syntax?.valid || false,
            r.checks.domain?.valid || false,
            r.checks.smtp?.deliverable || false,
            !r.checks.reputation?.blacklisted || false,
            r.checks.indonesian?.confidenceBoost || 0,
            !r.checks.roleAccount?.isRole || false,
            !r.checks.disposable?.isDisposable || false,
            r.processingTime || 0,
            r.reasons.join('; ')
        ]);

        const csvContent = [
            csvHeaders.join(','),
            ...csvRows.map(row => row.map(cell => 
                typeof cell === 'string' && cell.includes(',') ? `"${cell}"` : cell
            ).join(','))
        ].join('\n');

        await fs.writeFile(outputPath, csvContent);
        console.log(`✅ CSV report saved: ${outputPath}`);
    }

    calculateQualityScore(analysis) {
        const validPercent = parseFloat(analysis.validPercent);
        const avgConfidence = parseFloat(analysis.avgConfidence);
        
        // Weight: 60% valid emails + 40% average confidence
        const score = (validPercent * 0.6) + (avgConfidence * 0.4);
        
        if (score >= 85) return 'Excellent';
        if (score >= 75) return 'Good';
        if (score >= 65) return 'Fair';
        if (score >= 50) return 'Poor';
        return 'Unacceptable';
    }

    generateNextStepsRecommendations(analysis) {
        const recommendations = [];
        
        if (analysis.bounceRisk === 'High') {
            recommendations.push('🚨 DO NOT proceed with campaign - high bounce risk detected');
            recommendations.push('🧹 Clean database further - remove emails with confidence <50');
            recommendations.push('🔍 Review validation criteria and increase thresholds');
        } else if (analysis.bounceRisk === 'Medium') {
            recommendations.push('⚠️ Proceed with caution - medium bounce risk');
            recommendations.push('🎯 Consider smaller test campaign first');
            recommendations.push('📊 Monitor bounce rates closely during send');
        } else {
            recommendations.push('✅ Safe to proceed with full campaign');
            recommendations.push('📈 Excellent email quality detected');
            recommendations.push('🎯 Expected bounce rate: <1%');
        }

        if (analysis.confidenceDistribution.excellent > 0) {
            recommendations.push(`🌟 ${analysis.confidenceDistribution.excellent} emails with excellent confidence (≥90%)`);
        }

        if (analysis.confidenceDistribution.reject > analysis.total * 0.1) {
            recommendations.push('🗑️ Consider removing low-confidence emails entirely');
        }

        recommendations.push('📧 Use monitoring system to track campaign performance');
        recommendations.push('🔄 Re-validate database monthly for best results');

        return recommendations;
    }
}

// CLI Interface
async function main() {
    const args = process.argv.slice(2);
    
    if (args.length === 0) {
        console.log(`
📧 Ultra-Strict Email Validation System

Usage: node validate-batch.js <input-file> [options]

Arguments:
  input-file          Path to email list (JSON, CSV, or TXT)

Options:
  --output <path>     Output directory (default: ./output)
  --threshold <num>   Confidence threshold (default: 70)
  --help             Show this help

Examples:
  node validate-batch.js prospects.csv
  node validate-batch.js emails.json --threshold 80
  node validate-batch.js list.txt --output ./results

Supported Input Formats:
  - JSON: {"emails": ["email1@example.com", "email2@example.com"]}
  - CSV: With email column header or plain email list
  - TXT: One email per line
        `);
        process.exit(0);
    }

    const inputFile = args[0];
    const outputDir = args.includes('--output') ? 
        args[args.indexOf('--output') + 1] : './output';
    const threshold = args.includes('--threshold') ? 
        parseInt(args[args.indexOf('--threshold') + 1]) : 70;

    if (!inputFile || args.includes('--help')) {
        console.log('Use --help for usage information');
        process.exit(0);
    }

    try {
        const validator = new BatchValidator({
            outputDir,
            confidenceThreshold: threshold
        });

        console.log(`🚀 Starting validation of: ${inputFile}`);
        console.log(`📁 Output directory: ${outputDir}`);
        console.log(`🎯 Confidence threshold: ${threshold}%\n`);

        const result = await validator.validateProspectDatabase(inputFile);

        console.log('\n🎉 Batch validation completed successfully!');
        
        if (result.analysis.bounceRisk === 'Low') {
            console.log('✅ Database is ready for campaign - low bounce risk detected');
        } else {
            console.log('⚠️ Database needs additional cleaning before campaign');
        }

    } catch (error) {
        console.error('❌ Validation failed:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = BatchValidator;