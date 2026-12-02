FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS bun
FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates fonts-liberation fonts-noto-color-emoji git \
    libasound2 libatk-bridge2.0-0 libatk1.0-0 libatspi2.0-0 libcairo2 libcups2 \
    libdbus-1-3 libdrm2 libegl1 libgbm1 libgl1 libgles2 libglib2.0-0 libgtk-3-0 \
    libnspr4 libnss3 libpango-1.0-0 libsecret-1-0 libx11-6 libx11-xcb1 libxcb1 \
    libxcb-dri3-0 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxkbcommon0 \
    libxrandr2 libxshmfence1 wayland-utils weston xz-utils \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 1000 sandbox \
    && useradd --create-home --home-dir /sandbox --shell /bin/bash --uid 1000 --gid 1000 sandbox

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
ENV HOME=/sandbox
WORKDIR /sandbox
USER sandbox
