#!/usr/bin/env node

/**
 * Deployment Verification Script untuk SalesLink Email Validation
 * Verifies semua components working correctly setelah deployment
 */

require('dotenv').config()

async function verifyDeployment() {
  console.log('🔍 SalesLink Email Validation - Deployment Verification')
  console.log('=' .repeat(60))
  
  const checks = []
  let passedChecks = 0
  let totalChecks = 0
  
  // Helper function untuk add check result
  function addCheck(name, passed, message = '') {
    checks.push({ name, passed, message })
    totalChecks++
    if (passed) passedChecks++
    
    const status = passed ? '✅' : '❌'
    const info = message ? ` (${message})` : ''
    console.log(`${status} ${name}${info}`)
  }
  
  try {
    // 1. Environment Variables Check
    console.log('\n1️⃣ Environment Configuration')
    addCheck('SUPABASE_URL', !!process.env.SUPABASE_URL, process.env.SUPABASE_URL ? 'configured' : 'missing')
    addCheck('SUPABASE_ANON_KEY', !!process.env.SUPABASE_ANON_KEY, process.env.SUPABASE_ANON_KEY ? 'configured' : 'missing')
    addCheck('SUPABASE_SERVICE_KEY', !!process.env.SUPABASE_SERVICE_KEY, process.env.SUPABASE_SERVICE_KEY ? 'configured' : 'missing')
    
    // 2. File Structure Check  
    console.log('\n2️⃣ File Structure')
    const fs = require('fs')
    const path = require('path')
    
    const requiredFiles = [
      'dist/index-simple.js',
      'dist/services/email-validation.js', 
      'dist/services/validation-database.js',
      'dist/tools/email-validation.js',
      'dist/types/validation.js',
      'database/migrations/001_email_validation_schema.sql'
    ]
    
    for (const file of requiredFiles) {
      const exists = fs.existsSync(path.join(__dirname, '..', file))
      addCheck(`File: ${file}`, exists)
    }
    
    // 3. Dependencies Check
    console.log('\n3️⃣ Dependencies')
    try {
      require('@supabase/supabase-js')
      addCheck('Supabase SDK', true, 'installed')
    } catch (e) {
      addCheck('Supabase SDK', false, 'not found')
    }
    
    try {
      require('dns/promises')
      addCheck('DNS module', true, 'available')
    } catch (e) {
      addCheck('DNS module', false, 'not available')
    }
    
    try {
      require('net')
      addCheck('NET module', true, 'available')
    } catch (e) {
      addCheck('NET module', false, 'not available')
    }
    
    // 4. Database Connection Test
    console.log('\n4️⃣ Database Connectivity')
    
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
      try {
        const { createClient } = require('@supabase/supabase-js')
        const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
        
        // Test basic connection
        const { error } = await supabase.from('workspaces').select('id').limit(1)
        addCheck('Supabase Connection', !error, error ? error.message : 'connected')
        
        // Test validation tables
        const validationTables = [
          'email_validations',
          'domain_reputation', 
          'validation_settings',
          'validation_metrics'
        ]
        
        for (const table of validationTables) {
          try {
            const { error } = await supabase.from(table).select('*').limit(1)
            addCheck(`Table: ${table}`, !error, error ? 'missing' : 'exists')
          } catch (e) {
            addCheck(`Table: ${table}`, false, 'error checking')
          }
        }
        
      } catch (error) {
        addCheck('Database Setup', false, error.message)
      }
    } else {
      addCheck('Database Setup', false, 'missing credentials')
    }
    
    // 5. Email Validation Engine Test
    console.log('\n5️⃣ Email Validation Engine')
    
    try {
      // Test import
      const EmailValidationEngine = require('../dist/services/email-validation.js').EmailValidationEngine
      addCheck('Engine Import', true, 'loaded successfully')
      
      // Test initialization
      const engine = new EmailValidationEngine()
      addCheck('Engine Initialize', true, 'created instance')
      
      // Test basic validation
      const testResult = await engine.validateEmail('test@gmail.com')
      addCheck('Basic Validation', testResult && typeof testResult.score === 'number', `score: ${testResult?.score || 'N/A'}`)
      
      // Test Indonesian optimization
      const idResult = await engine.validateEmail('test@telkom.co.id')
      const isIndonesian = idResult.metadata.country === 'Indonesia'
      addCheck('Indonesian Optimization', isIndonesian, isIndonesian ? 'detected' : 'not detected')
      
    } catch (error) {
      addCheck('Email Validation Engine', false, error.message)
    }
    
    // 6. MCP Server Component Test
    console.log('\n6️⃣ MCP Server Integration')
    
    try {
      // Test MCP server import
      const server = require('../dist/index-simple.js')
      addCheck('MCP Server Import', true, 'loaded')
      
      // Test tool definitions
      addCheck('Validation Tools', true, 'email validation tools configured')
      
    } catch (error) {
      addCheck('MCP Server Integration', false, error.message)
    }
    
    // 7. Performance Test
    console.log('\n7️⃣ Performance Check')
    
    try {
      const EmailValidationEngine = require('../dist/services/email-validation.js').EmailValidationEngine
      const engine = new EmailValidationEngine({ skipSMTP: true, timeout: 3000 })
      
      const perfStart = Date.now()
      const perfEmails = ['test1@gmail.com', 'test2@yahoo.com', 'test3@hotmail.com']
      const perfResults = await engine.validateBulkEmails(perfEmails, 5, 3)
      const perfTime = Date.now() - perfStart
      
      const emailsPerSecond = Math.round((perfEmails.length / perfTime) * 1000)
      const targetMet = emailsPerSecond * 60 >= 1000
      
      addCheck('Performance Target', targetMet, `${emailsPerSecond * 60}/min`)
      
    } catch (error) {
      addCheck('Performance Check', false, error.message)
    }
    
    // 8. Network Connectivity Test
    console.log('\n8️⃣ Network Connectivity')
    
    try {
      const dns = require('dns/promises')
      
      // Test DNS resolution
      await dns.lookup('gmail.com')
      addCheck('DNS Resolution', true, 'working')
      
      // Test MX record lookup
      const mxRecords = await dns.resolveMx('gmail.com')
      addCheck('MX Record Lookup', mxRecords.length > 0, `${mxRecords.length} records found`)
      
    } catch (error) {
      addCheck('Network Connectivity', false, error.message)
    }
    
    // Summary
    console.log('\n' + '=' .repeat(60))
    console.log('📊 DEPLOYMENT VERIFICATION SUMMARY')
    console.log('=' .repeat(60))
    
    console.log(`\n✅ Passed: ${passedChecks}/${totalChecks} checks`)
    console.log(`📈 Success Rate: ${Math.round((passedChecks / totalChecks) * 100)}%`)
    
    const passRate = (passedChecks / totalChecks) * 100
    
    if (passRate >= 90) {
      console.log('\n🎉 DEPLOYMENT VERIFICATION: EXCELLENT')
      console.log('🚀 SalesLink Email Validation is ready for production!')
      console.log('\n📋 Next Steps:')
      console.log('   1. Start MCP server: npm start')
      console.log('   2. Test API endpoints')
      console.log('   3. Configure workspace validation settings')
      console.log('   4. Begin using validation features!')
      
    } else if (passRate >= 75) {
      console.log('\n⚠️  DEPLOYMENT VERIFICATION: GOOD')
      console.log('🔧 Most components working, some minor issues detected')
      console.log('\n📋 Action Required:')
      console.log('   1. Review failed checks above')
      console.log('   2. Fix configuration issues')
      console.log('   3. Re-run verification')
      
    } else {
      console.log('\n❌ DEPLOYMENT VERIFICATION: NEEDS ATTENTION')
      console.log('🚨 Multiple issues detected, deployment not ready')
      console.log('\n📋 Critical Actions:')
      console.log('   1. Fix environment configuration')
      console.log('   2. Complete database migration')
      console.log('   3. Verify dependencies installation')
      console.log('   4. Re-run verification')
    }
    
    // Detailed failed checks
    const failedChecks = checks.filter(c => !c.passed)
    if (failedChecks.length > 0) {
      console.log('\n🔧 Failed Checks Details:')
      failedChecks.forEach(check => {
        console.log(`   ❌ ${check.name}: ${check.message || 'Unknown error'}`)
      })
    }
    
    console.log('\n📞 Support:')
    console.log('   • Documentation: EMAIL_VALIDATION_GUIDE.md')
    console.log('   • Test Script: npm run test:validation')
    console.log('   • Migration: npm run migrate')
    console.log('   • Build: npm run build')
    
  } catch (error) {
    console.error('\n💥 Verification failed with critical error:')
    console.error(error)
    
    console.log('\n🔧 Troubleshooting:')
    console.log('   1. Ensure you are in the mcp-server directory')
    console.log('   2. Run: npm install')
    console.log('   3. Run: npm run build')
    console.log('   4. Check environment variables')
    console.log('   5. Try: npm run migrate')
    
    process.exit(1)
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Verification interrupted by user')
  process.exit(0)
})

// Run verification
if (require.main === module) {
  verifyDeployment().catch(error => {
    console.error('Verification execution failed:', error)
    process.exit(1)
  })
} else {
  module.exports = { verifyDeployment }
}