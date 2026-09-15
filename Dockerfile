# Tracks current Node LTS (24.21.0 today). Patch and future LTS tags update without a pin.
FROM node:lts-alpine AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/schema/package.json packages/schema/
COPY packages/renderer/package.json packages/renderer/
COPY packages/editor-ui/package.json packages/editor-ui/
COPY packages/games/package.json packages/games/
COPY extensions/popup-embed/package.json extensions/popup-embed/

# Workspace manifests only. Copying package source here would reinstall
# 790 packages on every editor/embed change (~4 minutes on Fly).
FROM manifests AS deps
RUN apk add --no-cache openssl
RUN npm ci

FROM deps AS build
COPY . .
ENV EMBED_BUILD_ID=prod
ENV NODE_ENV=production
RUN npm run build

FROM manifests
RUN apk add --no-cache openssl
ENV NODE_ENV=production
ENV PORT=3000
ENV EMBED_BUILD_ID=prod
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/build ./build
EXPOSE 3000
CMD ["npm", "run", "docker-start"]
