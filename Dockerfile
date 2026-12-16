ARG NODE_BASE
FROM ${NODE_BASE}
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/root
COPY root/ ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
WORKDIR /opt/api
COPY api/ ./
RUN npm ci --no-audit --no-fund && npx --no-install prisma generate && npm cache clean --force
WORKDIR /opt/web
COPY web/ ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
WORKDIR /opt/blackbox
COPY blackbox/ ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
RUN mkdir -p /workspace/api /workspace/web /workspace/blackbox /harness && \
    ln -s /opt/root/node_modules /workspace/node_modules && \
    ln -s /opt/root/node_modules /harness/node_modules && \
    ln -s /opt/api/node_modules /workspace/api/node_modules && \
    ln -s /opt/web/node_modules /workspace/web/node_modules && \
    ln -s /opt/blackbox/node_modules /workspace/blackbox/node_modules
WORKDIR /workspace
