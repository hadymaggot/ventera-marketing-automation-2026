#!/usr/bin/env node

const EmailValidator = require('../src/EmailValidator');
const path = require('path');

class ValidationTester {
    constructor() {
        this.validator = new EmailValidator();
        this.testResults = [];
    }

    async runAllTests() {
        console.log('🧪 Running comprehensive email validation tests...\n');

        // Test cases with expected results
        const testCases = [
            // Valid emails - high confidence expected
            { email: 'john.doe@gmail.com', expectedValid: true, minConfidence: 70, description: 'Standard Gmail' },
            { email: 'admin@telkom.co.id', expectedValid: true, minConfidence: 85, description: 'Indonesian corporate' },
            { email: 'user@ui.ac.id', expectedValid: true, minConfidence: 80, description: 'Indonesian university' },
            { email: 'staff@kemenkeu.go.id', expectedValid: true, minConfidence: 85, description: 'Indonesian government' },
            { email: 'budi.santoso@bca.co.id', expectedValid: true, minConfidence: 90, description: 'Major Indonesian bank' },
            { email: 'sari.dewi@yahoo.co.id', expectedValid: true, minConfidence: 75, description: 'Indonesian Yahoo' },
            
            // Edge cases - should pass with moderate confidence
            { email: 'user123@example.com', expectedValid: true, minConfidence: 50, description: 'Generic domain' },
            { email: 'test-email@test.co.id', expectedValid: true, minConfidence: 60, description: 'Test Indonesian domain' },
            
            // Invalid emails - should fail
            { email: 'invalid.email', expectedValid: false, maxConfidence: 20, description: 'No @ symbol' },
            { email: 'user@', expectedValid: false, maxConfidence: 20, description: 'Missing domain' },
            { email: '@example.com', expectedValid: false, maxConfidence: 20, description: 'Missing local part' },
            { email: 'user@invalid-domain-that-does-not-exist.com', expectedValid: false, maxConfidence: 30, description: 'Non-existent domain' },
            
            // Disposable emails - should be rejected
            { email: 'test@10minutemail.com', expectedValid: false, maxConfidence: 10, description: 'Disposable email' },
            { email: 'user@mailinator.com', expectedValid: false, maxConfidence: 10, description: 'Disposable email' },
            { email: 'temp@guerrillamail.com', expectedValid: false, maxConfidence: 10, description: 'Disposable email' },
            
            // Role accounts - should have lower confidence
            { email: 'admin@example.com', expectedValid: true, maxConfidence: 60, description: 'Role account' },
            { email: 'info@test.com', expectedValid: true, maxConfidence: 60, description: 'Role account' },
            { email: 'noreply@company.com', expectedValid: true, maxConfidence: 60, description: 'Role account' },
            
            // Indonesian name patterns - should boost confidence
            { email: 'ahmad.budi@gmail.com', expectedValid: true, minConfidence: 75, description: 'Indonesian names' },
            { email: 'siti.rahayu@yahoo.com', expectedValid: true, minConfidence: 75, description: 'Indonesian names' },
            { email: 'made.wiyana@gmail.com', expectedValid: true, minConfidence: 75, description: 'Balinese names' },
            
            // Suspicious patterns - should have lower confidence
            { email: 'user123456789@gmail.com', expectedValid: true, maxConfidence: 60, description: 'Too many numbers' },
            { email: 'abc@gmail.com', expectedValid: true, maxConfidence: 50, description: 'Very short username' },
            { email: 'verylongusernamethatisunusual@gmail.com', expectedValid: true, maxConfidence: 50, description: 'Very long username' }
        ];

        let passCount = 0;
        let failCount = 0;

        for (let i = 0; i < testCases.length; i++) {
            const testCase = testCases[i];
            console.log(`Test ${i + 1}/${testCases.length}: ${testCase.description}`);
            console.log(`Email: ${testCase.email}`);
            
            try {
                const result = await this.validator.validateEmail(testCase.email);
                const passed = this.evaluateTestResult(result, testCase);
                
                this.testResults.push({
                    ...testCase,
                    result,
                    passed,
                    timestamp: new Date()
                });

                if (passed) {
                    console.log(`✅ PASS - Valid: ${result.valid}, Confidence: ${result.confidence}%`);
                    passCount++;
                } else {
                    console.log(`❌ FAIL - Valid: ${result.valid}, Confidence: ${result.confidence}%`);
                    console.log(`   Expected: valid=${testCase.expectedValid}, confidence=${testCase.minConfidence || 'N/A'}-${testCase.maxConfidence || 'N/A'}`);
                    failCount++;
                }
                
                if (result.reasons.length > 0) {
                    console.log(`   Reasons: ${result.reasons.join(', ')}`);
                }
                
                console.log(`   Processing time: ${result.processingTime}ms\n`);
                
            } catch (error) {
                console.log(`❌ ERROR - ${error.message}\n`);
                failCount++;
                this.testResults.push({
                    ...testCase,
                    result: { error: error.message },
                    passed: false,
                    timestamp: new Date()
                });
            }
            
            // Small delay to avoid overwhelming SMTP servers
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        // Test summary
        console.log('📊 TEST SUMMARY');
        console.log('===============');
        console.log(`Total Tests: ${testCases.length}`);
        console.log(`Passed: ${passCount} (${((passCount / testCases.length) * 100).toFixed(1)}%)`);
        console.log(`Failed: ${failCount} (${((failCount / testCases.length) * 100).toFixed(1)}%)`);
        
        if (passCount / testCases.length >= 0.9) {
            console.log('🎉 EXCELLENT - Validation system performing well!');
        } else if (passCount / testCases.length >= 0.8) {
            console.log('👍 GOOD - Most tests passing, minor issues detected');
        } else {
            console.log('⚠️ NEEDS IMPROVEMENT - Several test failures detected');
        }

        // Performance summary
        const processingTimes = this.testResults
            .filter(r => r.result.processingTime)
            .map(r => r.result.processingTime);
            
        if (processingTimes.length > 0) {
            const avgProcessingTime = processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length;
            const maxProcessingTime = Math.max(...processingTimes);
            
            console.log(`\n⏱️ PERFORMANCE METRICS:`);
            console.log(`Average processing time: ${avgProcessingTime.toFixed(1)}ms`);
            console.log(`Maximum processing time: ${maxProcessingTime}ms`);
            console.log(`Target: <3000ms per email`);
            
            if (avgProcessingTime < 3000) {
                console.log('✅ Performance target met');
            } else {
                console.log('⚠️ Performance optimization needed');
            }
        }

        return {
            totalTests: testCases.length,
            passed: passCount,
            failed: failCount,
            successRate: (passCount / testCases.length) * 100,
            avgProcessingTime: processingTimes.length > 0 ? 
                processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length : 0,
            results: this.testResults
        };
    }

    evaluateTestResult(result, testCase) {
        // Check if validation result matches expected validity
        if (result.valid !== testCase.expectedValid) {
            return false;
        }

        // Check confidence bounds
        if (testCase.minConfidence && result.confidence < testCase.minConfidence) {
            return false;
        }

        if (testCase.maxConfidence && result.confidence > testCase.maxConfidence) {
            return false;
        }

        return true;
    }

    async testBatchPerformance() {
        console.log('\n🚀 Testing batch validation performance...');
        
        const testEmails = [
            'user1@gmail.com',
            'user2@yahoo.com',
            'user3@outlook.com',
            'admin@test.com',
            'invalid.email',
            'user4@telkom.co.id',
            'student@ui.ac.id',
            'officer@kemenkeu.go.id',
            'test@10minutemail.com',
            'user5@bca.co.id'
        ];

        const startTime = Date.now();
        const results = await this.validator.validateBatch(testEmails, { batchSize: 5, delay: 100 });
        const endTime = Date.now();

        const totalTime = endTime - startTime;
        const avgTimePerEmail = totalTime / testEmails.length;

        console.log(`\n📊 BATCH PERFORMANCE RESULTS:`);
        console.log(`Total emails: ${testEmails.length}`);
        console.log(`Total time: ${totalTime}ms`);
        console.log(`Average time per email: ${avgTimePerEmail.toFixed(1)}ms`);
        console.log(`Target: <3000ms per email`);

        const validCount = results.filter(r => r.valid).length;
        const invalidCount = results.length - validCount;

        console.log(`Valid emails: ${validCount}`);
        console.log(`Invalid emails: ${invalidCount}`);

        if (avgTimePerEmail < 3000) {
            console.log('✅ Batch performance target met');
        } else {
            console.log('⚠️ Batch performance optimization needed');
        }

        return {
            totalEmails: testEmails.length,
            totalTime,
            avgTimePerEmail,
            validCount,
            invalidCount,
            results
        };
    }

    async testIndonesianOptimization() {
        console.log('\n🇮🇩 Testing Indonesian email optimization...');

        const indonesianTestCases = [
            { email: 'ahmad.budi@gmail.com', expectedBoost: true },
            { email: 'siti.rahayu@yahoo.co.id', expectedBoost: true },
            { email: 'made.wayan@ui.ac.id', expectedBoost: true },
            { email: 'staff@telkom.co.id', expectedBoost: true },
            { email: 'admin@bca.co.id', expectedBoost: true },
            { email: 'user@kemenkeu.go.id', expectedBoost: true },
            { email: 'john.smith@gmail.com', expectedBoost: false },
            { email: 'user@example.com', expectedBoost: false }
        ];

        let optimizationWorkingCount = 0;

        for (const testCase of indonesianTestCases) {
            const result = await this.validator.validateEmail(testCase.email);
            const hasIndonesianBoost = result.checks.indonesian && result.checks.indonesian.confidenceBoost > 0;

            console.log(`Email: ${testCase.email}`);
            console.log(`Indonesian boost: ${hasIndonesianBoost ? result.checks.indonesian.confidenceBoost : 0}`);

            if (testCase.expectedBoost === hasIndonesianBoost) {
                console.log('✅ Optimization working correctly');
                optimizationWorkingCount++;
            } else {
                console.log('❌ Optimization not working as expected');
            }
            console.log('');
        }

        const optimizationAccuracy = (optimizationWorkingCount / indonesianTestCases.length) * 100;
        console.log(`🎯 Indonesian Optimization Accuracy: ${optimizationAccuracy.toFixed(1)}%`);

        if (optimizationAccuracy >= 90) {
            console.log('✅ Indonesian optimization working excellently');
        } else if (optimizationAccuracy >= 80) {
            console.log('👍 Indonesian optimization working well');
        } else {
            console.log('⚠️ Indonesian optimization needs improvement');
        }

        return {
            accuracy: optimizationAccuracy,
            workingCount: optimizationWorkingCount,
            totalTests: indonesianTestCases.length
        };
    }

    async saveTestReport() {
        const fs = require('fs').promises;
        const reportPath = path.join(__dirname, `../test-report-${Date.now()}.json`);
        
        const report = {
            generatedAt: new Date().toISOString(),
            testSuite: 'Ultra-Strict Email Validation Tests',
            results: this.testResults,
            summary: {
                totalTests: this.testResults.length,
                passed: this.testResults.filter(r => r.passed).length,
                failed: this.testResults.filter(r => !r.passed).length
            }
        };

        await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
        console.log(`\n📄 Test report saved: ${reportPath}`);
        return reportPath;
    }
}

// CLI interface
async function main() {
    const tester = new ValidationTester();
    
    try {
        // Run comprehensive tests
        const testResults = await tester.runAllTests();
        
        // Test batch performance
        const batchResults = await tester.testBatchPerformance();
        
        // Test Indonesian optimization
        const indonesianResults = await tester.testIndonesianOptimization();
        
        // Save test report
        await tester.saveTestReport();
        
        console.log('\n🎉 All tests completed!');
        console.log('\nSUMMARY:');
        console.log(`Validation Accuracy: ${testResults.successRate.toFixed(1)}%`);
        console.log(`Batch Performance: ${batchResults.avgTimePerEmail.toFixed(1)}ms per email`);
        console.log(`Indonesian Optimization: ${indonesianResults.accuracy.toFixed(1)}%`);
        
        // Overall system readiness
        const overallScore = (
            testResults.successRate * 0.5 + 
            (batchResults.avgTimePerEmail < 3000 ? 100 : 50) * 0.3 + 
            indonesianResults.accuracy * 0.2
        );
        
        console.log(`\n🎯 OVERALL SYSTEM READINESS: ${overallScore.toFixed(1)}%`);
        
        if (overallScore >= 90) {
            console.log('🚀 SYSTEM READY FOR PRODUCTION - Excellent performance!');
        } else if (overallScore >= 80) {
            console.log('✅ SYSTEM READY FOR PRODUCTION - Good performance');
        } else if (overallScore >= 70) {
            console.log('⚠️ SYSTEM NEEDS TUNING - Acceptable for testing');
        } else {
            console.log('❌ SYSTEM NOT READY - Significant issues detected');
        }
        
    } catch (error) {
        console.error('❌ Test suite failed:', error);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = ValidationTester;