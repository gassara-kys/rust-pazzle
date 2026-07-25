FROM rust:1.97.1-slim-bookworm AS rust-base

ENV RUSTUP_TOOLCHAIN=1.97.1

FROM rust-base AS builder

WORKDIR /src
COPY Cargo.toml Cargo.lock rust-toolchain.toml ./
COPY apps/server/Cargo.toml apps/server/Cargo.toml
COPY apps/worker/Cargo.toml apps/worker/Cargo.toml
COPY crates/game/Cargo.toml crates/game/Cargo.toml
COPY xtask/Cargo.toml xtask/Cargo.toml
COPY apps/server/src apps/server/src
COPY apps/worker/src apps/worker/src
COPY crates/game/src crates/game/src
COPY xtask/src xtask/src
RUN cargo build --release --locked -p hex-drift-server

FROM rust-base AS worker-tools

RUN apt-get update \
    && apt-get install --yes --no-install-recommends libssl-dev pkg-config \
    && rm -rf /var/lib/apt/lists/*
RUN rustup target add wasm32-unknown-unknown
RUN cargo install worker-build --version 0.8.5 --locked

FROM worker-tools AS worker-builder

WORKDIR /src
COPY Cargo.toml Cargo.lock rust-toolchain.toml ./
COPY apps/worker apps/worker
COPY crates/game crates/game
COPY apps/server apps/server
COPY xtask xtask
RUN cd apps/worker && worker-build --release

FROM worker-builder AS checks

RUN rustup component add clippy rustfmt
RUN cargo fmt --all -- --check
RUN cargo clippy --workspace --all-targets -- --deny warnings
RUN cargo test --workspace --locked

FROM debian:bookworm-slim

RUN useradd --create-home --uid 10001 app
WORKDIR /app
COPY --from=builder /src/target/release/hex-drift-server /usr/local/bin/hex-drift-server
COPY public public
USER app

ENV PORT=8787
ENV PUBLIC_DIR=/app/public
EXPOSE 8787

CMD ["hex-drift-server"]
