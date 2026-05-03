# ── Frontend Dockerfile ───────────────────────────────────────────────────
# Stage 1: build the React app with Vite
# Stage 2: serve the static output with Nginx
# ──────────────────────────────────────────────────────────────────────────

# Stage 1 — build
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files first for layer caching
COPY package.json ./

RUN npm install --frozen-lockfile

# Copy source and build
COPY . .
RUN npm run build

# ──────────────────────────────────────────────────────────────────────────
# Stage 2 — serve with Nginx
FROM nginx:1.27-alpine AS runtime

# Remove default Nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy our custom Nginx config
COPY nginx.conf /etc/nginx/conf.d/app.conf

# Copy the built React app
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
