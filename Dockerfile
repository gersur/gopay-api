# syntax=docker/dockerfile:1

FROM node:26-alpine

ENV NODE_ENV=production \
    PORT=3000

WORKDIR /app

# Dependency layer: only re-runs when the manifest or lockfile changes.
# The BuildKit cache mount keeps npm's cache out of the image layers.
# --ignore-scripts is safe here: the only package in the tree with an install
# script is fsevents (optional, macOS only).
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts

# Application files, owned by the runtime user from the start.
COPY --chown=node:node . .

# SESSION_FILE lives here. docker-compose.yml bind-mounts ./data over it, and a
# bind mount keeps the host directory's ownership, so ./data must be chowned to
# uid 1000. This keeps the in-image path owned by `node` for bare `docker run`.
RUN mkdir -p /app/data && chown node:node /app/data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
