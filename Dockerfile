# Multi-stage build for Node.js application
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package.json package-lock.json* ./
COPY prisma ./prisma/
RUN npm ci && npm cache clean --force

# Development image
FROM base AS development
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma Client
RUN npx prisma generate

# Create non-root user for security (development)
RUN addgroup -g 1001 -S nodejs
RUN adduser -S oauth -u 1001

# Set proper permissions for keys directory
RUN chown -R oauth:nodejs /app/keys
RUN chmod 600 /app/keys/private.pem
RUN chmod 644 /app/keys/public.pem

USER oauth

EXPOSE 3000

CMD ["npm", "run", "dev"]

# Production image
FROM base AS production
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma Client
RUN npx prisma generate

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs
RUN adduser -S oauth -u 1001

# Set proper permissions for keys directory
RUN chown -R oauth:nodejs /app/keys
RUN chmod 600 /app/keys/private.pem
RUN chmod 644 /app/keys/public.pem

USER oauth

EXPOSE 3000

CMD ["npm", "start"]