# Existing Render services build with the repository root as their context.
# Keep the installation steps aligned with backend/Dockerfile.
FROM node:22-bookworm-slim
WORKDIR /usr/src/app
ENV BACKGROUND_JOBS_ENABLED=false SEED_COMPANIES_ON_START=false RUN_SEARCH_ON_START=false
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY backend/package*.json ./
RUN npm ci --omit=dev \
    && npx playwright install --with-deps --only-shell chromium \
    && rm -rf /var/lib/apt/lists/*
COPY backend/ .
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "index.js"]
