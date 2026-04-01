const fs = require('fs').promises;
const path = require('path');
const EventEmitter = require('events');

class MonitoringSystem extends EventEmitter {
    constructor(options = {}) {
        super();
        
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.monitoringFile = path.join(this.dataDir, 'monitoring-logs.jsonl');
        this.alertsFile = path.join(this.dataDir, 'alerts.json');
        this.metricsFile = path.join(this.dataDir, 'metrics.json');
        
        // Monitoring thresholds
        this.thresholds = {
            bounceRate: {
                warning: 0.01, // 1%
                critical: 0.05, // 5%
                emergency: 0.10 // 10%
            },
            spamComplaints: {
                warning: 5,
                critical: 10,
                emergency: 20
            },
            validationLatency: {
                warning: 5000, // 5 seconds
                critical: 10000, // 10 seconds
                emergency: 15000 // 15 seconds
            },
            validationFailures: {
                warning: 0.05, // 5%
                critical: 0.10, // 10%
                emergency: 0.20 // 20%
            },
            domainReputation: {
                warning: 40,
                critical: 20,
                emergency: 10
            }
        };
        
        // Current metrics
        this.currentMetrics = {
            totalValidations: 0,
            successfulValidations: 0,
            failedValidations: 0,
            bounces: 0,
            spamComplaints: 0,
            averageLatency: 0,
            lastUpdated: new Date().toISOString()
        };
        
        // Alert states
        this.activeAlerts = new Set();
        this.alertHistory = [];
        
        // Performance tracking
        this.performanceWindow = [];
        this.windowSize = 1000; // Keep last 1000 validations
        
        // Auto-monitoring intervals
        this.monitoringIntervals = new Map();
        
        this.initializeMonitoring();
    }

    async initializeMonitoring() {
        try {
            await fs.mkdir(this.dataDir, { recursive: true });
            
            // Load existing metrics
            await this.loadMetrics();
            await this.loadAlerts();
            
            // Start real-time monitoring
            this.startRealTimeMonitoring();
            
            console.log('📊 Monitoring System initialized');
        } catch (error) {
            console.error('Failed to initialize monitoring:', error);
        }
    }

    // Real-time validation monitoring
    async trackValidation(validationResult) {
        const timestamp = new Date().toISOString();
        const metrics = {
            timestamp,
            email: validationResult.email,
            domain: validationResult.email.split('@')[1],
            confidence: validationResult.confidence,
            processingTime: validationResult.processingTime,
            status: validationResult.status,
            valid: validationResult.valid,
            sendable: validationResult.sendable,
            reasons: validationResult.reasons,
            checks: validationResult.checks
        };

        // Add to performance window
        this.performanceWindow.push(metrics);
        if (this.performanceWindow.length > this.windowSize) {
            this.performanceWindow.shift();
        }

        // Update current metrics
        this.updateCurrentMetrics(metrics);

        // Check for alerts
        await this.checkAlerts(metrics);

        // Log to monitoring file
        await this.logMetrics(metrics);

        // Emit event for real-time subscribers
        this.emit('validation', metrics);

        return metrics;
    }

    updateCurrentMetrics(validationMetrics) {
        this.currentMetrics.totalValidations++;
        
        if (validationMetrics.valid) {
            this.currentMetrics.successfulValidations++;
        } else {
            this.currentMetrics.failedValidations++;
        }

        // Update average latency
        const totalLatency = (this.currentMetrics.averageLatency * (this.currentMetrics.totalValidations - 1)) + validationMetrics.processingTime;
        this.currentMetrics.averageLatency = totalLatency / this.currentMetrics.totalValidations;

        this.currentMetrics.lastUpdated = new Date().toISOString();
    }

