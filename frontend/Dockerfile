# syntax=docker/dockerfile:1

# ---- Build stage: compile the Vite app with Node ----
FROM node:20-alpine AS build

WORKDIR /app

# Install deps first for better layer caching.
COPY package.json package-lock.json* ./
RUN npm install

COPY . .

# VITE_API_URL is baked in at build time. Override per environment:
#   docker build --build-arg VITE_API_URL=https://api.example.com .
ARG VITE_API_URL=http://localhost:8000
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

# ---- Serve stage: static files via Nginx ----
FROM nginx:1.27-alpine AS runtime

# Replace the default server block with one that supports SPA routing.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

# Probe 127.0.0.1 (not "localhost"): inside the container localhost may resolve
# to IPv6 ::1, but nginx's `listen 80` binds IPv4 only.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1/ >/dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]
