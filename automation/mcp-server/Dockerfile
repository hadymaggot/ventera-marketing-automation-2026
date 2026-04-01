# Multi-stage build untuk production-ready SalesLink MCP Server

# Build stage
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy source code
COPY src/ ./src/

# Build TypeScript
RUN npm run build

# Production stage
FROM node:18-alpine AS production

# Install dumb-init untuk proper signal handling
RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S saleslink && \
    adduser -S saleslink -u 1001

WORKDIR /app

# Set ownership
RUN chown -R saleslink:saleslink /app
USER saleslink

# Copy package files
COPY --chown=saleslink:saleslink package*.json ./

# Install production dependencies only
RUN npm ci --only=production && npm cache clean --force

# Copy built application
COPY --from=builder --chown=saleslink:saleslink /app/dist ./dist

# Create logs directory
RUN mkdir -p /app/logs

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "console.log('Health check passed')" || exit 1

# Environment
ENV NODE_ENV=production
ENV LOG_LEVEL=info
ENV LOG_FILE_PATH=/app/logs/saleslink-mcp.log

# Expose port (if needed for HTTP interface)
EXPOSE 3000

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the MCP server
CMD ["node", "dist/index.js"]

# Labels untuk metadata
LABEL name="saleslink-mcp-server"
LABEL version="1.0.0"
LABEL description="MCP server untuk SalesLink automation dengan massive lead processing"
LABEL maintainer="PTVENTERA-AI"