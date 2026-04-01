#!/usr/bin/env node

const MCPIntegration = require('./src/MCPIntegration');
const EmailValidator = require('./src/EmailValidator');
const MonitoringSystem = require('./src/MonitoringSystem');
const express = require('express');
const cors = require('cors');
const config = require('./config.json');

class EmailValidationMCPServer {
    constructor() {
        this.app = express();
        this.port = process.env.PORT || 3001;
        
        // Initialize components
        this.mcpIntegration = new MCPIntegration(config.emailValidation);
        this.validator = this.mcpIntegration.validator;
        this.monitoring = this.mcpIntegration.monitoring;
        
        this.setupMiddleware();
        this.setupRoutes();
        this.setupErrorHandling();
    }

    setupMiddleware() {
        this.app.use(cors());
        this.app.use(express.json({ limit: '10mb' }));
        this.app.use(express.urlencoded({ extended: true }));
        
        // Request logging
        this.app.use((req, res, next) => {
            console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
            next();
        });
    }

    setupRoutes() {
        // Health check
        this.app.get('/health', (req, res) => {
            res.json({
                status: 'healthy',
                timestamp: new Date().toISOString(),
                version: '1.0.0'
            });
        });

        // Single email validation
        this.app.post('/api/validate', async (req, res) => {
            try {
                const { email } = req.body;
                if (!email) {
                    return res.status(400).json({ error: 'Email is required' });
                }
                
                const result = await this.validator.validateEmail(email);
                res.json(result);
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        // Batch email validation
        this.app.post('/api/validate-batch', async (req, res) => {
            try {
                const { emails, options } = req.body;
                if (!Array.isArray(emails)) {
                    return res.status(400).json({ error: 'Emails array is required' });
                }
                
                const results = await this.validator.validateBatch(emails, options);
                res.json({
                    totalEmails: emails.length,
                    results,
                    summary: {
                        valid: results.filter(r => r.valid).length,
                        invalid: results.filter(r => !r.valid).length
                    }
                });
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        // Campaign validation
        this.app.post('/api/campaign/validate', async (req, res) => {
            try {
                const { emails, campaignConfig } = req.body;
                if (!Array.isArray(emails)) {
                    return res.status(400).json({ error: 'Emails array is required' });
                }
                
                const validation = await this.mcpIntegration.validateCampaignList(emails, campaignConfig);
                res.json(validation);
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        // SalesLink integration
        this.app.post('/api/saleslink/integrate', async (req, res) => {
            try {
                const { emailList, campaignConfig } = req.body;
                const result = await this.mcpIntegration.integrateWithSalesLink(emailList, campaignConfig);
                res.json(result);
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        // Monitoring dashboard
        this.app.get('/api/dashboard', async (req, res) => {
            try {
                const dashboardData = await this.mcpIntegration.getCampaignDashboard();
                res.json(dashboardData);
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        // Emergency controls
        this.app.post('/api/emergency/stop', async (req, res) => {
            try {
                const { reason } = req.body;
                const result = await this.mcpIntegration.emergencyStopValidation(reason);
                res.json(result);
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        this.app.post('/api/emergency/clear', async (req, res) => {
            try {
                const result = await this.mcpIntegration.clearEmergencyStop();
                res.json({ success: result });
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        // Webhook endpoints for bounce/complaint handling
        this.app.post('/webhook/bounces/:campaignId', async (req, res) => {
            try {
                const { campaignId } = req.params;
                await this.mcpIntegration.handleBouncesWebhook(campaignId, req.body);
                res.json({ success: true });
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        this.app.post('/webhook/complaints/:campaignId', async (req, res) => {
            try {
                const { campaignId } = req.params;
                await this.mcpIntegration.handleComplaintsWebhook(campaignId, req.body);
                res.json({ success: true });
                
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });
    }

    setupErrorHandling() {
        this.app.use((error, req, res, next) => {
            console.error('Unhandled error:', error);
            res.status(500).json({ 
                error: 'Internal server error',
                message: error.message 
            });
        });
    }

    async start() {
        try {
            this.app.listen(this.port, () => {
                console.log(`🚀 Email Validation MCP Server running on port ${this.port}`);
                console.log(`📊 Dashboard: http://localhost:${this.port}/api/dashboard`);
                console.log(`🔧 Health check: http://localhost:${this.port}/health`);
            });
            
        } catch (error) {
            console.error('Failed to start MCP server:', error);
            process.exit(1);
        }
    }
}

// Start server if this file is executed directly
if (require.main === module) {
    const server = new EmailValidationMCPServer();
    server.start();
}

module.exports = EmailValidationMCPServer;