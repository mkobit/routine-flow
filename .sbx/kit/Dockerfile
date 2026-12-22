FROM public.ecr.aws/docker/library/debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS builder

ARG TARGETARCH
ARG BUN_VERSION=1.4.5

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl unzip \
    && rm -rf /var/lib/apt/lists/* \
    && arch="${TARGETARCH:-amd64}" \
    && case "$arch" in \
        amd64) bun_arch="x64"; sha="94559b3b528995a49452f9f2404cec74f2efd7d06e0a000a8cd214b02c3666eb" ;; \
        arm64) bun_arch="aarch64"; sha="18656a3bf0ea5641f5796ae4213b75255579a70a0fded2f337933785568cdf84" ;; \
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
