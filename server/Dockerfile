FROM node:20-slim

WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
RUN npx prisma generate
COPY . .

EXPOSE 3000
CMD ["npx", "tsx", "src/index.ts"]
