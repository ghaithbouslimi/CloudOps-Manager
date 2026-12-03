FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --workspace @cloudops/api --include-workspace-root=false
COPY apps/api apps/api
RUN npm run build -w @cloudops/api
RUN npm prune --omit=dev --workspace @cloudops/api --include-workspace-root=false
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps/api ./apps/api
USER node
EXPOSE 3001
CMD ["node","apps/api/dist/main.js"]
