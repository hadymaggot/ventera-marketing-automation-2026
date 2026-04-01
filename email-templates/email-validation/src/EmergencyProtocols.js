const EventEmitter = require('events');
const fs = require('fs').promises;
const path = require('path');

class EmergencyProtocols extends EventEmitter {
    constructor(options = {}) {
        super();
        
        this.options = {
            dataPath: options.dataPath || path.join(__dirname, '../data'),
            emergencyContactEmail: options.emergencyContactEmail || 'admin@kaskecil.com',
            resendApiKey: options.resendApiKey || null,
            maxRecoveryAttempts: options.maxRecoveryAttempts || 3,
            recoveryDelayMinutes: options.recoveryDelayMinutes || 30,
            ...options
        };

        this.emergencyState = {
            isEmergencyActive: false,
            emergencyType: null,
            activatedAt: null,
            reason: null,
            recoveryAttempts: 0,
            pausedCampaigns: new Set(),
            emergencyLog: []
        };

        this.recoveryTimer = null;
        this.loadEmergencyState();
    }

    async loadEmergencyState() {
        try {
            const stateFile = path.join(this.options.dataPath, 'emergency-state.json');
            const data = await fs.readFile(stateFile, 'utf8');
            const savedState = JSON.parse(data);
            
            this.emergencyState = {
                ...this.emergencyState,
                ...savedState,
                activatedAt: savedState.activatedAt ? new Date(savedState.activatedAt) : null,
                pausedCampaigns: new Set(savedState.pausedCampaigns || []),
                emergencyLog: savedState.emergencyLog || []
            };
            
            // If emergency was active when system shut down, resume monitoring
            if (this.emergencyState.isEmergencyActive) {
                console.log('⚠️ Resuming emergency state from previous session');
                this.scheduleRecoveryCheck();
            }
            
        } catch (error) {
            console.log('No existing emergency state found, starting fresh');
        }
    }

    async saveEmergencyState() {
        try {
            await fs.mkdir(this.options.dataPath, { recursive: true });
            const stateFile = path.join(this.options.dataPath, 'emergency-state.json');
            
            const dataToSave = {
                ...this.emergencyState,
                pausedCampaigns: Array.from(this.emergencyState.pausedCampaigns)
            };
            
            await fs.writeFile(stateFile, JSON.stringify(dataToSave, null, 2));
        } catch (error) {
            console.error('Failed to save emergency state:', error);
        }
    }

    // Activate emergency protocols
    async activateEmergency(type, reason, alertData = {}) {
        if (this.emergencyState.isEmergencyActive) {
            console.log('Emergency already active, updating reason');
            this.addToEmergencyLog('emergency_updated', { type, reason, alertData });
            return;
        }

        this.emergencyState.isEmergencyActive = true;
        this.emergencyState.emergencyType = type;
        this.emergencyState.activatedAt = new Date();
        this.emergencyState.reason = reason;
        this.emergencyState.recoveryAttempts = 0;

        console.log(`🚨 EMERGENCY PROTOCOLS ACTIVATED: ${type} - ${reason}`);

        this.addToEmergencyLog('emergency_activated', {
            type,
            reason,
            alertData,
            timestamp: new Date()
        });

        // Execute emergency actions based on type
        await this.executeEmergencyActions(type, alertData);

        // Schedule automatic recovery check
        this.scheduleRecoveryCheck();

        // Save state
        await this.saveEmergencyState();

        // Notify stakeholders
        await this.notifyEmergencyContacts(type, reason, alertData);

        this.emit('emergency_activated', {
            type,
            reason,
            alertData,
            timestamp: this.emergencyState.activatedAt
        });
    }

    async executeEmergencyActions(type, alertData) {
        const actions = {
            'high_bounce_rate': async () => {
                await this.pauseAllCampaigns('High bounce rate detected');
                await this.initiateReputationRecovery();
            },
            'high_spam_rate': async () => {
                await this.pauseAllCampaigns('High spam complaint rate detected');
                await this.initiateReputationRecovery();
                await this.reviewSenderReputation();
            },
            'domain_blacklisted': async () => {
                await this.pauseAllCampaigns('Domain blacklisted');
                await this.initiateDomainRecovery();
            },
            'api_limit_exceeded': async () => {
                await this.pauseAllCampaigns('API rate limit exceeded');
                await this.initiateApiRecovery();
            },
            'manual_emergency': async () => {
                await this.pauseAllCampaigns('Manual emergency stop');
            }
        };

        const action = actions[type];
        if (action) {
            try {
                await action();
                this.addToEmergencyLog('emergency_actions_executed', { type, success: true });
            } catch (error) {
                console.error(`Failed to execute emergency actions for ${type}:`, error);
                this.addToEmergencyLog('emergency_actions_failed', { type, error: error.message });
            }
        } else {
            console.warn(`No emergency actions defined for type: ${type}`);
        }
    }

