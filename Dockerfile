
# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=24

# =========================================
# BASE
# =========================================
FROM node:${NODE_VERSION}-bookworm-slim AS base

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       ca-certificates \
       openssl \
    && rm -rf /var/lib/apt/lists/*


# =========================================
# DEPENDÊNCIAS DE DESENVOLVIMENTO
# =========================================
FROM base AS deps

COPY package*.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund


# =========================================
# BUILD DA APLICAÇÃO
# =========================================
FROM deps AS build

COPY --chown=node:node . .

# O diretório /app foi criado como root.
# Precisamos permitir escrita ao usuário node.
RUN chown node:node /app

USER node

# Gera o Prisma Client
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public" \
    npm run db:generate

# Compila o NestJS
RUN npm run build


# =========================================
# MIGRATIONS
# =========================================
FROM deps AS migrate

COPY --chown=node:node . .

# Garante que o usuário node possa trabalhar em /app.
RUN chown node:node /app

ENV NODE_ENV=production \
    NPM_CONFIG_CACHE=/tmp/.npm

USER node

CMD ["npm", "run", "db:migrate:deploy"]


# =========================================
# DEPENDÊNCIAS DE PRODUÇÃO
# =========================================
FROM base AS prod-deps

ENV NODE_ENV=production

COPY package*.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund


# =========================================
# EXECUÇÃO DA API
# =========================================
FROM base AS runner

ENV NODE_ENV=production \
    PORT=3000

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules

COPY --from=build --chown=node:node /app/dist ./dist

COPY --from=build --chown=node:node /app/package.json ./package.json

USER node

EXPOSE 3000

CMD ["npm", "run", "start:prod"]
