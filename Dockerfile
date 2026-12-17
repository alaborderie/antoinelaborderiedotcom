FROM rust:1.98-bookworm AS builder
WORKDIR /usr/src/myapp
COPY . .
RUN cargo install --locked --path .

FROM debian:bookworm-slim
RUN useradd --uid 10001 --user-group --home-dir /app --shell /bin/false app
WORKDIR /app
COPY --chown=app:app --from=builder /usr/local/cargo/bin/antoinelaborderiedotcom /usr/local/bin/antoinelaborderiedotcom

COPY --chown=app:app static/ /app/static/

USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["/usr/local/bin/antoinelaborderiedotcom", "--healthcheck"]

CMD ["antoinelaborderiedotcom"]

