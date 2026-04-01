# SalesLink MCP Server

Production-ready MCP server untuk SalesLink automation dengan massive lead processing capability. Built untuk handle 2000+ leads upload dan email campaign automation.

## 🚀 Features

### Core Capabilities
- **Massive Lead Upload**: Bulk import 2000+ leads dari CSV dengan batch processing
- **Email Campaign Automation**: Create, schedule, dan monitor email campaigns
- **Template Management**: Dynamic email templates dengan variable substitution
- **Real-time Analytics**: Comprehensive performance tracking dan insights
- **Production Ready**: Docker containerization, logging, monitoring

### MCP Tools Available

#### Authentication
- `saleslink_login` - Authenticate dengan SalesLink
- `saleslink_logout` - Logout dan clear session
- `saleslink_get_session` - Check session status

#### Lead Management
- `saleslink_upload_leads` - Bulk upload leads dari CSV/JSON (supports 2000+ leads)
- `saleslink_validate_csv` - Validate CSV structure sebelum upload
- `saleslink_get_csv_template` - Generate template CSV

#### Campaign Management
- `saleslink_create_campaign` - Create email campaign
- `saleslink_schedule_campaign` - Schedule campaign untuk delayed start
- `saleslink_start_campaign` - Start campaign immediately
- `saleslink_pause_campaign` - Pause active campaign
- `saleslink_get_campaign_status` - Check campaign progress
- `saleslink_list_campaigns` - List campaigns dengan filtering

#### Template Management
- `saleslink_create_template` - Create email template dengan variables
- `saleslink_list_templates` - List available templates
- `saleslink_get_template` - Get template details
- `saleslink_update_template` - Update existing template
- `saleslink_delete_template` - Delete template
- `saleslink_preview_template` - Preview template dengan sample data

#### Analytics & Performance
- `saleslink_get_campaign_stats` - Detailed campaign statistics
- `saleslink_get_email_performance` - Overall email performance metrics
- `saleslink_get_sender_performance` - Sender account performance
- `saleslink_get_list_performance` - Contact list performance
- `saleslink_get_engagement_trends` - Engagement trends over time
- `saleslink_get_real_time_stats` - Real-time campaign monitoring

## 📦 Installation

### Prerequisites
- Node.js 18+
- Docker & Docker Compose (recommended)
- SalesLink Supabase credentials

### Quick Start

1. **Clone repository**
```bash
git clone <repository-url>
cd mcp-server
```

2. **Environment setup**
```bash
cp .env.example .env
# Edit .env dengan credentials Supabase
```

3. **Install dependencies**
```bash
npm install
```

4. **Development run**
```bash
npm run dev
```

5. **Production build**
```bash
npm run build
npm start
```

### Docker Deployment (Recommended)

1. **Build dan run dengan Docker Compose**
```bash
docker-compose up -d
```

2. **Check logs**
```bash
docker-compose logs -f saleslink-mcp
```

3. **Health check**
```bash
docker-compose exec saleslink-mcp node -e "console.log('Health check passed')"
```

## ⚙️ Configuration

### Environment Variables

```bash
# Required - Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_KEY=your-service-role-key

# Optional - Server Configuration
NODE_ENV=production
LOG_LEVEL=info
LOG_FILE_PATH=./logs/saleslink-mcp.log

# Optional - Performance Tuning
DEFAULT_BATCH_SIZE=100
MAX_BATCH_SIZE=1000
PROCESSING_DELAY_MS=100
```

### Batch Processing Optimization

Untuk massive uploads (2000+ leads):
- Default batch size: 100 (optimal balance)
- Max batch size: 1000 (untuk very fast networks)
- Processing delay: 100ms (prevent database overload)

Adjust berdasarkan:
- Database performance
- Network latency
- Memory constraints

## 🔧 Usage Examples

### 1. Authentication
```bash
# Login to SalesLink
saleslink_login {
  "email": "user@company.com",
  "password": "password",
  "workspace_slug": "my-workspace"
}
```

### 2. Massive Lead Upload
```bash
# Upload 2000+ leads dari CSV
saleslink_upload_leads {
  "input": "email,first_name,last_name,company\njohn@example.com,John,Doe,Tech Corp\n...",
  "workspace_id": "workspace-uuid",
  "batch_size": 200,
  "skip_duplicates": true
}
```