    async checkAlerts(metrics) {
        const alerts = [];

        // Check bounce rate
        const bounceRate = await this.calculateBounceRate();
        const bounceAlert = this.checkThreshold('bounceRate', bounceRate, this.thresholds.bounceRate);
        if (bounceAlert) alerts.push(bounceAlert);

        // Check spam complaints
        const spamCount = await this.getSpamComplaintCount();
        const spamAlert = this.checkThreshold('spamComplaints', spamCount, this.thresholds.spamComplaints);
        if (spamAlert) alerts.push(spamAlert);

        // Check validation latency
        const latencyAlert = this.checkThreshold('validationLatency', metrics.processingTime, this.thresholds.validationLatency);
        if (latencyAlert) alerts.push(latencyAlert);

        // Check validation failure rate
        const failureRate = this.calculateFailureRate();
        const failureAlert = this.checkThreshold('validationFailures', failureRate, this.thresholds.validationFailures);
        if (failureAlert) alerts.push(failureAlert);

        // Check domain reputation
        if (metrics.checks?.reputation?.domainReputation?.score) {
            const reputationScore = metrics.checks.reputation.domainReputation.score;
            const reputationAlert = this.checkThreshold('domainReputation', reputationScore, this.thresholds.domainReputation, true); // Lower is worse
            if (reputationAlert) alerts.push(reputationAlert);
        }

        // Process alerts
        for (const alert of alerts) {
            await this.handleAlert(alert);
        }
    }

    checkThreshold(metric, value, thresholds, lowerIsWorse = false) {
        let level = null;
        
        if (lowerIsWorse) {
            if (value <= thresholds.emergency) level = 'emergency';
            else if (value <= thresholds.critical) level = 'critical';
            else if (value <= thresholds.warning) level = 'warning';
        } else {
            if (value >= thresholds.emergency) level = 'emergency';
            else if (value >= thresholds.critical) level = 'critical';
            else if (value >= thresholds.warning) level = 'warning';
        }

        if (level) {
            return {
                metric,
                level,
                value,
                threshold: thresholds[level],
                timestamp: new Date().toISOString(),
                message: this.generateAlertMessage(metric, level, value, thresholds[level])
            };
        }

        return null;
    }

    generateAlertMessage(metric, level, value, threshold) {
        const messages = {
            bounceRate: `Bounce rate ${(value * 100).toFixed(2)}% exceeds ${level} threshold (${(threshold * 100)}%)`,
            spamComplaints: `Spam complaints (${value}) exceed ${level} threshold (${threshold})`,
            validationLatency: `Validation latency ${value}ms exceeds ${level} threshold (${threshold}ms)`,
            validationFailures: `Validation failure rate ${(value * 100).toFixed(2)}% exceeds ${level} threshold (${(threshold * 100)}%)`,
            domainReputation: `Domain reputation score ${value} below ${level} threshold (${threshold})`
        };

        return messages[metric] || `${metric} alert: ${value} (threshold: ${threshold})`;
    }

    async handleAlert(alert) {
        const alertId = `${alert.metric}-${alert.level}`;
        
        // Prevent duplicate alerts
        if (this.activeAlerts.has(alertId)) {
            return;
        }

        this.activeAlerts.add(alertId);
        this.alertHistory.push(alert);

        // Log alert
        console.log(`🚨 ${alert.level.toUpperCase()} ALERT: ${alert.message}`);

        // Save alert to file
        await this.saveAlert(alert);

        // Emit alert event
        this.emit('alert', alert);

        // Handle emergency alerts
        if (alert.level === 'emergency') {
            await this.handleEmergencyAlert(alert);
        }

        // Auto-clear alert after some time
        setTimeout(() => {
            this.activeAlerts.delete(alertId);
        }, 5 * 60 * 1000); // 5 minutes
    }

    async handleEmergencyAlert(alert) {
        console.log('🆘 EMERGENCY ALERT TRIGGERED:', alert);

        // Trigger emergency stop for critical metrics
        if (['bounceRate', 'spamComplaints'].includes(alert.metric)) {
            const emergencyStop = {
                type: 'EMERGENCY_STOP',
                trigger: alert,
                message: `Emergency stop triggered by ${alert.metric}: ${alert.message}`,
                timestamp: alert.timestamp,
                action: 'All email operations suspended'
            };

            await this.triggerEmergencyStop(emergencyStop);
        }

        // Send emergency notifications (if configured)
        await this.sendEmergencyNotification(alert);
    }

