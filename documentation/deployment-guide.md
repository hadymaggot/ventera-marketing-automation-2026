# Deployment Guide - Ventera Marketing Automation 2026

## Quick Start

### 1. Clone Repository
```bash
git clone https://github.com/hadymaggot/ventera-marketing-automation-2026.git
cd ventera-marketing-automation-2026
```

### 2. Setup Email Validation Service
```bash
cd email-templates/email-validation
npm install
cp .env.example .env
# Edit .env with your API keys
npm start
```

### 3. Setup MCP Server
```bash
cd automation/mcp-server
npm install
npm run build
npm run start
```

### 4. Setup SalesLink Integration
```bash
cd automation/saleslink-integration
pip install -r requirements.txt
cp config.example.json config.json
# Edit config.json with your SalesLink credentials
python saleslink_integration.py
```

## Detailed Deployment Steps

### Environment Setup

#### Email Validation Service
1. Install Node.js dependencies
2. Configure environment variables:
   - `EMAIL_VALIDATION_API_KEY`
   - `DATABASE_URL`
   - `REDIS_URL` (for caching)

#### MCP Server Setup
1. Build TypeScript project
2. Configure MCP server settings
3. Start server on designated port (default: 3001)

#### SalesLink Integration
1. Install Python requirements
2. Configure API credentials
3. Test connection to SalesLink platform

### Database Migration

#### Import Prospect Data
```bash
# Extract VENTERA_MEGA_DATABASE.zip
unzip research/VENTERA_MEGA_DATABASE.zip

# Import to your database
python scripts/import_prospects.py
```

#### Shopee Communities Data
```bash
# Import CSV data
python scripts/import_shopee_communities.py research/shopee-seller-communities.csv
```

### Production Deployment

#### Using Docker (Recommended)
```bash
# Build all services
docker-compose build

# Start services
docker-compose up -d

# Check status
docker-compose ps
```

#### Manual Deployment
1. Setup reverse proxy (Nginx/Apache)
2. Configure SSL certificates
3. Setup process manager (PM2/Supervisor)
4. Configure monitoring (Grafana/Prometheus)

### Configuration Files

#### Email Validation (.env)
```bash
EMAIL_VALIDATION_API_KEY=your_api_key_here
DATABASE_URL=postgresql://user:pass@localhost/ventera_db
REDIS_URL=redis://localhost:6379
PORT=3000
NODE_ENV=production
```

#### SalesLink Integration (config.json)
```json
{
  "saleslink": {
    "api_token": "your_token_here",
    "base_url": "https://saleslink.ventera.ai",
    "timeout": 30
  },
  "database": {
    "host": "localhost",
    "port": 5432,
    "database": "ventera_prospects",
    "username": "ventera_user",
    "password": "your_password"
  }
}
```

## Testing Deployment

### Health Checks
```bash
# Email validation service
curl http://localhost:3000/health

# MCP server
curl http://localhost:3001/health

# SalesLink integration
python -c "from saleslink_integration import test_connection; test_connection()"
```

### Load Testing
```bash
# Test email validation performance
npm run test:load

# Test SalesLink integration
python scripts/test_saleslink_load.py
```

## Monitoring Setup

### Application Monitoring
- Setup New Relic APM
- Configure error tracking with Sentry
- Setup uptime monitoring with Pingdom

### Infrastructure Monitoring
- CPU, Memory, Disk usage
- Database performance metrics
- API response times
- Error rates and logs

## Backup & Recovery

### Database Backups
```bash
# Daily automated backups
0 2 * * * /usr/local/bin/backup_ventera_db.sh

# Manual backup
pg_dump ventera_prospects > backup_$(date +%Y%m%d).sql
```

### File System Backups
- Backup configuration files daily
- Backup application logs weekly
- Backup uploaded files to cloud storage

## Troubleshooting

### Common Issues

#### Email Validation Service Not Starting
1. Check Node.js version (requires 18+)
2. Verify environment variables
3. Check port availability
4. Review application logs

#### SalesLink Integration Errors
1. Verify API credentials
2. Check network connectivity
3. Review API rate limits
4. Check database connections

#### Performance Issues
1. Monitor database query performance
2. Check Redis cache hit rates
3. Review API response times
4. Analyze server resource usage

### Support Contacts

- Technical Issues: dev@ventera.ai
- SalesLink Integration: saleslink@ventera.ai  
- General Support: support@ventera.ai

## Maintenance Schedule

- **Daily**: Health checks and monitoring review
- **Weekly**: Performance metrics analysis
- **Monthly**: Database optimization and backup verification
- **Quarterly**: Security updates and dependency upgrades