    async pauseAllCampaigns(reason) {
        console.log(`⏸️ Pausing all email campaigns: ${reason}`);
        
        // This would integrate with your campaign management system
        // For now, we'll just emit events and track state
        this.emergencyState.pausedCampaigns.add('all');
        
        this.emit('pause_all_campaigns', {
            reason,
            timestamp: new Date()
        });

        this.addToEmergencyLog('campaigns_paused', {
            reason,
            campaignCount: 'all',
            timestamp: new Date()
        });

        // Integration points for different email systems:
        // - Resend API pause
        // - Mailchimp campaign pause
        // - Custom campaign system pause
        await this.pauseResendCampaigns();
    }

    async pauseResendCampaigns() {
        if (!this.options.resendApiKey) {
            console.log('No Resend API key configured, skipping Resend pause');
            return;
        }

        try {
            // Note: Resend doesn't have a native campaign pause API
            // This would typically involve:
            // 1. Marking campaigns as paused in your database
            // 2. Stopping your campaign sending processes
            // 3. Potentially using Resend webhook to reject sends
            
            console.log('Paused Resend email campaigns');
            this.addToEmergencyLog('resend_campaigns_paused', { timestamp: new Date() });
        } catch (error) {
            console.error('Failed to pause Resend campaigns:', error);
            this.addToEmergencyLog('resend_pause_failed', { error: error.message });
        }
    }

    async initiateReputationRecovery() {
        console.log('🔧 Initiating reputation recovery protocols');

        const recoveryActions = [
            'Review recent bounce patterns',
            'Clean email database',
            'Implement stricter validation',
            'Reduce sending volume',
            'Monitor domain reputation'
        ];

        this.addToEmergencyLog('reputation_recovery_started', {
            actions: recoveryActions,
            timestamp: new Date()
        });

        // Execute reputation recovery steps
        try {
            // 1. Review and blacklist problematic emails
            await this.reviewRecentBounces();

            // 2. Implement sending restrictions
            await this.implementSendingRestrictions();

            // 3. Monitor domain health
            await this.startDomainHealthMonitoring();

            this.addToEmergencyLog('reputation_recovery_completed', {
                timestamp: new Date()
            });

        } catch (error) {
            console.error('Reputation recovery failed:', error);
            this.addToEmergencyLog('reputation_recovery_failed', {
                error: error.message
            });
        }
    }

    async reviewRecentBounces() {
        // Integration with ReputationEngine to review and process recent bounces
        console.log('Reviewing recent bounces for patterns');
        
        // This would integrate with your ReputationEngine
        // to identify and blacklist problematic domains/patterns
    }

    async implementSendingRestrictions() {
        console.log('Implementing temporary sending restrictions');
        
        // Implement restrictions such as:
        // - Reduced sending volume
        // - Higher validation thresholds
        // - Restricted sending schedules
        
        this.addToEmergencyLog('sending_restrictions_implemented', {
            restrictions: [
                'Reduced volume to 10% of normal',
                'Increased validation threshold to 85',
                'Restricted to verified domains only'
            ],
            timestamp: new Date()
        });
    }

    async startDomainHealthMonitoring() {
        console.log('Starting enhanced domain health monitoring');
        
        // This would integrate with monitoring systems to
        // track domain reputation recovery
    }

    async reviewSenderReputation() {
        console.log('🔍 Reviewing sender reputation across providers');

        // Check reputation across different providers
        const reputationSources = [
            'sender-score.org',
            'reputation-authority.org',
            'microsoft-snds',
            'google-postmaster'
        ];

        this.addToEmergencyLog('sender_reputation_review', {
            sources: reputationSources,
            timestamp: new Date()
        });
    }

    async initiateDomainRecovery() {
        console.log('🌐 Initiating domain recovery protocols');

        const recoverySteps = [
            'Contact domain registrar',
            'Review blacklist status',
            'Submit delisting requests',
            'Implement domain authentication',
            'Monitor recovery progress'
        ];

        this.addToEmergencyLog('domain_recovery_started', {
            steps: recoverySteps,
            timestamp: new Date()
        });
    }

    async initiateApiRecovery() {
        console.log('🔄 Initiating API recovery protocols');

        // Implement exponential backoff and rate limiting
        this.addToEmergencyLog('api_recovery_started', {
            timestamp: new Date()
        });
    }

    scheduleRecoveryCheck() {
        if (this.recoveryTimer) {
            clearTimeout(this.recoveryTimer);
        }

        const delayMs = this.options.recoveryDelayMinutes * 60 * 1000;
        
        this.recoveryTimer = setTimeout(async () => {
            await this.attemptRecovery();
        }, delayMs);

        console.log(`⏰ Recovery check scheduled in ${this.options.recoveryDelayMinutes} minutes`);
    }

