const EmailValidator = require('./EmailValidator');
const MonitoringSystem = require('./MonitoringSystem');
const fs = require('fs').promises;
const path = require('path');

class MCPIntegration {
    constructor(options = {}) {
        this.validator = new EmailValidator(options);
        this.monitoring = new MonitoringSystem(options);
        
        // Pre-campaign validation settings
        this.campaignSettings = {
            minimumConfidence: 75, // Higher threshold for campaigns
            batchSize: 50,
            maxValidationsPerHour: 1000,
            emergencyStopEnabled: true
        };

        // Campaign tracking
        this.activeCampaigns = new Map();
        this.campaignHistory = [];
        
        // Integration setup
        this.setupEventHandlers();
    }

    setupEventHandlers() {
        // Monitor bounce rate and stop campaigns if needed
        this.monitoring.on('alert', async (alert) => {
            if (alert.level === 'emergency') {
                await this.emergencyStopAllCampaigns(alert);
            }
        });

        // Monitor emergency stops
        this.monitoring.on('emergencyStop', async (data) => {
            await this.pauseAllCampaigns(data.message);
        });

        console.log('🔗 MCP Integration event handlers setup');
    }

    // Pre-campaign validation - BULLETPROOF
    async validateCampaignList(emailList, campaignConfig = {}) {
        const startTime = Date.now();
        const campaignId = this.generateCampaignId();
        
        console.log(`🚀 Starting pre-campaign validation for ${emailList.length} emails (Campaign: ${campaignId})`);
        
        const validation = {
            campaignId,
            startTime: new Date().toISOString(),
            totalEmails: emailList.length,
            validEmails: [],
            invalidEmails: [],
            reviewNeeded: [],
            blocked: [],
            stats: {
                confidence: {
                    high: 0, // >80
                    medium: 0, // 70-80
                    low: 0, // 50-70
                    veryLow: 0 // <50
                },
                reasons: new Map(),
                indonesianEmails: 0,
                averageConfidence: 0
            },
            emergencyStop: false,
            errors: []
        };

        try {
            // Check emergency stop status first
            const emergencyActive = await this.monitoring.isEmergencyActive();
            if (emergencyActive) {
                validation.emergencyStop = true;
                validation.errors.push('Emergency stop active - campaign validation aborted');
                return validation;
            }

            // Ultra-strict batch validation
            const validationOptions = {
                batchSize: campaignConfig.batchSize || this.campaignSettings.batchSize,
                delay: 300, // 300ms between validations
                maxConcurrency: 3, // Lower concurrency for campaigns
                timeout: 8000 // 8 second timeout per email
            };

            const results = await this.validator.validateBatch(emailList, validationOptions);
            
            // Process results with campaign-specific criteria
            for (const result of results) {
                // Track in monitoring
                await this.monitoring.trackValidation(result);
                
                // Categorize based on campaign thresholds
                if (result.emergencyStop || result.status === 'blocked') {
                    validation.blocked.push({
                        email: result.email,
                        reason: 'Emergency stop or blocked',
                        confidence: result.confidence,
                        details: result.reasons
                    });
                } else if (result.confidence >= this.campaignSettings.minimumConfidence && result.sendable) {
                    validation.validEmails.push({
                        email: result.email,
                        confidence: result.confidence,
                        status: result.status,
                        indonesian: result.checks?.indonesian?.isIndonesian || false
                    });
                    
                    // Track Indonesian emails
                    if (result.checks?.indonesian?.isIndonesian) {
                        validation.stats.indonesianEmails++;
                    }
                } else if (result.confidence >= 50) {
                    validation.reviewNeeded.push({
                        email: result.email,
                        confidence: result.confidence,
                        reasons: result.reasons,
                        reviewRequired: 'Manual verification recommended before sending'
                    });
                } else {
                    validation.invalidEmails.push({
                        email: result.email,
                        confidence: result.confidence,
                        reasons: result.reasons,
                        status: result.status
                    });
                }

                // Update confidence stats
                if (result.confidence >= 80) validation.stats.confidence.high++;
                else if (result.confidence >= 70) validation.stats.confidence.medium++;
                else if (result.confidence >= 50) validation.stats.confidence.low++;
                else validation.stats.confidence.veryLow++;

                // Track reasons
                for (const reason of result.reasons || []) {
                    const count = validation.stats.reasons.get(reason) || 0;
                    validation.stats.reasons.set(reason, count + 1);
                }
            }

            // Calculate final statistics
            validation.stats.averageConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length;
            validation.endTime = new Date().toISOString();
            validation.processingTime = Date.now() - startTime;
            validation.sendableCount = validation.validEmails.length;
            validation.sendablePercentage = (validation.sendableCount / validation.totalEmails) * 100;

            // Campaign recommendation
            validation.recommendation = this.generateCampaignRecommendation(validation);

            // Save validation report
            await this.saveCampaignValidation(validation);
            
            console.log(`✅ Pre-campaign validation complete: ${validation.sendableCount}/${validation.totalEmails} emails ready for sending (${validation.sendablePercentage.toFixed(1)}%)`);
            
            return validation;

        } catch (error) {
            validation.errors.push(`Campaign validation error: ${error.message}`);
            validation.endTime = new Date().toISOString();
            validation.processingTime = Date.now() - startTime;
            
            console.error('❌ Campaign validation failed:', error);
            return validation;
        }
    }

