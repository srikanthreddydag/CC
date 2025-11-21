# Azure SQL MCP Server - Docker Image
FROM node:18-alpine

# Install dependencies for building native modules
RUN apk add --no-cache python3 make g++

# Create app directory
WORKDIR /usr/src/app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY src ./src

# Build TypeScript
RUN npm run build

# Create logs directory
RUN mkdir -p logs

# Expose health check endpoint (if implemented)
# EXPOSE 3000

# Set environment variables
ENV NODE_ENV=production \
    LOG_LEVEL=info \
    LOG_FILE_PATH=/usr/src/app/logs/azure-sql-mcp.log

# Run the server
CMD ["node", "dist/index.js"]
