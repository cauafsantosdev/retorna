FROM node:24-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS manager
RUN npm install --global pnpm@10.34.9

FROM manager AS checks
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .

FROM checks AS build
ARG INTERNAL_API_URL=http://backend:8000
RUN INTERNAL_API_URL="$INTERNAL_API_URL" pnpm build

FROM mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579 AS e2e
WORKDIR /app
COPY --from=checks /app/node_modules ./node_modules
COPY playwright.config.ts .
COPY tests tests
USER pwuser
CMD ["node_modules/.bin/playwright", "test"]

FROM base AS runtime
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --chown=node:node --from=build /app/.next/standalone ./
COPY --chown=node:node --from=build /app/.next/static ./.next/static
USER node
HEALTHCHECK --interval=5s --timeout=4s --retries=12 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "server.js"]
