FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/platform.db
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force && mkdir -p /data && chown node:node /data
COPY --chown=node:node . .
USER node
EXPOSE 3000
CMD ["node", "server.js"]
