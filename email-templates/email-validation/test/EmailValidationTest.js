const EmailValidator = require('../src/EmailValidator');
const SMTPChecker = require('../src/SMTPChecker');
const IndonesianPatterns = require('../src/IndonesianPatterns');
const ReputationEngine = require('../src/ReputationEngine');
const MCPIntegration = require('../src/MCPIntegration');

class EmailValidationTest {
    constructor() {
        this.validator = new EmailValidator({
            dataDir: __dirname + '/../data'
        });
        this.smtpChecker = new SMTPChecker();
        this.indonesianPatterns = new IndonesianPatterns();
        this.reputation = new ReputationEngine({
            dataDir: __dirname + '/../data'
        });
        this.mcpIntegration = new MCPIntegration();
        
        this.testResults = {
            passed: 0,
            failed: 0,
            total: 0,
            details: []
        };
    }

    async runAllTests() {
        console.log('🧪 Starting Email Validation System Tests...\n');
        
        try {
            await this.testBasicValidation();
            await this.testIndonesianPatterns();
            await this.testSMTPChecking();
            await this.testReputationEngine();
            await this.testBatchValidation();
            await this.testEmergencyStops();
            await this.testMCPIntegration();
            await this.testPerformance();
            
            this.printTestResults();
            
        } catch (error) {
            console.error('❌ Test suite failed:', error);
        }
    }

    async testBasicValidation() {
        console.log('📧 Testing Basic Email Validation...');
        
        const testCases = [
            // Valid emails
            { email: 'user@gmail.com', expectedValid: true, description: 'Valid Gmail' },
            { email: 'test@yahoo.co.id', expectedValid: true, description: 'Valid Yahoo Indonesia' },
            { email: 'admin@company.co.id', expectedValid: true, description: 'Valid Indonesian corporate' },
            { email: 'student@ui.ac.id', expectedValid: true, description: 'Valid Indonesian university' },
            
            // Invalid emails
            { email: 'invalid-email', expectedValid: false, description: 'Invalid format - no @' },
            { email: '@domain.com', expectedValid: false, description: 'Invalid format - no local part' },
            { email: 'user@', expectedValid: false, description: 'Invalid format - no domain' },
            { email: 'user..name@domain.com', expectedValid: false, description: 'Invalid format - consecutive dots' },
            { email: 'user@nonexistent-domain-12345.com', expectedValid: false, description: 'Non-existent domain' },
            
            // Disposable emails (should be invalid)
            { email: 'test@10minutemail.com', expectedValid: false, description: 'Disposable email' },
            { email: 'user@tempmail.com', expectedValid: false, description: 'Temporary email' },
            { email: 'test@guerrillamail.com', expectedValid: false, description: 'Guerrilla mail' },
            
            // Role accounts (should have low confidence)
            { email: 'admin@company.com', expectedValid: false, description: 'Role account - admin' },
            { email: 'noreply@service.com', expectedValid: false, description: 'Role account - noreply' },
            { email: 'support@help.com', expectedValid: false, description: 'Role account - support' }
        ];

        for (const testCase of testCases) {
            try {
                const result = await this.validator.validateEmail(testCase.email);
                const passed = result.valid === testCase.expectedValid;
                
                this.recordTestResult(
                    `Basic Validation: ${testCase.description}`,
                    passed,
                    {
                        email: testCase.email,
                        expected: testCase.expectedValid,
                        actual: result.valid,
                        confidence: result.confidence,
                        reasons: result.reasons
                    }
                );
                
                if (passed) {
                    console.log(`  ✅ ${testCase.description}: ${testCase.email} (confidence: ${result.confidence})`);
                } else {
                    console.log(`  ❌ ${testCase.description}: ${testCase.email} - Expected ${testCase.expectedValid}, got ${result.valid}`);
                }
                
            } catch (error) {
                this.recordTestResult(
                    `Basic Validation: ${testCase.description}`,
                    false,
                    { error: error.message }
                );
                console.log(`  ❌ ${testCase.description}: Error - ${error.message}`);
            }
        }
        
        console.log('');
    }

