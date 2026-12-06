FROM mcr.microsoft.com/playwright:v1.65.2-noble

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

RUN npm run build && npm prune --omit=dev && mkdir -p /app/data

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000
ENV DATABASE_PATH=/app/data/silentguard.db

EXPOSE 4000

CMD ["node", "dist/server.js"]
