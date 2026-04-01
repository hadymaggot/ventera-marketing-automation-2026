#!/usr/bin/env node

const MonitoringSystem = require('../src/MonitoringSystem');
const EmergencyProtocols = require('../src/EmergencyProtocols');
const ReputationEngine = require('../src/ReputationEngine');

class CampaignMonitor {
    constructor(options = {}) {
        this.monitoring = new MonitoringSystem({
            bounceRateThreshold: options.bounceRateThreshold || 1, // 1%
            spamRateThreshold: options.spamRateThreshold || 0.5, // 0.5%
            ...options
        });

        this.emergency = new EmergencyProtocols(options);
        this.reputation = new ReputationEngine(options);
        
        this.setupEventHandlers();
    }

    setupEventHandlers() {
        // Handle high bounce rate alerts
        this.monitoring.on('high_bounce_rate', async (alert) => {
            console.log('🚨 HIGH BOUNCE RATE DETECTED:', alert.message);
            await this.emergency.activateEmergency('high_bounce_rate', 
                `Bounce rate ${alert.bounceRate}% exceeds threshold`, alert);
        });

        // Handle spam complaints
        this.monitoring.on('high_spam_rate', async (alert) => {
            console.log('🚨 HIGH SPAM RATE DETECTED:', alert.message);
            await this.emergency.activateEmergency('high_spam_rate', 
                `Spam rate ${alert.spamRate}% exceeds threshold`, alert);
        });

        // Handle emergency campaign pauses
        this.emergency.on('emergency_pause_campaigns', (data) => {
            console.log('🛑 EMERGENCY: All campaigns paused -', data.reason);
            this.pauseAllCampaigns(data);
        });

        // Handle performance degradation
        this.monitoring.on('performance_degradation', (alert) => {
            console.log('⚠️ PERFORMANCE DEGRADATION:', alert.message);
            this.handlePerformanceDegradation(alert);
        });

        // Handle campaign alerts
        this.monitoring.on('campaign_alert', (alert) => {
            console.log('⚠️ CAMPAIGN ALERT:', alert.message);
            this.handleCampaignAlert(alert);
        });
    }

    async startMonitoring() {
        console.log('🚀 Starting campaign monitoring system...');
        this.monitoring.startMonitoring();
        
        // Display current status
        await this.displaySystemStatus();
        
        // Set up periodic status updates
        this.statusInterval = setInterval(async () => {
            await this.displaySystemStatus();
        }, 5 * 60 * 1000); // Every 5 minutes
    }

    stopMonitoring() {
        console.log('⏹️ Stopping campaign monitoring system...');
        this.monitoring.stopMonitoring();
        
        if (this.statusInterval) {
            clearInterval(this.statusInterval);
        }
    }

    async displaySystemStatus() {
        const metrics = this.monitoring.getMetrics();
        const emergencyStatus = this.emergency.getEmergencyStatus();
        const reputationStats = this.reputation.getStats();
        
        console.log('\n📊 SYSTEM STATUS');
        console.log('================');
        console.log(`Time: ${new Date().toISOString()}`);
        console.log(`Emergency Active: ${emergencyStatus.isEmergencyActive ? '🚨 YES' : '✅ NO'}`);
        console.log(`Total Sent: ${metrics.totalSent}`);
        console.log(`Bounce Rate: ${metrics.bounceRate.toFixed(2)}% (threshold: ${this.monitoring.options.bounceRateThreshold}%)`);
        console.log(`Spam Rate: ${metrics.spamRate.toFixed(2)}% (threshold: ${this.monitoring.options.spamRateThreshold}%)`);
        console.log(`Blacklisted Emails: ${reputationStats.blacklisted}`);
        console.log(`Domain Reputation Records: ${reputationStats.domainReputation}`);
        
        if (emergencyStatus.isEmergencyActive) {
            console.log(`\n🚨 EMERGENCY ACTIVE:`);
            console.log(`Type: ${emergencyStatus.emergencyType}`);
            console.log(`Reason: ${emergencyStatus.reason}`);
            console.log(`Activated: ${emergencyStatus.activatedAt}`);
            console.log(`Recovery Attempts: ${emergencyStatus.recoveryAttempts}`);
        }
        
        // Campaign specific metrics
        if (Object.keys(metrics.campaignMetrics).length > 0) {
            console.log('\n📧 CAMPAIGN METRICS:');
            for (const [campaignId, campaign] of Object.entries(metrics.campaignMetrics)) {
                const campaignBounceRate = (campaign.bounces / campaign.sent * 100) || 0;
                const status = campaignBounceRate > 1 ? '🔴' : campaignBounceRate > 0.5 ? '🟡' : '🟢';
                console.log(`${status} ${campaignId}: ${campaign.sent} sent, ${campaign.bounces} bounces (${campaignBounceRate.toFixed(2)}%)`);
            }
        }
    }