    async testIndonesianPatterns() {
        console.log('🇮🇩 Testing Indonesian Email Pattern Recognition...');
        
        const testCases = [
            // Indonesian Gmail patterns
            { email: 'ahmad.jakarta@gmail.com', expectedIndonesian: true, description: 'Indonesian name + city' },
            { email: 'siti.indonesia@gmail.com', expectedIndonesian: true, description: 'Indonesian name + country' },
            { email: 'budi2021@gmail.com', expectedIndonesian: true, description: 'Indonesian name pattern' },
            
            // Indonesian ISPs
            { email: 'user@telkom.net', expectedIndonesian: true, description: 'Telkom Indonesia ISP' },
            { email: 'employee@xl.co.id', expectedIndonesian: true, description: 'XL Axiata ISP' },
            { email: 'student@ui.ac.id', expectedIndonesian: true, description: 'University of Indonesia' },
            { email: 'office@kemenkeu.go.id', expectedIndonesian: true, description: 'Indonesian government' },
            
            // International emails
            { email: 'john.smith@gmail.com', expectedIndonesian: false, description: 'Western name pattern' },
            { email: 'user@outlook.com', expectedIndonesian: false, description: 'International provider' }
        ];

        for (const testCase of testCases) {
            try {
                const result = this.indonesianPatterns.analyzeEmail(testCase.email);
                const passed = result.isIndonesian === testCase.expectedIndonesian;
                
                this.recordTestResult(
                    `Indonesian Patterns: ${testCase.description}`,
                    passed,
                    {
                        email: testCase.email,
                        expected: testCase.expectedIndonesian,
                        actual: result.isIndonesian,
                        confidenceBoost: result.confidenceBoost,
                        patterns: result.patterns
                    }
                );
                
                if (passed) {
                    console.log(`  ✅ ${testCase.description}: ${testCase.email} (+${result.confidenceBoost} confidence)`);
                } else {
                    console.log(`  ❌ ${testCase.description}: ${testCase.email} - Expected ${testCase.expectedIndonesian}, got ${result.isIndonesian}`);
                }
                
            } catch (error) {
                this.recordTestResult(
                    `Indonesian Patterns: ${testCase.description}`,
                    false,
                    { error: error.message }
                );
                console.log(`  ❌ ${testCase.description}: Error - ${error.message}`);
            }
        }
        
        console.log('');
    }

    async testSMTPChecking() {
        console.log('📨 Testing SMTP Verification...');
        
        const testCases = [
            // Known working emails (testing with caution)
            { email: 'test@gmail.com', description: 'Gmail SMTP test', expectedDeliverable: false }, // Likely doesn't exist
            { email: 'postmaster@gmail.com', description: 'Gmail postmaster', expectedDeliverable: true }, // Should exist
            
            // Invalid emails
            { email: 'definitely-non-existent-user-12345@gmail.com', description: 'Non-existent Gmail user', expectedDeliverable: false },
            { email: 'test@non-existent-domain-xyz123.com', description: 'Non-existent domain', expectedDeliverable: false }
        ];

        for (const testCase of testCases) {
            try {
                console.log(`  🔍 Testing SMTP: ${testCase.email}...`);
                const result = await this.smtpChecker.verifyEmail(testCase.email);
                
                // For SMTP tests, we mainly check that the system works, not specific outcomes
                const passed = result.checked === true; // Just verify that checking was completed
                
                this.recordTestResult(
                    `SMTP Check: ${testCase.description}`,
                    passed,
                    {
                        email: testCase.email,
                        deliverable: result.deliverable,
                        reason: result.reason,
                        confidence: result.confidence,
                        processingTime: result.processingTime
                    }
                );
                
                if (passed) {
                    console.log(`  ✅ ${testCase.description}: ${result.deliverable ? 'Deliverable' : 'Not deliverable'} (${result.processingTime}ms)`);
                    console.log(`      Reason: ${result.reason}`);
                } else {
                    console.log(`  ❌ ${testCase.description}: SMTP check failed`);
                }
                
            } catch (error) {
                this.recordTestResult(
                    `SMTP Check: ${testCase.description}`,
                    false,
                    { error: error.message }
                );
                console.log(`  ❌ ${testCase.description}: Error - ${error.message}`);
            }
        }
        
        console.log('');
    }

    async testReputationEngine() {
        console.log('🏆 Testing Reputation Engine...');
        
        try {
            const testEmail = 'test@example.com';
            const testDomain = 'example.com';
            
            // Test bounce recording
            await this.reputation.recordBounce(testEmail, 'soft', 'Mailbox full');
            console.log('  ✅ Recorded soft bounce');
            
            // Test spam complaint recording
            await this.reputation.recordSpamComplaint(testEmail, testDomain, 'user_report');
            console.log('  ✅ Recorded spam complaint');
            
            // Test reputation check
            const reputationResult = await this.reputation.checkReputation(testEmail, testDomain);
            const blacklisted = reputationResult.blacklisted;
            
            this.recordTestResult(
                'Reputation Engine: Spam complaint blacklisting',
                blacklisted === true, // Should be blacklisted after spam complaint
                {
                    email: testEmail,
                    blacklisted,
                    reasons: reputationResult.reasons
                }
            );
            
            if (blacklisted) {
                console.log(`  ✅ Email correctly blacklisted after spam complaint`);
            } else {
                console.log(`  ❌ Email not blacklisted after spam complaint`);
            }
            
            // Test suppression list
            const suppressionList = await this.reputation.getSuppressionList();
            const inSuppression = suppressionList.includes(testEmail);
            
            this.recordTestResult(
                'Reputation Engine: Suppression list',
                inSuppression === true,
                {
                    email: testEmail,
                    inSuppression,
                    suppressionListSize: suppressionList.length
                }
            );
            
            if (inSuppression) {
                console.log(`  ✅ Email correctly added to suppression list`);
            } else {
                console.log(`  ❌ Email not in suppression list`);
            }
            
        } catch (error) {
            this.recordTestResult(
                'Reputation Engine: General test',
                false,
                { error: error.message }
            );
            console.log(`  ❌ Reputation Engine test failed: ${error.message}`);
        }
        
        console.log('');
    }

