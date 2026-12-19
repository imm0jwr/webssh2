FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /opt

# Pin the upstream WebSSH2 source to a release tag.
ARG WEBSSH2_REF=webssh2-server-v6.4.3
RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates python3 make g++ \
    && rm -rf /var/lib/apt/lists/* \
    && git clone --depth 1 --branch "${WEBSSH2_REF}" https://github.com/billchurch/webssh2.git /opt/webssh2 \
    && cd /opt/webssh2 \
    && npm ci --include=dev \
    && npm run build \
    && npm prune --omit=dev

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.mjs ./

ENV WEBSSH2_LISTEN_IP=127.0.0.1 \
    WEBSSH2_LISTEN_PORT=2222 \
    WEBSSH2_SSH_HOSTKEY_ENABLED=true \
    WEBSSH2_SSH_HOSTKEY_MODE=client \
    WEBSSH2_SSH_HOSTKEY_UNKNOWN_ACTION=prompt \
    WEBSSH2_AUTH_ALLOWED=password,publickey,keyboard-interactive \
    WEBSSH2_HTTP_TRUST_PROXY=true

EXPOSE 8080
CMD ["node", "server.mjs"]