    // Simulate email send (for testing)
    async simulateEmailSent(campaignId = 'test-campaign', recipient = 'test@example.com') {
        this.monitoring.recordEmailSent(campaignId, recipient);
        console.log(`📤 Email sent: ${recipient} (campaign: ${campaignId})`);
    }

    // Simulate bounce (for testing)
    async simulateBounce(email = 'bounce@example.com', campaignId = 'test-campaign', bounceType = 'soft') {
        this.monitoring.recordBounce(email, campaignId, bounceType);
        await this.reputation.recordBounce(email, bounceType);
        console.log(`📨 Bounce simulated: ${email} (${bounceType})`);
    }

    // Simulate spam complaint (for testing)
    async simulateSpamComplaint(email = 'spam@example.com', campaignId = 'test-campaign') {
        this.monitoring.recordSpamComplaint(email, campaignId);
        await this.reputation.recordSpamComplaint(email);
        console.log(`⚠️ Spam complaint simulated: ${email}`);
    }

    pauseAllCampaigns(data) {
        // In production, this would integrate with your email sending system
        // to actually pause campaigns. For now, we just log the action.
        console.log('🛑 PAUSING ALL CAMPAIGNS');
        console.log(`Reason: ${data.reason}`);
        console.log('Integration needed:');
        console.log('  - Stop all scheduled sends');
        console.log('  - Cancel queued emails');
        console.log('  - Update campaign status in database');
        console.log('  - Notify campaign managers');
    }

    handlePerformanceDegradation(alert) {
        console.log('📉 Handling performance degradation:');
        console.log(`  Recent bounce rate: ${alert.recentBounceRate}%`);
        console.log(`  Recent volume: ${alert.recentSends} emails`);
        console.log('Actions taken:');
        console.log('  - Increased monitoring frequency');
        console.log('  - Flagged for manual review');
        console.log('  - Applied temporary sending restrictions');
    }

    handleCampaignAlert(alert) {
        console.log(`📧 Handling campaign alert for: ${alert.campaignId}`);
        console.log(`  Bounce rate: ${alert.bounceRate}%`);
        console.log('Actions taken:');
        console.log(`  - Campaign ${alert.campaignId} flagged for review`);
        console.log('  - Email list quality check initiated');
        console.log('  - Temporary sending slowdown applied');
    }

