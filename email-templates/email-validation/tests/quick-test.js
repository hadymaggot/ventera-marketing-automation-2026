#!/usr/bin/env node

const EmailValidator = require('../src/EmailValidator');

async function quickTest() {
    console.log('⚡ Quick Email Validation Test\n');

    // Create validator with faster timeouts
    const validator = new EmailValidator({
        confidenceThreshold: 70
    });

    // Override SMTP timeout for faster testing
    validator.smtpChecker.timeout = 1000; // 1 second timeout

    const testCases = [
        // Valid cases
        { email: 'test@gmail.com', expected: 'valid', description: 'Gmail address' },
        { email: 'admin@bca.co.id', expected: 'valid', description: 'Indonesian bank' },
        { email: 'user@ui.ac.id', expected: 'valid', description: 'Indonesian university' },
        
        // Invalid cases
        { email: 'invalid.email', expected: 'invalid', description: 'No @ symbol' },
        { email: 'test@10minutemail.com', expected: 'invalid', description: 'Disposable email' },
        { email: 'user@nonexistentdomain12345.com', expected: 'invalid', description: 'Non-existent domain' },
        
        // Role accounts
        { email: 'admin@example.com', expected: 'review', description: 'Role account' },
        { email: 'info@company.com', expected: 'review', description: 'Info email' }
    ];

    let passed = 0;
    let total = testCases.length;

    for (let i = 0; i < testCases.length; i++) {
        const testCase = testCases[i];
        console.log(`Test ${i + 1}/${total}: ${testCase.description}`);
        console.log(`Email: ${testCase.email}`);

        try {
            const result = await validator.validateEmail(testCase.email);
            
            let actualResult = 'invalid';
            if (result.valid && result.confidence >= 70) {
                actualResult = 'valid';
            } else if (result.valid && result.confidence >= 50) {
                actualResult = 'review';
            }

            if (actualResult === testCase.expected || 
                (testCase.expected === 'review' && (actualResult === 'valid' || actualResult === 'review'))) {
                console.log(`✅ PASS - ${actualResult} (confidence: ${result.confidence}%)`);
                passed++;
            } else {
                console.log(`❌ FAIL - Expected: ${testCase.expected}, Got: ${actualResult} (confidence: ${result.confidence}%)`);
            }

            if (result.reasons.length > 0) {
                console.log(`   Reasons: ${result.reasons.slice(0, 2).join(', ')}`);
            }
            console.log(`   Time: ${result.processingTime}ms\n`);

        } catch (error) {
            console.log(`❌ ERROR - ${error.message}\n`);
        }
    }

    console.log('📊 QUICK TEST SUMMARY');
    console.log('====================');
    console.log(`Total Tests: ${total}`);
    console.log(`Passed: ${passed} (${((passed / total) * 100).toFixed(1)}%)`);
    console.log(`Failed: ${total - passed} (${(((total - passed) / total) * 100).toFixed(1)}%)`);

    if (passed / total >= 0.8) {
        console.log('✅ System working well!');
    } else {
        console.log('⚠️ System needs tuning');
    }

    // Test batch validation
    console.log('\n⚡ Testing batch validation...');
    const batchEmails = [
        'user1@gmail.com',
        'user2@yahoo.com',
        'admin@test.com',
        'invalid.email',
        'test@10minutemail.com'
    ];

    const startTime = Date.now();
    const batchResults = await validator.validateBatch(batchEmails, { batchSize: 3, delay: 50 });
    const endTime = Date.now();

    const validCount = batchResults.filter(r => r.valid && r.confidence >= 70).length;
    console.log(`\n📊 Batch Results:`);
    console.log(`Total processed: ${batchResults.length}`);
    console.log(`Valid (≥70% confidence): ${validCount}`);
    console.log(`Processing time: ${endTime - startTime}ms`);
    console.log(`Average per email: ${((endTime - startTime) / batchResults.length).toFixed(0)}ms`);

    if ((endTime - startTime) / batchResults.length < 3000) {
        console.log('✅ Batch performance good');
    } else {
        console.log('⚠️ Batch performance slow');
    }

    console.log('\n🎉 Quick test completed!');
}

quickTest().catch(error => {
    console.error('❌ Test failed:', error);
    process.exit(1);
});