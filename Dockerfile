FROM node:24-bookworm-slim AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts --no-fund --no-audit
COPY index.ts app.json metro.config.js tsconfig.json .prettierrc ./
COPY assets ./assets
COPY public ./public
COPY src ./src
COPY scripts ./scripts
COPY tests ./tests
# A failed check stops the deployment. The running version stays in place.
RUN npm run check && npm test
ENV CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1
RUN npx --offline --no-install expo export --platform web --max-workers 2
RUN node scripts/compress.mjs

FROM mcr.microsoft.com/dotnet/sdk:10.0-noble AS api
WORKDIR /src
COPY server/Forma.csproj ./server/
RUN dotnet restore server/Forma.csproj
COPY server/ ./server/
RUN dotnet publish server/Forma.csproj -c Release --no-restore -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble
WORKDIR /app
RUN sed -i 's|http://|https://|g' /etc/apt/sources.list.d/ubuntu.sources \
    && apt-get -o Acquire::Retries=3 update && apt-get -o Acquire::Retries=3 install -y --no-install-recommends \
    python3 python3-venv libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/*
ENV PYTHONDONTWRITEBYTECODE=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 \
    TOKENIZERS_PARALLELISM=false DOTNET_EnableDiagnostics=0
COPY vision/requirements.txt ./vision/
RUN python3 -m venv .venv && .venv/bin/python -m pip install --no-cache-dir -r vision/requirements.txt
COPY vision/ ./vision/
RUN .venv/bin/python vision/setup.py
COPY --from=api /out/ ./
COPY --from=web /src/dist/ ./dist/
USER app
EXPOSE 3000
CMD ["sh", "-c", "exec dotnet Forma.dll --urls http://0.0.0.0:${PORT:-3000}"]
