# The video worker with FFmpeg and the speech model. Build from the repository root:
#   docker build -f worker/Dockerfile .
FROM node:22-bookworm-slim AS node

FROM ubuntu:24.04
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates ffmpeg \
  && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm

WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/
COPY worker/package.json worker/
COPY web/package.json web/
COPY tests/package.json tests/
RUN npm ci --omit=dev -w shared -w worker

# Its own layer, so changing the code doesn't download the model again.
COPY worker/scripts worker/scripts
RUN node worker/scripts/setup-transcription.mjs

COPY shared shared
COPY worker worker
RUN useradd --create-home worker
USER worker
WORKDIR /app/worker
ENV NODE_ENV=production
# Node runs directly, not through npm, so it gets the stop signal and can finish cleanly.
CMD ["node", "--import", "tsx", "src/main.ts"]
