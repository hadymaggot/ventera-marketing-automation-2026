const fs = require('fs').promises;
const path = require('path');

class ReputationEngine {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.bounceHistoryFile = path.join(this.dataDir, 'bounce-history.json');
        this.spamComplaintsFile = path.join(this.dataDir, 'spam-complaints.json');
        this.suppressionListFile = path.join(this.dataDir, 'suppression-list.json');
        this.domainReputationFile = path.join(this.dataDir, 'domain-reputation.json');
        
        // In-memory caches
        this.bounceHistory = new Map();
        this.spamComplaints = new Map();
        this.suppressionList = new Set();
        this.domainReputation = new Map();
        
        // Bounce rate tracking
        this.bounceRateThreshold = 0.01; // 1% max bounce rate
        this.emergencyStopThreshold = 0.05; // 5% triggers emergency stop
        
        this.initializeData();
    }

    async initializeData() {
        try {
            // Ensure data directory exists
            await fs.mkdir(this.dataDir, { recursive: true });
            
            // Load existing data
            await this.loadBounceHistory();
            await this.loadSpamComplaints();
            await this.loadSuppressionList();
            await this.loadDomainReputation();
            
            console.log('Reputation Engine initialized');
        } catch (error) {
            console.error('Failed to initialize Reputation Engine:', error);
        }
    }

    async checkReputation(email, domain) {
        const result = {
            blacklisted: false,
            reasons: [],
            confidenceBoost: 0,
            warningFlags: [],
            bounceHistory: null,
            domainReputation: null,
            riskScore: 0
        };

        try {
            // 1. Check suppression list
            if (this.suppressionList.has(email.toLowerCase())) {
                result.blacklisted = true;
                result.reasons.push('Email in suppression list');
                return result;
            }

            // 2. Check bounce history
            const bounceInfo = await this.checkBounceHistory(email);
            result.bounceHistory = bounceInfo;
            
            if (bounceInfo.hardBounces >= 1) {
                result.blacklisted = true;
                result.reasons.push(`Hard bounce history: ${bounceInfo.hardBounces} times`);
                return result;
            }
            
            if (bounceInfo.softBounces >= 3) {
                result.warningFlags.push(`Multiple soft bounces: ${bounceInfo.softBounces}`);
                result.confidenceBoost -= 20;
                result.riskScore += 30;
            }

            // 3. Check spam complaints
            const spamInfo = await this.checkSpamComplaints(email, domain);
            if (spamInfo.complaints >= 1) {
                result.blacklisted = true;
                result.reasons.push(`Spam complaints: ${spamInfo.complaints}`);
                return result;
            }

            // 4. Check domain reputation
            const domainInfo = await this.checkDomainReputation(domain);
            result.domainReputation = domainInfo;
            
            if (domainInfo.reputation === 'bad') {
                result.warningFlags.push('Poor domain reputation');
                result.confidenceBoost -= 15;
                result.riskScore += 25;
            } else if (domainInfo.reputation === 'good') {
                result.confidenceBoost += 10;
            }

            // 5. Calculate risk score
            result.riskScore += bounceInfo.softBounces * 5;
            result.riskScore += spamInfo.domainComplaints * 10;
            
            if (result.riskScore > 50) {
                result.warningFlags.push(`High risk score: ${result.riskScore}`);
                result.confidenceBoost -= Math.floor(result.riskScore / 10);
            }

            // 6. Recent activity analysis
            const recentActivity = await this.analyzeRecentActivity(email, domain);
            if (recentActivity.suspicious) {
                result.warningFlags.push('Suspicious recent activity');
                result.confidenceBoost -= 10;
                result.riskScore += 20;
            }

        } catch (error) {
            console.error('Reputation check error:', error);
            result.warningFlags.push('Reputation check failed');
        }

        return result;
    }

    async checkBounceHistory(email) {
        const emailKey = email.toLowerCase();
        const history = this.bounceHistory.get(emailKey) || {
            hardBounces: 0,
            softBounces: 0,
            lastHardBounce: null,
            lastSoftBounce: null,
            totalAttempts: 0
        };

        return history;
    }

    async recordBounce(email, bounceType, reason = '') {
        const emailKey = email.toLowerCase();
        const now = new Date().toISOString();
        
        let history = this.bounceHistory.get(emailKey) || {
            hardBounces: 0,
            softBounces: 0,
            lastHardBounce: null,
            lastSoftBounce: null,
            totalAttempts: 0,
            bounceReasons: []
        };

        history.totalAttempts++;

        if (bounceType === 'hard') {
            history.hardBounces++;
            history.lastHardBounce = now;
            
            // Add to suppression list after first hard bounce
            this.suppressionList.add(emailKey);
            await this.saveSuppressionList();
            
        } else if (bounceType === 'soft') {
            history.softBounces++;
            history.lastSoftBounce = now;
            
            // Add to suppression list after 5 soft bounces
            if (history.softBounces >= 5) {
                this.suppressionList.add(emailKey);
                await this.saveSuppressionList();
            }
        }

        history.bounceReasons.push({
            type: bounceType,
            reason,
            timestamp: now
        });

        // Keep only last 10 bounce reasons
        if (history.bounceReasons.length > 10) {
            history.bounceReasons = history.bounceReasons.slice(-10);
        }

        this.bounceHistory.set(emailKey, history);
        await this.saveBounceHistory();

        // Check bounce rate and trigger alerts if needed
        await this.monitorBounceRate();

        return history;
    }

    async checkSpamComplaints(email, domain) {
        const emailKey = email.toLowerCase();
        const domainKey = domain.toLowerCase();
        
        const emailComplaints = this.spamComplaints.get(`email:${emailKey}`) || 0;
        const domainComplaints = this.spamComplaints.get(`domain:${domainKey}`) || 0;

        return {
            complaints: emailComplaints,
            domainComplaints,
            totalComplaints: emailComplaints + domainComplaints
        };
    }

    async recordSpamComplaint(email, domain, source = 'unknown') {
        const emailKey = email.toLowerCase();
        const domainKey = domain.toLowerCase();
        const now = new Date().toISOString();

        // Record complaint for specific email
        const emailComplaints = this.spamComplaints.get(`email:${emailKey}`) || 0;
        this.spamComplaints.set(`email:${emailKey}`, emailComplaints + 1);

        // Record complaint for domain
        const domainComplaints = this.spamComplaints.get(`domain:${domainKey}`) || 0;
        this.spamComplaints.set(`domain:${domainKey}`, domainComplaints + 1);

        // Add to suppression list immediately
        this.suppressionList.add(emailKey);

        await this.saveSpamComplaints();
        await this.saveSuppressionList();

        // Log complaint for monitoring
        console.log(`Spam complaint recorded: ${email} from ${source} at ${now}`);

        return {
            emailComplaints: emailComplaints + 1,
            domainComplaints: domainComplaints + 1
        };
    }

    async checkDomainReputation(domain) {
        const domainKey = domain.toLowerCase();
        const reputation = this.domainReputation.get(domainKey) || {
            reputation: 'unknown',
            score: 50,
            lastUpdated: null,
            factors: []
        };

        // Auto-update reputation if it's old (7 days)
        const lastUpdate = reputation.lastUpdated ? new Date(reputation.lastUpdated) : null;
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        
        if (!lastUpdate || lastUpdate < sevenDaysAgo) {
            await this.updateDomainReputation(domain);
            return this.domainReputation.get(domainKey) || reputation;
        }

        return reputation;
    }

    async updateDomainReputation(domain) {
        const domainKey = domain.toLowerCase();
        let score = 50; // Start with neutral score
        const factors = [];

        // Check domain age (if available)
        // This would normally require external API calls

        // Check bounce rate for this domain
        const domainBounces = this.getDomainBounceStats(domain);
        if (domainBounces.bounceRate > 0.05) {
            score -= 30;
            factors.push(`High bounce rate: ${(domainBounces.bounceRate * 100).toFixed(1)}%`);
        } else if (domainBounces.bounceRate < 0.01) {
            score += 20;
            factors.push('Low bounce rate');
        }

        // Check spam complaints for domain
        const domainComplaints = this.spamComplaints.get(`domain:${domainKey}`) || 0;
        if (domainComplaints > 10) {
            score -= 40;
            factors.push(`High spam complaints: ${domainComplaints}`);
        } else if (domainComplaints === 0) {
            score += 15;
            factors.push('No spam complaints');
        }

        // Check if it's a known good domain
        const knownGoodDomains = [
            'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
            'company.com', 'corporation.co.id', 'university.ac.id'
        ];
        
        if (knownGoodDomains.includes(domainKey) || domainKey.endsWith('.go.id') || domainKey.endsWith('.ac.id')) {
            score += 25;
            factors.push('Known reputable domain');
        }

        // Determine reputation category
        let reputation = 'unknown';
        if (score >= 80) reputation = 'excellent';
        else if (score >= 60) reputation = 'good';
        else if (score >= 40) reputation = 'neutral';
        else if (score >= 20) reputation = 'poor';
        else reputation = 'bad';

        const reputationData = {
            reputation,
            score: Math.max(0, Math.min(100, score)),
            lastUpdated: new Date().toISOString(),
            factors
        };

        this.domainReputation.set(domainKey, reputationData);
        await this.saveDomainReputation();

        return reputationData;
    }

    getDomainBounceStats(domain) {
        let totalEmails = 0;
        let totalBounces = 0;

        for (const [email, history] of this.bounceHistory.entries()) {
            if (email.endsWith(`@${domain.toLowerCase()}`)) {
                totalEmails++;
                totalBounces += history.hardBounces + history.softBounces;
            }
        }

        return {
            totalEmails,
            totalBounces,
            bounceRate: totalEmails > 0 ? totalBounces / totalEmails : 0
        };
    }

    async analyzeRecentActivity(email, domain) {
        const now = new Date();
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        
        let recentBounces = 0;
        let recentComplaints = 0;

        // Check recent bounces
        const history = this.bounceHistory.get(email.toLowerCase());
        if (history) {
            // Count bounces in last 24 hours
            for (const bounceRecord of (history.bounceReasons || [])) {
                if (new Date(bounceRecord.timestamp) > oneDayAgo) {
                    recentBounces++;
                }
            }
        }

        // Determine if activity is suspicious
        const suspicious = recentBounces >= 2 || recentComplaints >= 1;

        return {
            suspicious,
            recentBounces,
            recentComplaints,
            timeframe: '24h'
        };
    }

    async monitorBounceRate() {
        const stats = this.getOverallBounceStats();
        
        if (stats.bounceRate > this.emergencyStopThreshold) {
            await this.triggerEmergencyStop(stats);
        } else if (stats.bounceRate > this.bounceRateThreshold) {
            await this.triggerBounceAlert(stats);
        }
    }

    getOverallBounceStats() {
        let totalEmails = 0;
        let totalBounces = 0;
        const now = new Date();
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

        for (const [email, history] of this.bounceHistory.entries()) {
            totalEmails++;
            
            // Count recent bounces
            let recentBounces = 0;
            for (const bounceRecord of (history.bounceReasons || [])) {
                if (new Date(bounceRecord.timestamp) > oneDayAgo) {
                    recentBounces++;
                }
            }
            totalBounces += recentBounces;
        }

        return {
            totalEmails,
            totalBounces,
            bounceRate: totalEmails > 0 ? totalBounces / totalEmails : 0,
            timeframe: '24h'
        };
    }

    async triggerEmergencyStop(stats) {
        const alert = {
            type: 'EMERGENCY_STOP',
            message: `CRITICAL: Bounce rate ${(stats.bounceRate * 100).toFixed(2)}% exceeds emergency threshold ${(this.emergencyStopThreshold * 100)}%`,
            stats,
            timestamp: new Date().toISOString(),
            action: 'All email sending STOPPED'
        };

        console.error('🚨 EMERGENCY STOP TRIGGERED:', alert);
        
        // Save emergency stop flag
        await this.saveEmergencyStop(alert);
        
        // Here you would integrate with your email sending system
        // to actually stop all campaigns
        
        return alert;
    }

    async triggerBounceAlert(stats) {
        const alert = {
            type: 'HIGH_BOUNCE_RATE',
            message: `WARNING: Bounce rate ${(stats.bounceRate * 100).toFixed(2)}% exceeds threshold ${(this.bounceRateThreshold * 100)}%`,
            stats,
            timestamp: new Date().toISOString(),
            action: 'Enhanced validation recommended'
        };

        console.warn('⚠️ HIGH BOUNCE RATE ALERT:', alert);
        return alert;
    }

    // Manual management methods
    async addToSuppressionList(email, reason = 'manual') {
        const emailKey = email.toLowerCase();
        this.suppressionList.add(emailKey);
        await this.saveSuppressionList();
        
        console.log(`Added to suppression list: ${email} (${reason})`);
    }

    async removeFromSuppressionList(email) {
        const emailKey = email.toLowerCase();
        const removed = this.suppressionList.delete(emailKey);
        
        if (removed) {
            await this.saveSuppressionList();
            console.log(`Removed from suppression list: ${email}`);
        }
        
        return removed;
    }

    async getSuppressionList() {
        return Array.from(this.suppressionList);
    }

    async clearBounceHistory(email) {
        const emailKey = email.toLowerCase();
        const removed = this.bounceHistory.delete(emailKey);
        
        if (removed) {
            await this.saveBounceHistory();
            console.log(`Cleared bounce history: ${email}`);
        }
        
        return removed;
    }

    // Emergency check methods
    async isEmergencyActive() {
        try {
            const emergencyFile = path.join(this.dataDir, 'emergency-stop.json');
            const stat = await fs.stat(emergencyFile);
            return true; // Emergency file exists
        } catch (error) {
            return false; // Emergency file doesn't exist
        }
    }

    async isEmergencyStopActive() {
        return await this.isEmergencyActive();
    }

    // Data persistence methods
    async loadBounceHistory() {
        try {
            const data = await fs.readFile(this.bounceHistoryFile, 'utf8');
            const parsed = JSON.parse(data);
            if (Array.isArray(parsed)) {
                this.bounceHistory = new Map(parsed);
            } else {
                this.bounceHistory = new Map();
            }
            console.log(`Loaded ${this.bounceHistory.size} bounce records`);
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to load bounce history:', error);
            }
            this.bounceHistory = new Map();
            console.log('Loaded 0 bounce records');
        }
    }

    async saveBounceHistory() {
        try {
            const data = JSON.stringify(Array.from(this.bounceHistory.entries()), null, 2);
            await fs.writeFile(this.bounceHistoryFile, data);
        } catch (error) {
            console.error('Failed to save bounce history:', error);
        }
    }

    async loadSpamComplaints() {
        try {
            const data = await fs.readFile(this.spamComplaintsFile, 'utf8');
            const parsed = JSON.parse(data);
            if (Array.isArray(parsed)) {
                this.spamComplaints = new Map(parsed);
            } else {
                this.spamComplaints = new Map();
            }
            console.log(`Loaded ${this.spamComplaints.size} spam complaint records`);
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to load spam complaints:', error);
            }
            this.spamComplaints = new Map();
            console.log('Loaded 0 spam complaint records');
        }
    }

    async saveSpamComplaints() {
        try {
            const data = JSON.stringify(Array.from(this.spamComplaints.entries()), null, 2);
            await fs.writeFile(this.spamComplaintsFile, data);
        } catch (error) {
            console.error('Failed to save spam complaints:', error);
        }
    }

    async loadSuppressionList() {
        try {
            const data = await fs.readFile(this.suppressionListFile, 'utf8');
            const parsed = JSON.parse(data);
            this.suppressionList = new Set(parsed);
            console.log(`Loaded ${this.suppressionList.size} blacklisted emails`);
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to load suppression list:', error);
            } else {
                console.log('Loaded 0 blacklisted emails');
            }
        }
    }

    async saveSuppressionList() {
        try {
            const data = JSON.stringify(Array.from(this.suppressionList), null, 2);
            await fs.writeFile(this.suppressionListFile, data);
        } catch (error) {
            console.error('Failed to save suppression list:', error);
        }
    }

    async loadDomainReputation() {
        try {
            const data = await fs.readFile(this.domainReputationFile, 'utf8');
            const parsed = JSON.parse(data);
            if (Array.isArray(parsed)) {
                this.domainReputation = new Map(parsed);
            } else {
                this.domainReputation = new Map();
            }
            console.log(`Loaded ${this.domainReputation.size} domain reputation records`);
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to load domain reputation:', error);
            }
            this.domainReputation = new Map();
            console.log('Loaded 0 domain reputation records');
        }
    }

    async saveDomainReputation() {
        try {
            const data = JSON.stringify(Array.from(this.domainReputation.entries()), null, 2);
            await fs.writeFile(this.domainReputationFile, data);
        } catch (error) {
            console.error('Failed to save domain reputation:', error);
        }
    }

    async saveEmergencyStop(alert) {
        try {
            const emergencyFile = path.join(this.dataDir, 'emergency-stop.json');
            await fs.writeFile(emergencyFile, JSON.stringify(alert, null, 2));
        } catch (error) {
            console.error('Failed to save emergency stop:', error);
        }
    }
}

module.exports = ReputationEngine;