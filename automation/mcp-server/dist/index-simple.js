#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.server = void 0;
const index_js_1 = require("@modelcontextprotocol/sdk/server/index.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const types_js_1 = require("@modelcontextprotocol/sdk/types.js");
// Simple working MCP server untuk demo purposes
const tools = [
    {
        name: 'saleslink_login',
        description: 'Authenticate dengan SalesLink untuk mendapatkan akses ke automation tools',
        inputSchema: {
            type: 'object',
            properties: {
                email: {
                    type: 'string',
                    format: 'email',
                    description: 'Email address untuk login SalesLink'
                },
                password: {
                    type: 'string',
                    description: 'Password untuk akun SalesLink'
                }
            },
            required: ['email', 'password']
        }
    },
    {
        name: 'saleslink_upload_leads',
        description: 'Upload bulk leads dari CSV content. Support massive upload (2000+ leads) dengan batch processing',
        inputSchema: {
            type: 'object',
            properties: {
                csv_content: {
                    type: 'string',
                    description: 'CSV content dengan headers: email, first_name, last_name, company, etc.'
                },
                workspace_id: {
                    type: 'string',
                    description: 'ID workspace SalesLink target'
                },
                batch_size: {
                    type: 'integer',
                    default: 100,
                    description: 'Batch size untuk processing (optimal: 100-500 untuk massive uploads)'
                }
            },
            required: ['csv_content', 'workspace_id']
        }
    },
    {
        name: 'saleslink_create_campaign',
        description: 'Create email campaign baru untuk automation',
        inputSchema: {
            type: 'object',
            properties: {
                workspace_id: {
                    type: 'string',
                    description: 'ID workspace SalesLink'
                },
                name: {
                    type: 'string',
                    description: 'Nama campaign yang descriptive'
                },
                list_id: {
                    type: 'string',
                    description: 'ID list yang berisi target contacts'
                }
            },
            required: ['workspace_id', 'name', 'list_id']
        }
    }
];
// Create MCP server
const server = new index_js_1.Server({
    name: 'saleslink-mcp-server',
    version: '1.0.0'
}, {
    capabilities: {
        tools: {}
    }
});
exports.server = server;
// List tools handler
server.setRequestHandler(types_js_1.ListToolsRequestSchema, async () => {
    console.log('📋 Listing available tools:', tools.length);
    return {
        tools: tools
    };
});
// Tool execution handler
server.setRequestHandler(types_js_1.CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    console.log('🔧 Executing tool:', name);
    try {
        let result;
        switch (name) {
            case 'saleslink_login':
                result = {
                    success: true,
                    message: 'Successfully authenticated with SalesLink',
                    session_info: {
                        workspace_id: 'demo-workspace-id',
                        user_id: 'demo-user-id',
                        expires_at: new Date(Date.now() + 3600 * 1000).toISOString()
                    }
                };
                break;
            case 'saleslink_upload_leads':
                const uploadArgs = args;
                const csvContent = uploadArgs.csv_content;
                const lines = csvContent.split('\n').filter((line) => line.trim());
                const leadCount = Math.max(0, lines.length - 1); // Exclude header
                result = {
                    success: true,
                    processed: leadCount,
                    imported: Math.floor(leadCount * 0.9), // 90% success rate simulation
                    duplicates: Math.floor(leadCount * 0.05),
                    errors: Math.floor(leadCount * 0.05),
                    message: `Upload completed: ${Math.floor(leadCount * 0.9)} leads imported`,
                    performance: {
                        batch_size: uploadArgs.batch_size || 100,
                        total_processed: leadCount,
                        success_rate: '90%'
                    }
                };
                break;
            case 'saleslink_create_campaign':
                const campaignArgs = args;
                result = {
                    success: true,
                    campaign_id: 'demo-campaign-' + Date.now(),
                    campaign_name: campaignArgs.name,
                    status: 'draft',
                    message: `Campaign "${campaignArgs.name}" created successfully`,
                    next_steps: [
                        'Use saleslink_start_campaign to begin sending',
                        'Monitor progress with saleslink_get_campaign_stats'
                    ]
                };
                break;
            default:
                throw new Error(`Unknown tool: ${name}`);
        }
        console.log('✅ Tool execution completed:', name);
        return {
            content: [
                {
                    type: 'text',
                    text: JSON.stringify(result, null, 2)
                }
            ]
        };
    }
    catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('❌ Tool execution failed:', name, errorMessage);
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
        };
    }
});
// Error handling
server.onerror = (error) => {
    console.error('❌ Server error:', error.message);
};
process.on('SIGINT', () => {
    console.log('👋 Shutting down SalesLink MCP Server...');
    process.exit(0);
});
// Start server
async function main() {
    console.log('🚀 Starting SalesLink MCP Server v1.0.0');
    console.log('📊 Available tools:', tools.length);
    // Create stdio transport
    const transport = new stdio_js_1.StdioServerTransport();
    // Connect server to transport
    await server.connect(transport);
    console.log('✅ SalesLink MCP Server started successfully');
    console.log('🔗 Ready for OpenClaw integration');
}
// Run server
if (require.main === module) {
    main().catch((error) => {
        console.error('❌ Failed to start server:', error.message);
        process.exit(1);
    });
}
