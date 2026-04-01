#!/usr/bin/env node

const EmailValidator = require('./src/EmailValidator');
const MCPIntegration = require('./src/MCPIntegration');

async function quickTest() {
    console.log('🚀 Quick Email Validation Test\n');
    
    try {
        // Test basic validation
        console.log('1. Testing Basic Validation...');
        const validator = new EmailValidator();
        
        const testEmails = [
            'user@gmail.com',
            'admin@company.com', // Role account
            'test@10minutemail.com', // Disposable
            'student@ui.ac.id' // Indonesian university
        ];
        
        for (const email of testEmails) {
            const result = await validator.validateEmail(email);
            const status = result.valid ? '✅' : '❌';
            console.log(`  ${status} ${email}: confidence ${result.confidence}, status: ${result.status}`);
        }
        
        console.log('\n2. Testing MCP Integration...');
        const mcp = new MCPIntegration();
        
        const campaignEmails = [
            'user1@gmail.com',
            'user2@telkom.net',
            'admin@company.com'
        ];
        
        const campaignValidation = await mcp.validateCampaignList(campaignEmails);
        console.log(`  📊 Campaign results: ${campaignValidation.sendableCount}/${campaignValidation.totalEmails} emails ready`);
        console.log(`  📋 Recommendation: ${campaignValidation.recommendation?.action} (${campaignValidation.recommendation?.confidence}% confidence)`);
        
        console.log('\n✅ Quick test completed! System is functional.');
        console.log('\n📋 Next Steps:');
        console.log('  1. Start MCP server: node mcp-server.js');
        console.log('  2. Test API: curl http://localhost:3001/health');
        console.log('  3. Integrate with SalesLink using provided endpoints');
        console.log('  4. Configure webhooks for bounce/complaint tracking');
        
        return true;
        
    } catch (error) {
        console.error('\n❌ Quick test failed:', error.message);
        return false;
    }
}

// Run test if this file is executed directly
if (require.main === module) {
    quickTest().then(success => {
        process.exit(success ? 0 : 1);
    });
}

module.exports = quickTest;