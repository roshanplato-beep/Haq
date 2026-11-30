# syntax=docker/dockerfile:1
# Multi-stage build on the current Node LTS (Node 26 "Lithium"), using Next.js standalone output.

FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:26-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:26-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN addgroup -S haq && adduser -S haq -G haq
COPY --from=build --chown=haq:haq /app/.next/standalone ./
COPY --from=build --chown=haq:haq /app/.next/static ./.next/static
COPY --from=build --chown=haq:haq /app/public ./public
USER haq
EXPOSE 3000
CMD ["node", "server.js"]
