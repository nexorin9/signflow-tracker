# ===========================================
# Stage 1: Build Frontend
# ===========================================
FROM node:20-alpine AS frontend-builder

WORKDIR /app

# Copy package files
COPY package.json ./
COPY package-lock.json* ./

# Install dependencies
RUN npm ci

# Copy frontend source
COPY src/web/ ./src/web/
COPY tsconfig.json ./

# Build frontend
RUN npm run build:web

# ===========================================
# Stage 2: Backend
# ===========================================
FROM node:20-alpine AS backend

WORKDIR /app

# Copy package files
COPY package.json ./
COPY package-lock.json* ./

# Install production dependencies only
RUN npm ci --omit=dev && npm cache clean --force

# Copy backend source
COPY src/server/ ./src/server/
COPY src/cli/ ./src/cli/
COPY src/shared/ ./src/shared/
COPY tsconfig.json ./

# Copy data directory for initial seed data
COPY data/ ./data/

# Build TypeScript
RUN npm run build

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && adduser -S nodeapp -u 1001
USER nodeapp

# Default port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

# Start command
CMD ["node", "dist/server/index.js"]