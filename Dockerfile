FROM node:22.24.0-bookworm-slim
WORKDIR /srv
COPY package*.json ./
RUN npm ci --omit=dev
COPY server/ server/
COPY public/ public/
USER node
CMD ["node","server/index.js"]
