# ---- Production dependencies ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
COPY shared/package.json shared/
RUN npm ci --omit=dev --ignore-scripts

# ---- Build all ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
COPY shared/package.json shared/
RUN npm ci --ignore-scripts
COPY shared/ shared/
COPY server/ server/
COPY client/ client/
RUN cd server && npm run build
RUN cd client && npm run build

# ---- Runtime ----
FROM node:22-alpine
WORKDIR /app

# Install SSH client (required for SSH tunnel connections)
RUN apk add --no-cache openssh-client

# Copy production dependencies
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/package.json ./

# Copy built artifacts
COPY --from=build /app/server/dist ./dist
COPY --from=build /app/client/dist ./public

# Create data directory for SQLite database
RUN mkdir -p /app/data

ENV NODE_ENV=production
EXPOSE 5003

# Data persistence for SQLite
VOLUME [ "/app/data" ]

HEALTHCHECK --interval=30s --timeout=3s \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5003/ || exit 1

CMD ["node", "--enable-source-maps", "dist/index.js"]