    generateCampaignRecommendation(validation) {
        const sendablePercentage = validation.sendablePercentage;
        const averageConfidence = validation.stats.averageConfidence;
        
        if (validation.emergencyStop || validation.blocked.length > 0) {
            return {
                action: 'ABORT',
                reason: 'Emergency stop active or emails blocked',
                confidence: 0,
                recommendation: 'Do not proceed with campaign until issues are resolved'
            };
        }
        
        if (sendablePercentage >= 80 && averageConfidence >= 75) {
            return {
                action: 'PROCEED',
                reason: 'High quality email list',
                confidence: 95,
                recommendation: 'Excellent list quality. Proceed with full campaign.'
            };
        }
        
        if (sendablePercentage >= 60 && averageConfidence >= 70) {
            return {
                action: 'PROCEED_CAUTIOUS',
                reason: 'Good quality with some risks',
                confidence: 80,
                recommendation: 'Good list quality. Proceed with careful monitoring.'
            };
        }
        
        if (sendablePercentage >= 40) {
            return {
                action: 'REVIEW_REQUIRED',
                reason: 'Many emails need manual review',
                confidence: 60,
                recommendation: 'Manual review recommended for emails in review queue before proceeding.'
            };
        }
        
        return {
            action: 'REJECT',
            reason: 'Poor email list quality',
            confidence: 30,
            recommendation: 'List quality too poor. Clean and re-validate before attempting campaign.'
        };
    }

    // Real-time campaign monitoring
    async startCampaignMonitoring(campaignId, campaignConfig) {
        const campaign = {
            id: campaignId,
            startTime: new Date().toISOString(),
            config: campaignConfig,
            stats: {
                sent: 0,
                bounces: 0,
                opens: 0,
                clicks: 0,
                complaints: 0,
                unsubscribes: 0
            },
            status: 'active',
            alerts: [],
            lastUpdated: new Date().toISOString()
        };

        this.activeCampaigns.set(campaignId, campaign);
        
        console.log(`📊 Started monitoring campaign: ${campaignId}`);
        return campaign;
    }

