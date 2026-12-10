# Multi-stage Dockerfile for Scout (Next.js 16 + Drizzle + pnpm)
# Output: standalone Next.js image (~150MB)

# ──────────────────────────────────────────────────────────────────────────────
# Stage 1: Install dependencies (with cache)
# ──────────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app

# Enable pnpm
RUN corepack enable pnpm

# Copy only package files for dependency caching
COPY package.json pnpm-lock.yaml ./

# Approve builds for packages with native dependencies
RUN pnpm approve-builds cloudflared esbuild

# Install dependencies
RUN pnpm install --frozen-lockfile --prod=false

# ──────────────────────────────────────────────────────────────────────────────
# Stage 2: Build application
# ──────────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

RUN corepack enable pnpm

# Copy dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Ensure pnpm is available in builder
RUN corepack enable pnpm && pnpm --version

# Build Next.js with standalone output (lint runs separately in CI)
RUN pnpm next build

# Copy drizzle config for migrations in runner
RUN cp drizzle.config.ts .next/standalone/drizzle.config.ts

# ──────────────────────────────────────────────────────────────────────────────
# Stage 3: Production runner (minimal)
# ──────────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Install pnpm for migrations
RUN corepack enable pnpm

# Create non-root user
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

# Copy standalone output from builder
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Copy node_modules for any runtime dependencies (sharp, etc.)
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules

# Switch to non-root user
USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

CMD ["node", "server.js"]