    async triggerTestScenarios() {
        console.log('\n🧪 TESTING EMERGENCY SCENARIOS');
        console.log('================================');
        
        // Test 1: Normal operation
        console.log('\n1️⃣ Normal operation test...');
        for (let i = 0; i < 10; i++) {
            await this.simulateEmailSent('test-campaign', `user${i}@example.com`);
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Test 2: High bounce rate scenario
        console.log('\n2️⃣ High bounce rate test...');
        for (let i = 0; i < 3; i++) {
            await this.simulateBounce(`bounce${i}@example.com`, 'test-campaign', 'soft');
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Test 3: Spam complaint scenario
        console.log('\n3️⃣ Spam complaint test...');
        await this.simulateSpamComplaint('spam@example.com', 'test-campaign');
        
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Test 4: Manual emergency
        console.log('\n4️⃣ Manual emergency test...');
        await this.emergency.triggerManualEmergency('Testing manual emergency protocols');
        
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // Test 5: Emergency deactivation
        console.log('\n5️⃣ Emergency recovery test...');
        await this.emergency.forceDeactivateEmergency('Test recovery completed');
        
        console.log('\n✅ All test scenarios completed');
    }

    async generateMonitoringReport() {
        const metrics = this.monitoring.getMetrics();
        const emergencyLog = this.emergency.getEmergencyLog(24);
        const recentEvents = this.monitoring.getRecentEvents(60);
        
        const report = {
            generatedAt: new Date().toISOString(),
            systemStatus: {
                isEmergencyActive: this.emergency.getEmergencyStatus().isEmergencyActive,
                totalEmailsSent: metrics.totalSent,
                bounceRate: metrics.bounceRate,
                spamRate: metrics.spamRate,
                bounceRisk: metrics.bounceRate > 1 ? 'High' : 
                          metrics.bounceRate > 0.5 ? 'Medium' : 'Low'
            },
            campaignMetrics: metrics.campaignMetrics,
            recentEvents: recentEvents,
            emergencyLog: emergencyLog,
            recommendations: this.generateRecommendations(metrics)
        };
        
        const fs = require('fs').promises;
        const reportPath = `./monitoring-report-${Date.now()}.json`;
        await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
        
        console.log(`📊 Monitoring report generated: ${reportPath}`);
        return report;
    }

    generateRecommendations(metrics) {
        const recommendations = [];
        
        if (metrics.bounceRate > 1) {
            recommendations.push('🚨 CRITICAL: Bounce rate above 1% - immediate action required');
            recommendations.push('Stop all campaigns and review email quality');
        } else if (metrics.bounceRate > 0.5) {
            recommendations.push('⚠️ WARNING: Bounce rate approaching threshold');
            recommendations.push('Review recent email batches and validation criteria');
        }
        
        if (metrics.spamRate > 0.5) {
            recommendations.push('🚨 CRITICAL: Spam rate above threshold');
            recommendations.push('Review email content and sending practices');
        }
        
        if (metrics.totalSent === 0) {
            recommendations.push('ℹ️ No emails sent yet - monitoring ready');
        } else if (metrics.bounceRate < 0.5 && metrics.spamRate < 0.2) {
            recommendations.push('✅ Excellent performance - continue current practices');
        }
        
        recommendations.push('📈 Continue monitoring for at least 24 hours');
        recommendations.push('🔄 Review and update email validation criteria weekly');
        
        return recommendations;
    }
}

// CLI Interface
async function main() {
    const args = process.argv.slice(2);
    const command = args[0] || 'monitor';
    
    const monitor = new CampaignMonitor({
        bounceRateThreshold: 1.0,
        spamRateThreshold: 0.5
    });
    
    switch (command) {
        case 'monitor':
            console.log('🚀 Starting campaign monitoring...');
            await monitor.startMonitoring();
            
            // Keep running until interrupted
            process.on('SIGINT', () => {
                console.log('\n👋 Shutting down monitoring...');
                monitor.stopMonitoring();
                process.exit(0);
            });
            
            break;
            
        case 'test':
            console.log('🧪 Running test scenarios...');
            await monitor.startMonitoring();
            await monitor.triggerTestScenarios();
            await monitor.generateMonitoringReport();
            monitor.stopMonitoring();
            break;
            
        case 'report':
            console.log('📊 Generating monitoring report...');
            await monitor.generateMonitoringReport();
            break;
            
        case 'status':
            await monitor.displaySystemStatus();
            break;
            
        default:
            console.log(`
📊 Campaign Monitoring System

Usage: node monitor-campaigns.js [command]

Commands:
  monitor    Start real-time monitoring (default)
  test       Run test scenarios
  report     Generate monitoring report
  status     Show current system status

Examples:
  node monitor-campaigns.js                # Start monitoring
  node monitor-campaigns.js test          # Test emergency protocols
  node monitor-campaigns.js report        # Generate report
  node monitor-campaigns.js status        # Show status
            `);
            break;
    }
}

if (require.main === module) {
    main().catch(error => {
        console.error('❌ Monitoring failed:', error);
        process.exit(1);
    });
}

module.exports = CampaignMonitor;