    async updateCampaignStats(campaignId, stats) {
        const campaign = this.activeCampaigns.get(campaignId);
        if (!campaign) {
            throw new Error(`Campaign ${campaignId} not found`);
        }

        // Update stats
        campaign.stats = { ...campaign.stats, ...stats };
        campaign.lastUpdated = new Date().toISOString();

        // Calculate bounce rate
        const bounceRate = campaign.stats.sent > 0 ? campaign.stats.bounces / campaign.stats.sent : 0;
        
        // Check for emergency conditions
        if (bounceRate > 0.05) { // 5% bounce rate
            const alert = {
                type: 'HIGH_BOUNCE_RATE',
                message: `Campaign ${campaignId} bounce rate ${(bounceRate * 100).toFixed(2)}% exceeds 5%`,
                timestamp: new Date().toISOString(),
                severity: 'critical'
            };
            
            campaign.alerts.push(alert);
            await this.pauseCampaign(campaignId, alert.message);
        }

        // Check spam complaints
        const complaintRate = campaign.stats.sent > 0 ? campaign.stats.complaints / campaign.stats.sent : 0;
        if (complaintRate > 0.001) { // 0.1% complaint rate
            const alert = {
                type: 'HIGH_COMPLAINT_RATE',
                message: `Campaign ${campaignId} complaint rate ${(complaintRate * 100).toFixed(3)}% exceeds 0.1%`,
                timestamp: new Date().toISOString(),
                severity: 'critical'
            };
            
            campaign.alerts.push(alert);
            await this.pauseCampaign(campaignId, alert.message);
        }

        this.activeCampaigns.set(campaignId, campaign);
        return campaign;
    }

    async pauseCampaign(campaignId, reason) {
        const campaign = this.activeCampaigns.get(campaignId);
        if (!campaign) return;

        campaign.status = 'paused';
        campaign.pauseReason = reason;
        campaign.pausedAt = new Date().toISOString();

        console.log(`⏸️ Campaign ${campaignId} paused: ${reason}`);
        
        // Trigger campaign pause webhook/notification
        await this.notifyCampaignPause(campaign);
        
        return campaign;
    }

    async pauseAllCampaigns(reason) {
        const pausedCampaigns = [];
        
        for (const [campaignId, campaign] of this.activeCampaigns.entries()) {
            if (campaign.status === 'active') {
                await this.pauseCampaign(campaignId, reason);
                pausedCampaigns.push(campaignId);
            }
        }
        
        console.log(`⏸️ Paused ${pausedCampaigns.length} active campaigns: ${reason}`);
        return pausedCampaigns;
    }

    async emergencyStopAllCampaigns(alert) {
        const stoppedCampaigns = [];
        
        for (const [campaignId, campaign] of this.activeCampaigns.entries()) {
            if (['active', 'paused'].includes(campaign.status)) {
                campaign.status = 'emergency_stopped';
                campaign.emergencyReason = alert.message;
                campaign.emergencyStoppedAt = new Date().toISOString();
                
                stoppedCampaigns.push(campaignId);
                
                // Move to campaign history
                this.campaignHistory.push(campaign);
                this.activeCampaigns.delete(campaignId);
            }
        }
        
        console.log(`🆘 Emergency stopped ${stoppedCampaigns.length} campaigns: ${alert.message}`);
        return stoppedCampaigns;
    }

    // Integration dengan sistem campaign (SalesLink, KasKecil, dll)
    async integrateWithSalesLink(emailList, campaignConfig) {
        console.log('🔗 Starting SalesLink integration...');
        
        // 1. Pre-campaign validation
        const validation = await this.validateCampaignList(emailList, campaignConfig);
        
        if (validation.recommendation.action === 'ABORT') {
            return {
                success: false,
                message: validation.recommendation.recommendation,
                validation
            };
        }
        
        // 2. Prepare sending list
        const sendingList = validation.validEmails.map(v => v.email);
        
        if (sendingList.length === 0) {
            return {
                success: false,
                message: 'No valid emails for sending',
                validation
            };
        }
        
        // 3. Start campaign monitoring
        const campaignId = validation.campaignId;
        await this.startCampaignMonitoring(campaignId, campaignConfig);
        
        // 4. Return campaign data for SalesLink
        return {
            success: true,
            campaignId,
            sendingList,
            validation,
            monitoring: {
                endpoint: `/api/campaigns/${campaignId}/monitor`,
                webhooks: [`/webhook/campaign/${campaignId}/stats`]
            },
            recommendations: {
                batchSize: Math.min(50, sendingList.length),
                delay: 2000, // 2 second delay between emails
                monitoring: 'Real-time bounce and complaint tracking enabled'
            }
        };
    }