### 3. Campaign Creation & Automation
```bash
# Create campaign
saleslink_create_campaign {
  "workspace_id": "workspace-uuid",
  "name": "Q1 Outreach Campaign",
  "list_id": "list-uuid",
  "sender_account_ids": ["sender-uuid"],
  "throttle_per_hour": 100,
  "scheduled_start": "2024-04-15T09:00:00Z"
}

# Monitor progress
saleslink_get_campaign_stats {
  "campaign_id": "campaign-uuid"
}
```

### 4. Template Management
```bash
# Create dynamic template
saleslink_create_template {
  "workspace_id": "workspace-uuid",
  "name": "Personalized Outreach",
  "subject": "Hi {{first_name}}, let's connect!",
  "body_text": "Hi {{first_name}},\n\nI noticed {{company}} is expanding. Let's discuss how we can help.\n\nBest,\nSales Team",
  "variables": ["first_name", "company"]
}
```

## 📊 Performance & Monitoring

### Metrics Tracked
- **Upload Performance**: Leads per second, batch completion time
- **Campaign Metrics**: Send rates, deliverability, engagement
- **System Health**: Memory usage, error rates, response times

### Real-time Monitoring
```bash
# Get real-time stats
saleslink_get_real_time_stats {
  "workspace_id": "workspace-uuid"
}

# Monitor engagement trends
saleslink_get_engagement_trends {
  "workspace_id": "workspace-uuid",
  "granularity": "day",
  "period_days": 30
}
```

### Logs & Debugging
- Structured JSON logging
- Configurable log levels
- File rotation in production
- Error tracking dengan stack traces

## 🔒 Security & Production

### Security Features
- Environment variable protection
- Session management
- Rate limiting ready
- Input validation dengan Zod
- SQL injection prevention

### Production Checklist
- [ ] Set `NODE_ENV=production`
- [ ] Configure proper logging
- [ ] Set resource limits
- [ ] Enable monitoring
- [ ] Backup strategy
- [ ] SSL/TLS configuration
- [ ] Rate limiting implementation
- [ ] Error alerting

### Resource Requirements

**Minimum** (Development):
- CPU: 0.25 cores
- Memory: 256MB
- Storage: 1GB

**Recommended** (Production):
- CPU: 0.5 cores
- Memory: 512MB
- Storage: 5GB (for logs)

## 🚨 Error Handling

### Common Issues & Solutions

1. **Upload Timeout**
```bash
# Reduce batch size
"batch_size": 50
```

2. **Rate Limiting**
```bash
# Increase processing delay
"processing_delay_ms": 200
```

3. **Memory Issues**
```bash
# Use streaming untuk very large files
# Monitor memory usage in logs
```

### Error Codes
- `AUTH_ERROR` - Authentication failed
- `UPLOAD_ERROR` - Lead upload failed
- `CREATE_CAMPAIGN_ERROR` - Campaign creation failed
- `TEMPLATE_ERROR` - Template operation failed
- `PERFORMANCE_ERROR` - Analytics retrieval failed

## 🔄 Integration

### OpenClaw Integration
```bash
# Add to OpenClaw MCP config
"saleslink-mcp-server": {
  "command": "node",
  "args": ["/path/to/mcp-server/dist/index.js"],
  "env": {
    "SUPABASE_URL": "...",
    "SUPABASE_ANON_KEY": "..."
  }
}
```

### API Compatibility
- Compatible dengan SalesLink Supabase schema
- Support untuk existing email infrastructure
- Backward compatible dengan existing campaigns

## 📈 Roadmap

### Version 1.1
- [ ] Webhook support untuk real-time events
- [ ] Advanced segmentation tools
- [ ] A/B testing automation
- [ ] Enhanced analytics dashboard

### Version 1.2
- [ ] Multi-workspace management
- [ ] Advanced personalization engine
- [ ] Integration dengan external CRMs
- [ ] Machine learning insights

## 🤝 Contributing

1. Fork repository
2. Create feature branch
3. Implement changes dengan tests
4. Submit pull request

### Development Setup
```bash
npm install
npm run dev
npm test
```

## 📄 License

MIT License - See LICENSE file for details.

## 📞 Support

- GitHub Issues: Report bugs dan feature requests
- Documentation: Comprehensive API documentation
- Community: Join discussions

---

**Ready untuk massive SalesLink automation!** 🚀

Built dengan ❤️ untuk Ventera AI automation needs.