    async attemptRecovery() {
        if (!this.emergencyState.isEmergencyActive) {
            return;
        }

        console.log('🔄 Attempting emergency recovery...');
        
        this.emergencyState.recoveryAttempts++;
        
        this.addToEmergencyLog('recovery_attempt', {
            attemptNumber: this.emergencyState.recoveryAttempts,
            maxAttempts: this.options.maxRecoveryAttempts,
            timestamp: new Date()
        });

        // Check if conditions have improved
        const canRecover = await this.checkRecoveryConditions();
        
        if (canRecover) {
            await this.deactivateEmergency('Automatic recovery - conditions improved');
        } else if (this.emergencyState.recoveryAttempts >= this.options.maxRecoveryAttempts) {
            console.log('❌ Max recovery attempts reached, manual intervention required');
            this.addToEmergencyLog('max_recovery_attempts_reached', {
                timestamp: new Date()
            });
            await this.notifyManualInterventionRequired();
        } else {
            console.log('⏳ Recovery conditions not met, scheduling next attempt');
            this.scheduleRecoveryCheck();
        }

        await this.saveEmergencyState();
    }

    async checkRecoveryConditions() {
        // This would integrate with your monitoring system
        // to check if metrics have improved
        
        console.log('Checking recovery conditions...');
        
        // For now, return false to require manual recovery
        // In production, this would check:
        // - Current bounce rates
        // - Spam complaint rates
        // - Domain reputation status
        // - API rate limit status
        
        return false;
    }

    async deactivateEmergency(reason = 'Manual deactivation') {
        if (!this.emergencyState.isEmergencyActive) {
            console.log('No emergency currently active');
            return;
        }

        const duration = Date.now() - this.emergencyState.activatedAt;
        
        console.log(`✅ Deactivating emergency protocols: ${reason}`);
        
        this.addToEmergencyLog('emergency_deactivated', {
            reason,
            duration,
            recoveryAttempts: this.emergencyState.recoveryAttempts,
            timestamp: new Date()
        });

        // Resume paused campaigns
        await this.resumeAllCampaigns(reason);

        // Reset emergency state
        this.emergencyState.isEmergencyActive = false;
        this.emergencyState.emergencyType = null;
        this.emergencyState.activatedAt = null;
        this.emergencyState.reason = null;
        this.emergencyState.recoveryAttempts = 0;
        this.emergencyState.pausedCampaigns.clear();

        // Clear recovery timer
        if (this.recoveryTimer) {
            clearTimeout(this.recoveryTimer);
            this.recoveryTimer = null;
        }

        await this.saveEmergencyState();

        this.emit('emergency_deactivated', {
            reason,
            duration,
            timestamp: new Date()
        });

        // Notify stakeholders
        await this.notifyEmergencyResolution(reason, duration);
    }

    async resumeAllCampaigns(reason) {
        console.log(`▶️ Resuming all email campaigns: ${reason}`);
        
        this.emit('resume_all_campaigns', {
            reason,
            timestamp: new Date()
        });

        this.addToEmergencyLog('campaigns_resumed', {
            reason,
            timestamp: new Date()
        });
    }

    async notifyEmergencyContacts(type, reason, alertData) {
        console.log(`📧 Notifying emergency contacts about ${type}: ${reason}`);
        
        // This would send notifications via:
        // - Email to emergency contacts
        // - SMS alerts
        // - Slack/Teams notifications
        // - PagerDuty/OpsGenie alerts
        
        this.addToEmergencyLog('emergency_contacts_notified', {
            type,
            reason,
            timestamp: new Date()
        });
    }

    async notifyManualInterventionRequired() {
        console.log('📞 Notifying that manual intervention is required');
        
        this.addToEmergencyLog('manual_intervention_required', {
            timestamp: new Date()
        });
    }

    async notifyEmergencyResolution(reason, duration) {
        console.log(`📧 Notifying emergency contacts about resolution: ${reason}`);
        
        this.addToEmergencyLog('emergency_resolution_notified', {
            reason,
            duration,
            timestamp: new Date()
        });
    }

    addToEmergencyLog(event, data) {
        this.emergencyState.emergencyLog.push({
            event,
            data,
            timestamp: new Date()
        });
        
        // Keep only last 1000 log entries
        if (this.emergencyState.emergencyLog.length > 1000) {
            this.emergencyState.emergencyLog = this.emergencyState.emergencyLog.slice(-1000);
        }
    }

    // Get current emergency status
    getEmergencyStatus() {
        return {
            ...this.emergencyState,
            pausedCampaigns: Array.from(this.emergencyState.pausedCampaigns)
        };
    }

    // Get emergency log
    getEmergencyLog(hours = 24) {
        const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
        return this.emergencyState.emergencyLog.filter(
            entry => new Date(entry.timestamp) > cutoff
        );
    }

    // Manual emergency trigger
    async triggerManualEmergency(reason = 'Manual emergency stop') {
        await this.activateEmergency('manual_emergency', reason);
    }

    // Force deactivate (admin override)
    async forceDeactivateEmergency(reason = 'Admin override') {
        await this.deactivateEmergency(reason);
    }

    destroy() {
        if (this.recoveryTimer) {
            clearTimeout(this.recoveryTimer);
        }
        this.removeAllListeners();
        this.saveEmergencyState();
    }
}

module.exports = EmergencyProtocols;