    // Webhook handlers untuk monitoring
    async handleBouncesWebhook(campaignId, bounceData) {
        const campaign = this.activeCampaigns.get(campaignId);
        if (!campaign) return;

        // Process bounce data
        for (const bounce of bounceData.bounces || []) {
            // Record bounce in reputation system
            await this.validator.reputation.recordBounce(
                bounce.email,
                bounce.type === 'permanent' ? 'hard' : 'soft',
                bounce.reason
            );
            
            campaign.stats.bounces++;
        }

        // Update campaign
        await this.updateCampaignStats(campaignId, campaign.stats);
    }

    async handleComplaintsWebhook(campaignId, complaintData) {
        const campaign = this.activeCampaigns.get(campaignId);
        if (!campaign) return;

        // Process complaint data
        for (const complaint of complaintData.complaints || []) {
            // Record complaint in reputation system
            await this.validator.reputation.recordSpamComplaint(
                complaint.email,
                complaint.email.split('@')[1],
                'campaign'
            );
            
            campaign.stats.complaints++;
        }

        // Update campaign
        await this.updateCampaignStats(campaignId, campaign.stats);
    }

    // Emergency controls
    async emergencyStopValidation(reason = 'Manual emergency stop') {
        return await this.validator.triggerEmergencyStop(reason);
    }

    async clearEmergencyStop() {
        const result = await this.validator.clearEmergencyStop();
        
        if (result) {
            console.log('✅ Emergency stop cleared - validation system resumed');
            // Resume paused campaigns if safe
            await this.checkResumeConditions();
        }
        
        return result;
    }

    async checkResumeConditions() {
        const bounceRate = await this.monitoring.calculateBounceRate();
        const spamComplaints = await this.monitoring.getSpamComplaintCount();
        
        if (bounceRate < 0.02 && spamComplaints < 5) {
            console.log('✅ Conditions safe for resuming campaigns');
            return true;
        }
        
        console.log('⚠️ Conditions not yet safe for resuming campaigns');
        return false;
    }

    // Utility methods
    generateCampaignId() {
        return `campaign_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    }

    async saveCampaignValidation(validation) {
        try {
            const validationFile = path.join(__dirname, '../data/campaign-validations.jsonl');
            const logLine = JSON.stringify(validation) + '\n';
            await fs.appendFile(validationFile, logLine);
        } catch (error) {
            console.error('Failed to save campaign validation:', error);
        }
    }

    async notifyCampaignPause(campaign) {
        // Implement notification logic (Slack, email, webhook, etc.)
        const notification = {
            type: 'CAMPAIGN_PAUSED',
            campaign: campaign.id,
            reason: campaign.pauseReason,
            timestamp: campaign.pausedAt,
            stats: campaign.stats
        };
        
        console.log('📢 Campaign pause notification:', notification);
        // Send to monitoring/alerting systems
    }

    // Dashboard data untuk campaign management
    async getCampaignDashboard() {
        const activeCampaigns = Array.from(this.activeCampaigns.values());
        const monitoringData = await this.monitoring.getDashboardData();
        
        return {
            timestamp: new Date().toISOString(),
            campaigns: {
                active: activeCampaigns.filter(c => c.status === 'active').length,
                paused: activeCampaigns.filter(c => c.status === 'paused').length,
                total: activeCampaigns.length
            },
            monitoring: monitoringData,
            emergencyStatus: {
                active: await this.monitoring.isEmergencyActive(),
                lastEmergency: await this.getLastEmergencyStop()
            },
            recentValidations: await this.getRecentValidationStats()
        };
    }

    async getLastEmergencyStop() {
        try {
            const emergencyFile = path.join(__dirname, '../data/emergency-stop.json');
            const data = await fs.readFile(emergencyFile, 'utf8');
            return JSON.parse(data);
        } catch (error) {
            return null;
        }
    }

    async getRecentValidationStats() {
        try {
            const validationStats = await this.validator.getValidationStats();
            return validationStats;
        } catch (error) {
            return null;
        }
    }
}

module.exports = MCPIntegration;