# Production Multi-Stage Dockerfile for NMU ERP (Railway + On-Premise Docker)
FROM node:20-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl libc6-compat

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV DATABASE_URL="mysql://build:build@localhost:3306/build"
RUN node prisma/prepare-pg-client.mjs \
  && npx prisma generate --schema=prisma/schema.pg-migrator.prisma \
  && npx prisma generate \
  && npm run build

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next-build ./.next-build
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/src/data ./src/data

RUN mkdir -p /app/.uploads && chown -R node:node /app/.uploads
USER node

EXPOSE 3000
CMD ["sh", "-c", "npx prisma db push --skip-generate --accept-data-loss && npx tsx prisma/migrate-pg-to-mysql.ts && npx tsx prisma/seed-if-empty.ts && npx next start -H 0.0.0.0 -p ${PORT:-3000}"]
