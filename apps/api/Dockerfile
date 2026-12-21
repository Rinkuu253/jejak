FROM oven/bun:1-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json bun.lock* ./
RUN bun install --production

COPY tsconfig.json ./
COPY drizzle ./drizzle
COPY src ./src

EXPOSE 3001
CMD ["bun", "src/main.ts"]
