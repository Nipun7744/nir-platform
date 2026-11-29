# Build from the repository root:  docker build -f apps/web/Dockerfile -t nir-web .
FROM node:20-bookworm-slim AS base
WORKDIR /repo

# ---- deps ----
FROM base AS deps
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm install --workspaces --include-workspace-root --no-audit --no-fund

# ---- build ----
FROM base AS build
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Public origin of the site (e.g. https://dev.challenge.gov.bd): makes og:url / og:image absolute for
# social link previews. Baked in at build time for statically rendered pages (src/lib/seo.ts).
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
# rewrites() is evaluated at build time, so the internal proxy target must be a build arg too
ARG API_INTERNAL_URL
ENV API_INTERNAL_URL=$API_INTERNAL_URL
COPY --from=deps /repo/node_modules ./node_modules
#COPY --from=deps /repo/apps/web/node_modules ./apps/web/node_modules
#COPY --from=deps /repo/packages/shared/node_modules ./packages/shared/node_modules
COPY package.json package-lock.json* ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build --workspace=packages/shared
RUN npm run build --workspace=apps/web

# ---- runtime: Next.js standalone server ----
FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
# Also needed at runtime (2026-11-29): server-side link-preview metadata and /share-image.jpg read
# the API directly. Without it they fall back to the public URL, which loops through Cloudflare (403).
ARG API_INTERNAL_URL
ENV API_INTERNAL_URL=$API_INTERNAL_URL
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/public ./apps/web/public
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static

EXPOSE 3000
CMD ["node", "apps/web/server.js"]
