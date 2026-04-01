const MonitoringSystem = require('./MonitoringSystem');
const EmergencyProtocols = require('./EmergencyProtocols');
const ReputationEngine = require('./ReputationEngine');

class ResendIntegration {
    constructor(options = {}) {
        this.apiKey = options.apiKey || process.env.RESEND_API_KEY;
        this.baseURL = 'https://api.resend.com';
        this.monitoring = new MonitoringSystem(options);
        this.emergency = new EmergencyProtocols(options);
        this.reputation = new ReputationEngine(options);
        
        this.setupEventHandlers();
        this.setupWebhooks();
    }

    setupEventHandlers() {
        // Handle emergency campaign pauses
        this.emergency.on('emergency_pause_campaigns', async (data) => {
            console.log('🛑 Emergency triggered - pausing Resend campaigns');
            await this.pauseAllResendCampaigns(data.reason);
        });

        // Handle bounce events
        this.monitoring.on('bounce', async (data) => {
            await this.handleBounceEvent(data);
        });

        // Handle spam complaints
        this.monitoring.on('spam_complaint', async (data) => {
            await this.handleSpamComplaint(data);
        });
    }

    setupWebhooks() {
        // Webhook endpoint untuk Resend events
        // Dalam implementasi nyata, ini akan menggunakan Express.js atau framework lain
        console.log('📡 Resend webhook handler ready');
    }

    // Pause all active campaigns (simulated - Resend doesn't have native pause)
    async pauseAllResendCampaigns(reason) {
        try {
            console.log(`🛑 Pausing all Resend campaigns: ${reason}`);
            
            // Dalam implementasi nyata, ini akan:
            // 1. Set flag dalam database untuk pause semua campaigns
            // 2. Stop semua scheduled sends
            // 3. Cancel queued emails
            // 4. Update campaign status
            
            // Simulasi: Log pause action
            const pauseResult = {
                success: true,
                reason,
                timestamp: new Date().toISOString(),
                action: 'campaigns_paused',
                affectedCampaigns: 'all'
            };
            
            console.log('✅ All Resend campaigns paused successfully');
            return pauseResult;
            
        } catch (error) {
            console.error('❌ Failed to pause Resend campaigns:', error);
            throw error;
        }
    }

    // Resume campaigns after emergency is resolved
    async resumeAllResendCampaigns(reason) {
        try {
            console.log(`▶️ Resuming all Resend campaigns: ${reason}`);
            
            // Dalam implementasi nyata, ini akan:
            // 1. Clear pause flags dalam database
            // 2. Resume scheduled sends
            // 3. Restart campaign queues
            // 4. Update campaign status
            
            const resumeResult = {
                success: true,
                reason,
                timestamp: new Date().toISOString(),
                action: 'campaigns_resumed',
                affectedCampaigns: 'all'
            };
            
            console.log('✅ All Resend campaigns resumed successfully');
            return resumeResult;
            
        } catch (error) {
            console.error('❌ Failed to resume Resend campaigns:', error);
            throw error;
        }
    }

    // Send email through Resend with validation
    async sendEmailWithValidation(emailData) {
        try {
            // 1. Pre-send validation check
            const validationResult = await this.validateBeforeSend(emailData.to);
            if (!validationResult.canSend) {
                throw new Error(`Email blocked: ${validationResult.reason}`);
            }

            // 2. Record email send for monitoring
            this.monitoring.recordEmailSent(emailData.campaignId, emailData.to);

            // 3. Send via Resend API (simulated)
            const sendResult = await this.sendViaResend(emailData);

            // 4. Track success
            await this.reputation.updateDomainReputation(
                emailData.to.split('@')[1], 
                'success'
            );

            return sendResult;

        } catch (error) {
            console.error('❌ Send failed:', error);
            
            // Track failure if it's a bounce or rejection
            if (error.message.includes('bounce') || error.message.includes('rejected')) {
                await this.handleSendFailure(emailData.to, error);
            }
            
            throw error;
        }
    }

