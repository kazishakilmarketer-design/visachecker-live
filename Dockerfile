# ---- VisaChecker BD — production image ----
# বিল্ড:  docker build -t visacheckerbd .
# চালানো: docker run -d --name vcb -p 3000:3000 \
#           --env-file .env -v vcb-data:/app/data visacheckerbd
FROM node:24-bookworm-slim AS build
WORKDIR /app
# better-sqlite3-এর জন্য নেটিভ বিল্ড টুল (প্রি-বিল্ট না পেলে দরকার হয়)
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV DATA_DIR=/app/data
ENV PORT=3000
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
# node_modules দুই স্টেজেই একই বেস ইমেজ, তাই নেটিভ .node বাইনারি মেলে
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
RUN mkdir -p /app/data/uploads && chown -R node:node /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "dist/server.cjs"]
