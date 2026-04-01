#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import dotenv from 'dotenv'
import winston from 'winston'
import { SalesLinkAPIService } from './services/saleslink-api.js'
import { authTools, handleAuthTool } from './tools/auth.js'
import { leadsTools, handleLeadsTool } from './tools/leads.js'
import { campaignsTools, handleCampaignsTool } from './tools/campaigns.js'
import { templatesTools, handleTemplatesTool } from './tools/templates.js'
import { analyticsTools, handleAnalyticsTool } from './tools/analytics.js'

// Load environment variables
dotenv.config()

// Configure logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'saleslink-mcp-server' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ]
})

// Add file logging in production
if (process.env.NODE_ENV === 'production' && process.env.LOG_FILE_PATH) {
  logger.add(new winston.transports.File({
    filename: process.env.LOG_FILE_PATH,
    level: 'info'
  }))
}

// Validate required environment variables
const requiredEnvVars = ['SUPABASE_URL', 'SUPABASE_ANON_KEY']
const missingVars = requiredEnvVars.filter(varName => !process.env[varName])

if (missingVars.length > 0) {
  logger.error('Missing required environment variables:', { missingVars })
  process.exit(1)
}

// Initialize SalesLink API service
const apiService = new SalesLinkAPIService({
  supabase_url: process.env.SUPABASE_URL!,
  supabase_anon_key: process.env.SUPABASE_ANON_KEY!,
  supabase_service_key: process.env.SUPABASE_SERVICE_KEY
})

// Combine all tools
const allTools = [
  ...authTools,
  ...leadsTools,
  ...campaignsTools,
  ...templatesTools,
  ...analyticsTools
]

// Create MCP server
const server = new Server(
  {
    name: 'saleslink-mcp-server',
    version: '1.0.0'
  },
  {
    capabilities: {
      tools: {}
    }
  }
)

// List tools handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
  logger.info('Listing available tools', { toolCount: allTools.length })
  return {
    tools: allTools
  }
})

// Tool execution handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params
  
  logger.info('Executing tool', { 
    toolName: name, 
    hasArgs: !!args,
    sessionActive: !!apiService.getCurrentSession()
  })

  try {
    let result: any

    // Route to appropriate tool handler
    if (authTools.find(t => t.name === name)) {
      result = await handleAuthTool(name, args, apiService)
    } else if (leadsTools.find(t => t.name === name)) {
      result = await handleLeadsTool(name, args, apiService)
    } else if (campaignsTools.find(t => t.name === name)) {
      result = await handleCampaignsTool(name, args, apiService)
    } else if (templatesTools.find(t => t.name === name)) {
      result = await handleTemplatesTool(name, args, apiService)
    } else if (analyticsTools.find(t => t.name === name)) {
      result = await handleAnalyticsTool(name, args, apiService)
    } else {
      throw new Error(`Unknown tool: ${name}`)
    }

    logger.info('Tool execution completed', { 
      toolName: name, 
      success: result.success !== false
    })

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2)
        }
      ]
    }

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    
    logger.error('Tool execution failed', {
      toolName: name,
      error: errorMessage,
      stack: error instanceof Error ? error.stack : undefined
    })

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: false,
            error: errorMessage,
            code: 'TOOL_EXECUTION_ERROR',
            tool_name: name
          }, null, 2)
        }
      ],
      isError: true
    }
  }
})

// Error handling
server.onerror = (error) => {
  logger.error('Server error:', {
    error: error.message,
    stack: error.stack
  })
}

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception:', {
    error: error.message,
    stack: error.stack
  })
  process.exit(1)
})

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection:', {
    reason: reason instanceof Error ? reason.message : reason,
    stack: reason instanceof Error ? reason.stack : undefined
  })
})

// Graceful shutdown
process.on('SIGINT', () => {
  logger.info('Received SIGINT, shutting down gracefully...')
  
  // Logout from any active sessions
  if (apiService.getCurrentSession()) {
    apiService.logout()
    logger.info('Logged out from SalesLink session')
  }
  
  process.exit(0)
})

process.on('SIGTERM', () => {
  logger.info('Received SIGTERM, shutting down gracefully...')
  
  // Logout from any active sessions
  if (apiService.getCurrentSession()) {
    apiService.logout()
    logger.info('Logged out from SalesLink session')
  }
  
  process.exit(0)
})

// Start server
async function main() {
  logger.info('Starting SalesLink MCP Server...', {
    version: '1.0.0',
    toolsCount: allTools.length,
    environment: process.env.NODE_ENV || 'development'
  })

  // Create stdio transport
  const transport = new StdioServerTransport()
  
  // Connect server to transport
  await server.connect(transport)
  
  logger.info('SalesLink MCP Server started successfully', {
    transport: 'stdio',
    ready: true
  })

  // Log available tools
  logger.info('Available tools:', {
    auth_tools: authTools.map(t => t.name),
    leads_tools: leadsTools.map(t => t.name),
    campaigns_tools: campaignsTools.map(t => t.name),
    templates_tools: templatesTools.map(t => t.name),
    analytics_tools: analyticsTools.map(t => t.name)
  })

  // Performance monitoring
  setInterval(() => {
    const memUsage = process.memoryUsage()
    logger.debug('Memory usage:', {
      rss: Math.round(memUsage.rss / 1024 / 1024) + ' MB',
      heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024) + ' MB',
      heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024) + ' MB'
    })
  }, 60000) // Every minute

  // Rate limiting warning
  if (process.env.NODE_ENV === 'production') {
    logger.warn('Production mode: Ensure proper rate limiting and monitoring are in place')
  }
}

// Run server
if (require.main === module) {
  main().catch((error) => {
    logger.error('Failed to start server:', {
      error: error.message,
      stack: error.stack
    })
    process.exit(1)
  })
}

export { server, apiService }