    async validateBeforeSend(email) {
        // Check if email is in blacklist
        if (this.reputation.isBlacklisted(email)) {
            return {
                canSend: false,
                reason: 'Email in blacklist'
            };
        }

        // Check if emergency is active
        const emergencyStatus = this.emergency.getEmergencyStatus();
        if (emergencyStatus.isEmergencyActive) {
            return {
                canSend: false,
                reason: `Emergency active: ${emergencyStatus.reason}`
            };
        }

        // Check bounce history
        const bounceHistory = this.reputation.getEmailBounceHistory(email);
        if (bounceHistory && bounceHistory.permanentBounce) {
            return {
                canSend: false,
                reason: 'Previous permanent bounce'
            };
        }

        return {
            canSend: true,
            reason: 'Validation passed'
        };
    }

    async sendViaResend(emailData) {
        // Simulasi Resend API call
        // Dalam implementasi nyata, ini akan menggunakan Resend SDK
        
        console.log(`📤 Sending email via Resend: ${emailData.to}`);
        
        const mockResponse = {
            id: `email_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            from: emailData.from,
            to: emailData.to,
            subject: emailData.subject,
            created_at: new Date().toISOString()
        };

        // Simulasi random failures untuk testing (5% failure rate)
        if (Math.random() < 0.05) {
            throw new Error('Simulated send failure - bounce detected');
        }

        return mockResponse;
    }

    async handleSendFailure(email, error) {
        console.log(`📨 Handling send failure for: ${email}`);
        
        // Determine if it's a bounce or other failure
        if (error.message.includes('bounce')) {
            const bounceType = error.message.includes('permanent') ? 'hard' : 'soft';
            
            // Record bounce
            this.monitoring.recordBounce(email, 'resend-campaign', bounceType);
            await this.reputation.recordBounce(email, bounceType);
        }
    }

    // Webhook handler untuk Resend events
    async handleResendWebhook(webhookData) {
        const { type, data } = webhookData;
        
        console.log(`📡 Resend webhook received: ${type}`);
        
        switch (type) {
            case 'email.bounced':
                await this.handleBounceWebhook(data);
                break;
                
            case 'email.complained':
                await this.handleSpamComplaintWebhook(data);
                break;
                
            case 'email.delivered':
                await this.handleDeliveryWebhook(data);
                break;
                
            default:
                console.log(`Unhandled webhook type: ${type}`);
        }
    }

    async handleBounceWebhook(bounceData) {
        const email = bounceData.email;
        const bounceType = bounceData.bounceType || 'soft';
        
        console.log(`📨 Bounce webhook: ${email} (${bounceType})`);
        
        // Record bounce in monitoring and reputation systems
        this.monitoring.recordBounce(email, 'resend-campaign', bounceType);
        await this.reputation.recordBounce(email, bounceType);
    }

    async handleSpamComplaintWebhook(complaintData) {
        const email = complaintData.email;
        
        console.log(`⚠️ Spam complaint webhook: ${email}`);
        
        // Record spam complaint
        this.monitoring.recordSpamComplaint(email, 'resend-campaign');
        await this.reputation.recordSpamComplaint(email);
    }

    async handleDeliveryWebhook(deliveryData) {
        const email = deliveryData.email;
        const domain = email.split('@')[1];
        
        // Update domain reputation positively
        await this.reputation.updateDomainReputation(domain, 'success');
    }

    async handleBounceEvent(data) {
        console.log(`📊 Processing bounce event: ${data.email}`);
        
        // Additional bounce processing logic
        const bounceHistory = this.reputation.getEmailBounceHistory(data.email);
        if (bounceHistory && bounceHistory.bounceCount >= 3) {
            console.log(`⚠️ Multiple bounces detected for ${data.email} - reviewing domain`);
            
            const domain = data.email.split('@')[1];
            const domainStats = this.reputation.getDomainStats(domain);
            
            if (domainStats && domainStats.bounceRate > 10) {
                console.log(`🚨 High bounce rate domain detected: ${domain} (${domainStats.bounceRate}%)`);
                // Could trigger domain-specific alerts here
            }
        }
    }

    async handleSpamComplaint(data) {
        console.log(`📊 Processing spam complaint: ${data.email}`);
        
        // Additional spam complaint processing
        // Could trigger content review, sender reputation check, etc.
    }

    // Batch send with validation and monitoring
    async sendBatchWithValidation(emailBatch, options = {}) {
        const results = {
            total: emailBatch.length,
            sent: 0,
            failed: 0,
            blocked: 0,
            results: []
        };

        const batchSize = options.batchSize || 50;
        const delay = options.delay || 1000; // 1 second delay between batches
        
        console.log(`📧 Starting batch send: ${emailBatch.length} emails`);
        
        for (let i = 0; i < emailBatch.length; i += batchSize) {
            const batch = emailBatch.slice(i, i + batchSize);
            
            // Check emergency status before each batch
            const emergencyStatus = this.emergency.getEmergencyStatus();
            if (emergencyStatus.isEmergencyActive) {
                console.log('🛑 Emergency detected - stopping batch send');
                results.results.push(...batch.map(email => ({
                    email: email.to,
                    success: false,
                    reason: 'Emergency stop',
                    blocked: true
                })));
                results.blocked += batch.length;
                break;
            }
            
            // Process batch
            const batchPromises = batch.map(async (emailData) => {
                try {
                    const result = await this.sendEmailWithValidation(emailData);
                    results.sent++;
                    return {
                        email: emailData.to,
                        success: true,
                        result
                    };
                } catch (error) {
                    if (error.message.includes('Email blocked')) {
                        results.blocked++;
                        return {
                            email: emailData.to,
                            success: false,
                            reason: error.message,
                            blocked: true
                        };
                    } else {
                        results.failed++;
                        return {
                            email: emailData.to,
                            success: false,
                            reason: error.message,
                            blocked: false
                        };
                    }
                }
            });
            
            const batchResults = await Promise.allSettled(batchPromises);
            results.results.push(...batchResults.map(r => 
                r.status === 'fulfilled' ? r.value : {
                    email: 'unknown',
                    success: false,
                    reason: r.reason.message,
                    blocked: false
                }
            ));
            
            console.log(`📊 Batch ${Math.ceil((i + batchSize) / batchSize)} completed - Sent: ${results.sent}, Failed: ${results.failed}, Blocked: ${results.blocked}`);
            
            // Delay between batches
            if (i + batchSize < emailBatch.length) {
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
        
        console.log(`✅ Batch send completed - Total: ${results.total}, Sent: ${results.sent}, Failed: ${results.failed}, Blocked: ${results.blocked}`);
        return results;
    }

    // Get sending statistics
    getSendingStats() {
        const metrics = this.monitoring.getMetrics();
        const emergencyStatus = this.emergency.getEmergencyStatus();
        const reputationStats = this.reputation.getStats();
        
        return {
            monitoring: {
                totalSent: metrics.totalSent,
                bounceRate: metrics.bounceRate,
                spamRate: metrics.spamRate,
                campaignMetrics: metrics.campaignMetrics
            },
            emergency: {
                isActive: emergencyStatus.isEmergencyActive,
                type: emergencyStatus.emergencyType,
                reason: emergencyStatus.reason
            },
            reputation: {
                blacklistedEmails: reputationStats.blacklisted,
                bounceHistory: reputationStats.bounceHistory,
                spamComplaints: reputationStats.spamComplaints,
                domainReputation: reputationStats.domainReputation
            },
            status: emergencyStatus.isEmergencyActive ? 'EMERGENCY' : 
                   metrics.bounceRate > 1 ? 'HIGH_RISK' :
                   metrics.bounceRate > 0.5 ? 'MEDIUM_RISK' : 'HEALTHY',
            lastUpdated: new Date().toISOString()
        };
    }

    // Clean shutdown
    destroy() {
        this.monitoring.destroy();
        this.emergency.destroy();
        console.log('🔄 Resend integration shutdown complete');
    }
}

module.exports = ResendIntegration;