FROM public.ecr.aws/docker/library/debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS builder

ARG TARGETARCH
ARG BUN_VERSION=1.5.0

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl unzip \
    && rm -rf /var/lib/apt/lists/* \
    && arch="${TARGETARCH:-amd64}" \
    && case "$arch" in \
        amd64) bun_arch="x64"; sha="a88270d43012c3dd0bf41f1977af753851c383b179c889ae1dba822c43533b8e" ;; \
        arm64) bun_arch="aarch64"; sha="24f0230bcb70747cf48920197a22ba4e057d67636381a3a764b6a77f7062f159" ;; \
        *) echo "Unsupported TARGETARCH: $arch" >&2; exit 1 ;; \
    esac \
    && archive="bun-linux-${bun_arch}.zip" \
    && curl -fsSL "https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}/${archive}" -o "/tmp/${archive}" \
    && printf '%s  %s\n' "$sha" "/tmp/${archive}" | sha256sum -c - \
    && unzip -q "/tmp/${archive}" -d /tmp/bun-extract \
    && mkdir -p /home/agent/.local/bin \
    && mv "/tmp/bun-extract/bun-linux-${bun_arch}/bun" /home/agent/.local/bin/bun \
    && chmod 0755 /home/agent/.local/bin/bun \
    && ln -sf /home/agent/.local/bin/bun /home/agent/.local/bin/bunx \
    && rm -rf "/tmp/${archive}" /tmp/bun-extract

FROM scratch
COPY --from=builder --chown=1000:1000 /home/agent/.local/bin/bun /home/agent/.local/bin/bun
COPY --from=builder --chown=1000:1000 /home/agent/.local/bin/bunx /home/agent/.local/bin/bunx
COPY install.sh /opt/sbx-kits/routine-flow/install.sh
