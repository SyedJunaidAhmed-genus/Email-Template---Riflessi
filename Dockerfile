FROM node:22-alpine
RUN apk add --no-cache openssl

EXPOSE 3000

WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages ./packages
COPY extensions ./extensions

RUN npm ci && npm cache clean --force

COPY . .

ENV EMBED_BUILD_ID=prod
RUN npm run build

ENV NODE_ENV=production
CMD ["npm", "run", "docker-start"]
