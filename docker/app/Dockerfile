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

RUN mkdir -p /app /codex && \
    chown node:node /app /codex

USER node

ENV PATH="/home/node/.local/bin:${PATH}"

ENV CODEX_HOME=/codex

RUN curl -fsSL https://chatgpt.com/codex/install.sh | \
    CODEX_NON_INTERACTIVE=1 sh

WORKDIR /app

RUN codex --version
