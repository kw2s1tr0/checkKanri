FROM node:26-slim

RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    unzip \
    procps \
    postgresql-client \
    git && \
    psql --version && \
    rm -rf /var/lib/apt/lists/*

RUN npm install --global pnpm

RUN mkdir -p /app && \
    chown node:node /app

USER node

WORKDIR /app
