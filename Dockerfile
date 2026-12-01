FROM node:22-alpine AS assets

WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY scripts/*.mjs scripts/
COPY public public
RUN node scripts/build-artifacts.mjs public /srv

FROM caddy:2-alpine

COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=assets /srv /srv