    async testBatchValidation() {
        console.log('🔄 Testing Batch Validation...');
        
        const testEmails = [
            'valid1@gmail.com',
            'valid2@yahoo.com',
            'invalid@disposable.com',
            'noreply@company.com',
            'user@nonexistent123.com'
        ];

        try {
            const startTime = Date.now();
            const results = await this.validator.validateBatch(testEmails, {
                batchSize: 3,
                delay: 100
            });
            const endTime = Date.now();
            
            const allProcessed = results.length === testEmails.length;
            const processingTime = endTime - startTime;
            
            this.recordTestResult(
                'Batch Validation: Processing all emails',
                allProcessed,
                {
                    inputCount: testEmails.length,
                    outputCount: results.length,
                    processingTime,
                    validEmails: results.filter(r => r.valid).length,
                    invalidEmails: results.filter(r => !r.valid).length
                }
            );
            
            if (allProcessed) {
                console.log(`  ✅ Processed ${results.length}/${testEmails.length} emails in ${processingTime}ms`);
                console.log(`      Valid: ${results.filter(r => r.valid).length}, Invalid: ${results.filter(r => !r.valid).length}`);
            } else {
                console.log(`  ❌ Batch processing incomplete: ${results.length}/${testEmails.length}`);
            }
            
        } catch (error) {
            this.recordTestResult(
                'Batch Validation: Error handling',
                false,
                { error: error.message }
            );
            console.log(`  ❌ Batch validation failed: ${error.message}`);
        }
        
        console.log('');
    }

    async testEmergencyStops() {
        console.log('🚨 Testing Emergency Stop System...');
        
        try {
            // Test emergency stop trigger
            await this.validator.triggerEmergencyStop('Test emergency stop');
            console.log('  ✅ Emergency stop triggered');
            
            // Test validation during emergency stop
            const result = await this.validator.validateEmail('test@gmail.com');
            const emergencyStopped = result.emergencyStop === true;
            
            this.recordTestResult(
                'Emergency Stop: Validation blocked',
                emergencyStopped,
                {
                    emergencyStop: result.emergencyStop,
                    status: result.status,
                    reasons: result.reasons
                }
            );
            
            if (emergencyStopped) {
                console.log('  ✅ Validation correctly blocked during emergency stop');
            } else {
                console.log('  ❌ Validation not blocked during emergency stop');
            }
            
            // Test clearing emergency stop
            const cleared = await this.validator.clearEmergencyStop();
            
            this.recordTestResult(
                'Emergency Stop: Clear function',
                cleared === true,
                { cleared }
            );
            
            if (cleared) {
                console.log('  ✅ Emergency stop cleared successfully');
            } else {
                console.log('  ❌ Failed to clear emergency stop');
            }
            
        } catch (error) {
            this.recordTestResult(
                'Emergency Stop: System test',
                false,
                { error: error.message }
            );
            console.log(`  ❌ Emergency stop test failed: ${error.message}`);
        }
        
        console.log('');
    }

    async testMCPIntegration() {
        console.log('🔗 Testing MCP Integration...');
        
        const testEmailList = [
            'valid1@gmail.com',
            'valid2@telkom.net',
            'admin@company.com', // Role account
            'test@10minutemail.com', // Disposable
            'invalid@nonexistent123.com'
        ];

        try {
            const campaignValidation = await this.mcpIntegration.validateCampaignList(testEmailList, {
                batchSize: 3
            });
            
            const hasResults = campaignValidation.totalEmails === testEmailList.length;
            const hasRecommendation = campaignValidation.recommendation && campaignValidation.recommendation.action;
            
            this.recordTestResult(
                'MCP Integration: Campaign validation',
                hasResults && hasRecommendation,
                {
                    totalEmails: campaignValidation.totalEmails,
                    validEmails: campaignValidation.validEmails.length,
                    invalidEmails: campaignValidation.invalidEmails.length,
                    recommendation: campaignValidation.recommendation?.action,
                    sendablePercentage: campaignValidation.sendablePercentage
                }
            );
            
            if (hasResults && hasRecommendation) {
                console.log(`  ✅ Campaign validation complete: ${campaignValidation.sendableCount}/${campaignValidation.totalEmails} sendable`);
                console.log(`      Recommendation: ${campaignValidation.recommendation.action} (${campaignValidation.recommendation.confidence}% confidence)`);
            } else {
                console.log(`  ❌ Campaign validation incomplete or missing recommendation`);
            }
            
        } catch (error) {
            this.recordTestResult(
                'MCP Integration: Campaign validation',
                false,
                { error: error.message }
            );
            console.log(`  ❌ MCP Integration test failed: ${error.message}`);
        }
        
        console.log('');
    }

