FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY next.config.mjs ./
COPY app ./app
COPY server ./server
RUN npm test && npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV PORT=80 NODE_ENV=production NODE_USE_ENV_PROXY=1
COPY --from=build /app/out ./out
COPY --from=build /app/app/watchlist.mjs ./app/watchlist.mjs
COPY --from=build /app/server/http.mjs /app/server/quotes.mjs ./server/
USER node
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s CMD node -e "fetch('http://127.0.0.1/').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node","server/http.mjs"]
