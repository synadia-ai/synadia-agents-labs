# syntax=docker/dockerfile:1
# ──────────────────────────────────────────────────────────────────────────────
# synadia-agents-labs · one-size-fits-all workshop dev container
#
# Bundles the FULL toolchain every example in this repo needs, so an attendee who
# can't (or would rather not) install Node / Bun / Python / uv / Go / NATS on
# their laptop can still run everything. This is the *exception* — the main path
# is "clone and go". See infra/README.md.
#
# Deliberately NO LLM is bundled (no Ollama, no model download — that's gigabytes
# and a slow first run). The LLM examples reach OUT instead: an OpenRouter API key
# (recommended) or a host-side Ollama via host.docker.internal. The whole core
# protocol tier (echo, the client examples, the plain-NATS responders) needs no LLM
# at all.
#
# Multi-arch: builds for linux/amd64 and linux/arm64 (BuildKit sets TARGETARCH).
# Versions are pinned where it matters — Go MUST match the modules' `go 1.25` —
# and track current for the convenience tools. Override any with --build-arg.
# ──────────────────────────────────────────────────────────────────────────────
FROM debian:bookworm-slim

# BuildKit populates TARGETARCH (amd64 | arm64) automatically.
ARG TARGETARCH

# Pinned toolchain versions.
ARG NODE_MAJOR=22
ARG GO_VERSION=1.25.0
ARG NATS_SERVER_VERSION=2.14.0
ARG NATS_CLI_VERSION=0.4.0

# Non-root user — keeps bind-mounted files sanely owned on Linux hosts.
ARG USERNAME=dev
ARG USER_UID=1000
ARG USER_GID=1000

ENV DEBIAN_FRONTEND=noninteractive

# ── 1. Base utilities ─────────────────────────────────────────────────────────
# build-essential is the "one size fits all" safety net for the odd native npm
# module or Python wheel; tmux + the editors make the in-container shell livable.
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates curl git jq unzip xz-utils procps sudo tmux less nano vim-tiny \
        build-essential \
    && rm -rf /var/lib/apt/lists/*

# ── 2. Node.js (NodeSource) + npm ─────────────────────────────────────────────
RUN curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/* \
    && node --version && npm --version

# ── 3. Bun (the alternative TS runtime the READMEs offer) ─────────────────────
# BUN_INSTALL=/usr/local → binary lands at /usr/local/bin/bun.
RUN curl -fsSL https://bun.sh/install | BUN_INSTALL=/usr/local bash \
    && bun --version

# ── 4. uv (owns the Python toolchain — provisions 3.11+ per project) ──────────
RUN curl -LsSf https://astral.sh/uv/install.sh | \
        env UV_INSTALL_DIR=/usr/local/bin INSTALLER_NO_MODIFY_PATH=1 sh \
    && uv --version

# ── 5. Go (official tarball; must satisfy the modules' `go 1.25`) ─────────────
RUN curl -fsSL "https://go.dev/dl/go${GO_VERSION}.linux-${TARGETARCH}.tar.gz" \
        | tar -C /usr/local -xz \
    && ln -s /usr/local/go/bin/go /usr/local/bin/go \
    && ln -s /usr/local/go/bin/gofmt /usr/local/bin/gofmt \
    && go version

# ── 6. NATS server + CLI (release binaries) ──────────────────────────────────
# `find` keeps this robust to the archive's internal directory layout.
RUN curl -fsSL "https://github.com/nats-io/nats-server/releases/download/v${NATS_SERVER_VERSION}/nats-server-v${NATS_SERVER_VERSION}-linux-${TARGETARCH}.tar.gz" \
        | tar -xz -C /tmp \
    && find /tmp -name nats-server -type f -exec mv {} /usr/local/bin/ \; \
    && rm -rf /tmp/nats-server-* \
    && nats-server --version
RUN curl -fsSL -o /tmp/natscli.zip "https://github.com/nats-io/natscli/releases/download/v${NATS_CLI_VERSION}/nats-${NATS_CLI_VERSION}-linux-${TARGETARCH}.zip" \
    && unzip -q /tmp/natscli.zip -d /tmp/natscli \
    && find /tmp/natscli -name nats -type f -exec mv {} /usr/local/bin/ \; \
    && rm -rf /tmp/natscli /tmp/natscli.zip \
    && nats --version

# ── 7. Workshop helpers (version/connectivity check + shell banner) ───────────
COPY scripts/doctor.sh /usr/local/bin/doctor
COPY scripts/motd.sh   /usr/local/share/labs-motd.sh
RUN chmod +x /usr/local/bin/doctor /usr/local/share/labs-motd.sh

# ── 8. Non-root user + cacheable tool directories ─────────────────────────────
# Pre-creating these dirs (owned by dev) means a FRESH named volume mounted over
# any of them inherits dev's ownership — so cache writes never hit a permission
# wall. The named volumes are declared in docker-compose.yml.
RUN groupadd --gid "${USER_GID}" "${USERNAME}" \
    && useradd --uid "${USER_UID}" --gid "${USER_GID}" -m -s /bin/bash "${USERNAME}" \
    && echo "${USERNAME} ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/${USERNAME}" \
    && chmod 0440 "/etc/sudoers.d/${USERNAME}" \
    && printf '\n[ -n "$PS1" ] && . /usr/local/share/labs-motd.sh\n' >> "/home/${USERNAME}/.bashrc" \
    && mkdir -p "/home/${USERNAME}/.npm" \
               "/home/${USERNAME}/.cache/uv" \
               "/home/${USERNAME}/.cache/go-build" \
               "/home/${USERNAME}/go/pkg/mod" \
               "/home/${USERNAME}/.bun/install/cache" \
               "/home/${USERNAME}/.config" \
    && chown -R "${USER_UID}:${USER_GID}" "/home/${USERNAME}"

# Go uses per-user module + build caches (mounted as volumes for fast re-builds);
# GOTOOLCHAIN=local keeps builds hermetic/offline-friendly against the pinned Go.
ENV GOPATH="/home/${USERNAME}/go" \
    GOCACHE="/home/${USERNAME}/.cache/go-build" \
    GOTOOLCHAIN=local \
    PATH="/usr/local/go/bin:/home/${USERNAME}/go/bin:${PATH}"

USER ${USERNAME}
WORKDIR /workspace

# Long-running so `docker compose exec dev bash` gives a fresh shell per terminal
# (the "run the agent here, the client there" pattern). `init: true` in compose
# reaps the children that tsx/uv spawn.
CMD ["sleep", "infinity"]