    async triggerEmergencyStop(emergencyData) {
        try {
            const emergencyFile = path.join(this.dataDir, 'emergency-stop.json');
            await fs.writeFile(emergencyFile, JSON.stringify(emergencyData, null, 2));
            
            console.log('🛑 EMERGENCY STOP ACTIVATED');
            this.emit('emergencyStop', emergencyData);
            
            return emergencyData;
        } catch (error) {
            console.error('Failed to trigger emergency stop:', error);
            throw error;
        }
    }

    async clearEmergencyStop(reason = 'Manual clear') {
        try {
            const emergencyFile = path.join(this.dataDir, 'emergency-stop.json');
            await fs.unlink(emergencyFile);
            
            const clearEvent = {
                type: 'EMERGENCY_CLEARED',
                reason,
                timestamp: new Date().toISOString(),
                clearedBy: 'monitoring-system'
            };

            console.log('✅ Emergency stop cleared:', reason);
            this.emit('emergencyCleared', clearEvent);
            
            return clearEvent;
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to clear emergency stop:', error);
                throw error;
            }
            return null;
        }
    }

    async sendEmergencyNotification(alert) {
        // This would integrate with notification systems (Slack, email, SMS, etc.)
        const notification = {
            type: 'EMERGENCY_NOTIFICATION',
            alert,
            timestamp: new Date().toISOString(),
            severity: 'critical',
            requiresImmediate: true
        };

        // Log notification (implement actual sending based on your setup)
        console.log('📢 Emergency notification:', notification);
        this.emit('notification', notification);

        // Save notification log
        const notificationFile = path.join(this.dataDir, 'emergency-notifications.jsonl');
        await fs.appendFile(notificationFile, JSON.stringify(notification) + '\n');
    }

    // Metrics calculations
    async calculateBounceRate() {
        try {
            const recentValidations = this.performanceWindow.filter(v => 
                Date.now() - new Date(v.timestamp).getTime() < 24 * 60 * 60 * 1000 // Last 24 hours
            );

            if (recentValidations.length === 0) return 0;

            const bounces = recentValidations.filter(v => 
                v.reasons?.some(reason => 
                    reason.includes('bounce') || 
                    reason.includes('550') || 
                    reason.includes('not found')
                )
            ).length;

            return bounces / recentValidations.length;
        } catch (error) {
            console.error('Failed to calculate bounce rate:', error);
            return 0;
        }
    }

    async getSpamComplaintCount() {
        try {
            const spamComplaintsFile = path.join(this.dataDir, 'spam-complaints.json');
            const data = await fs.readFile(spamComplaintsFile, 'utf8');
            const complaints = JSON.parse(data);
            
            // Count complaints in last 24 hours
            const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
            let recentComplaints = 0;
            
            // This would be implemented based on your complaint data structure
            return recentComplaints;
        } catch (error) {
            return 0;
        }
    }

    calculateFailureRate() {
        if (this.performanceWindow.length === 0) return 0;
        
        const failures = this.performanceWindow.filter(v => !v.valid).length;
        return failures / this.performanceWindow.length;
    }

    // Real-time monitoring
    startRealTimeMonitoring() {
        // Monitor bounce rate every 5 minutes
        this.monitoringIntervals.set('bounceRate', setInterval(async () => {
            const bounceRate = await this.calculateBounceRate();
            this.emit('bounceRateUpdate', bounceRate);
        }, 5 * 60 * 1000));

        // Monitor performance every minute
        this.monitoringIntervals.set('performance', setInterval(() => {
            const stats = this.getPerformanceStats();
            this.emit('performanceUpdate', stats);
        }, 60 * 1000));

        // Save metrics every 10 minutes
        this.monitoringIntervals.set('saveMetrics', setInterval(async () => {
            await this.saveMetrics();
        }, 10 * 60 * 1000));

        console.log('🔄 Real-time monitoring started');
    }

    stopMonitoring() {
        for (const [name, interval] of this.monitoringIntervals.entries()) {
            clearInterval(interval);
            console.log(`⏹️ Stopped monitoring: ${name}`);
        }
        this.monitoringIntervals.clear();
    }

    // Performance statistics
    getPerformanceStats() {
        if (this.performanceWindow.length === 0) {
            return {
                totalValidations: 0,
                averageLatency: 0,
                successRate: 0,
                recentTrend: 'stable'
            };
        }

        const totalValidations = this.performanceWindow.length;
        const successfulValidations = this.performanceWindow.filter(v => v.valid).length;
        const totalLatency = this.performanceWindow.reduce((sum, v) => sum + v.processingTime, 0);

        // Calculate recent trend (last 100 vs previous 100)
        let trend = 'stable';
        if (totalValidations >= 200) {
            const recent = this.performanceWindow.slice(-100);
            const previous = this.performanceWindow.slice(-200, -100);
            
            const recentSuccessRate = recent.filter(v => v.valid).length / recent.length;
            const previousSuccessRate = previous.filter(v => v.valid).length / previous.length;
            
            if (recentSuccessRate > previousSuccessRate + 0.05) trend = 'improving';
            else if (recentSuccessRate < previousSuccessRate - 0.05) trend = 'declining';
        }

        return {
            totalValidations,
            averageLatency: totalLatency / totalValidations,
            successRate: successfulValidations / totalValidations,
            recentTrend: trend,
            windowSize: this.windowSize,
            timespan: this.getTimespan()
        };
    }

    getTimespan() {
        if (this.performanceWindow.length === 0) return null;
        
        const oldest = new Date(this.performanceWindow[0].timestamp);
        const newest = new Date(this.performanceWindow[this.performanceWindow.length - 1].timestamp);
        
        return {
            start: oldest.toISOString(),
            end: newest.toISOString(),
            durationMs: newest.getTime() - oldest.getTime()
        };
    }

    // Dashboard data
    async getDashboardData() {
        const performanceStats = this.getPerformanceStats();
        const bounceRate = await this.calculateBounceRate();
        const spamComplaints = await this.getSpamComplaintCount();
        
        return {
            timestamp: new Date().toISOString(),
            overview: {
                totalValidations: this.currentMetrics.totalValidations,
                successRate: performanceStats.successRate,
                averageLatency: this.currentMetrics.averageLatency,
                bounceRate,
                spamComplaints
            },
            performance: performanceStats,
            alerts: {
                active: Array.from(this.activeAlerts),
                history: this.alertHistory.slice(-10), // Last 10 alerts
                emergencyActive: await this.isEmergencyActive()
            },
            thresholds: this.thresholds
        };
    }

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

    // Data persistence
    async logMetrics(metrics) {
        try {
            const logLine = JSON.stringify(metrics) + '\n';
            await fs.appendFile(this.monitoringFile, logLine);
        } catch (error) {
            console.error('Failed to log metrics:', error);
        }
    }

    async saveMetrics() {
        try {
            await fs.writeFile(this.metricsFile, JSON.stringify(this.currentMetrics, null, 2));
        } catch (error) {
            console.error('Failed to save metrics:', error);
        }
    }

    async loadMetrics() {
        try {
            const data = await fs.readFile(this.metricsFile, 'utf8');
            this.currentMetrics = { ...this.currentMetrics, ...JSON.parse(data) };
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to load metrics:', error);
            }
        }
    }

    async saveAlert(alert) {
        try {
            const alertData = {
                alerts: this.alertHistory,
                lastUpdated: new Date().toISOString()
            };
            await fs.writeFile(this.alertsFile, JSON.stringify(alertData, null, 2));
        } catch (error) {
            console.error('Failed to save alert:', error);
        }
    }

    async loadAlerts() {
        try {
            const data = await fs.readFile(this.alertsFile, 'utf8');
            const alertData = JSON.parse(data);
            this.alertHistory = alertData.alerts || [];
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to load alerts:', error);
            }
        }
    }

    // Manual controls
    async resetMetrics() {
        this.currentMetrics = {
            totalValidations: 0,
            successfulValidations: 0,
            failedValidations: 0,
            bounces: 0,
            spamComplaints: 0,
            averageLatency: 0,
            lastUpdated: new Date().toISOString()
        };
        
        this.performanceWindow = [];
        this.alertHistory = [];
        this.activeAlerts.clear();
        
        await this.saveMetrics();
        console.log('✅ Metrics reset');
    }

    updateThresholds(newThresholds) {
        this.thresholds = { ...this.thresholds, ...newThresholds };
        console.log('✅ Thresholds updated');
    }
}

module.exports = MonitoringSystem;