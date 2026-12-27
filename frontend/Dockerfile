FROM node:24-bookworm-slim AS build
WORKDIR /build

RUN npm install --global pnpm@11.25.0
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm build

# 容器由 Nginx 提供静态文件
FROM nginx:stable-alpine
COPY --from=build /build/dist/ /usr/share/nginx/html/
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