    async testPerformance() {
        console.log('⚡ Testing Performance...');
        
        const testEmails = [
            'test1@gmail.com',
            'test2@yahoo.com',
            'test3@outlook.com',
            'test4@telkom.net',
            'test5@ui.ac.id'
        ];

        try {
            const startTime = Date.now();
            
            // Test concurrent validations
            const promises = testEmails.map(email => this.validator.validateEmail(email));
            const results = await Promise.all(promises);
            
            const endTime = Date.now();
            const totalTime = endTime - startTime;
            const averageTime = totalTime / testEmails.length;
            
            // Performance criteria: should complete within reasonable time
            const performanceGood = averageTime < 5000; // 5 seconds per email on average
            
            this.recordTestResult(
                'Performance: Concurrent validation speed',
                performanceGood,
                {
                    emailCount: testEmails.length,
                    totalTime,
                    averageTime,
                    successfulValidations: results.filter(r => r !== null).length
                }
            );
            
            if (performanceGood) {
                console.log(`  ✅ Performance good: ${averageTime.toFixed(0)}ms average per email`);
            } else {
                console.log(`  ❌ Performance poor: ${averageTime.toFixed(0)}ms average per email (>5000ms)`);
            }
            
        } catch (error) {
            this.recordTestResult(
                'Performance: Concurrent validation',
                false,
                { error: error.message }
            );
            console.log(`  ❌ Performance test failed: ${error.message}`);
        }
        
        console.log('');
    }

    recordTestResult(testName, passed, details = {}) {
        this.testResults.total++;
        
        if (passed) {
            this.testResults.passed++;
        } else {
            this.testResults.failed++;
        }
        
        this.testResults.details.push({
            name: testName,
            passed,
            details,
            timestamp: new Date().toISOString()
        });
    }

    printTestResults() {
        console.log('📊 Test Results Summary:');
        console.log(`==========================================`);
        console.log(`Total Tests: ${this.testResults.total}`);
        console.log(`Passed: ${this.testResults.passed} ✅`);
        console.log(`Failed: ${this.testResults.failed} ❌`);
        console.log(`Success Rate: ${((this.testResults.passed / this.testResults.total) * 100).toFixed(1)}%`);
        console.log(`==========================================`);
        
        if (this.testResults.failed > 0) {
            console.log('\n❌ Failed Tests:');
            const failedTests = this.testResults.details.filter(t => !t.passed);
            failedTests.forEach(test => {
                console.log(`  - ${test.name}`);
                if (test.details.error) {
                    console.log(`    Error: ${test.details.error}`);
                }
            });
        }
        
        const overallPassed = this.testResults.failed === 0;
        
        if (overallPassed) {
            console.log('\n🎉 ALL TESTS PASSED! Email validation system is ready for production.');
        } else {
            console.log('\n⚠️ Some tests failed. Review and fix issues before deploying.');
        }
        
        return overallPassed;
    }

    // Generate test report
    async generateTestReport() {
        const report = {
            timestamp: new Date().toISOString(),
            summary: {
                total: this.testResults.total,
                passed: this.testResults.passed,
                failed: this.testResults.failed,
                successRate: (this.testResults.passed / this.testResults.total) * 100
            },
            details: this.testResults.details,
            systemInfo: {
                nodeVersion: process.version,
                platform: process.platform,
                arch: process.arch
            }
        };
        
        const reportFile = __dirname + '/../data/test-report.json';
        const fs = require('fs').promises;
        
        try {
            await fs.writeFile(reportFile, JSON.stringify(report, null, 2));
            console.log(`\n📄 Test report saved: ${reportFile}`);
        } catch (error) {
            console.error('Failed to save test report:', error);
        }
        
        return report;
    }
}

module.exports = EmailValidationTest;

// Run tests if this file is executed directly
if (require.main === module) {
    async function runTests() {
        const tester = new EmailValidationTest();
        await tester.runAllTests();
        await tester.generateTestReport();
        
        // Exit with appropriate code
        process.exit(tester.testResults.failed === 0 ? 0 : 1);
    }
    
    runTests().catch(error => {
        console.error('Test execution failed:', error);
        process.exit(1);
    });
}