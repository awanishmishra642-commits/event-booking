# One image serves the API and the built React app from the same origin.
# Railway builds it automatically (Dockerfile at the repo root); works on any container host.
FROM node:26-slim

# Prisma's migration engine needs OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies first, so this layer is cached until a package.json changes.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY e2e/package.json e2e/
# The root "prepare" script installs git hooks: not wanted (or possible) in an image.
RUN npm pkg delete scripts.prepare \
  && npm ci --workspace apps/api --workspace apps/web

COPY . .
RUN npm run db:generate -w apps/api \
  && npm run build -w apps/api \
  && npm run build -w apps/web

ENV NODE_ENV=production \
  WEB_DIST_DIR=/app/apps/web/dist
WORKDIR /app/apps/api

# On every start: apply pending migrations, make sure the admin account exists
# (idempotent, skipped if ADMIN_EMAIL/ADMIN_PASSWORD are not set), then serve.
# The host provides PORT.
CMD ["sh", "-c", "npx prisma migrate deploy && if [ -n \"$ADMIN_EMAIL\" ] && [ -n \"$ADMIN_PASSWORD\" ]; then npx tsx prisma/seed.ts; fi && exec node dist/server.js"]
