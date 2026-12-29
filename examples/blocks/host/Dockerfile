# The pages of blocks, for a preview. Its build context is the repository's root:
#
#   docker build -f examples/blocks/host/Dockerfile -t blocks .
#
# frames.xtmd uses core's own frame, which no release has yet, so xtmd is built here.

FROM rust:1-bookworm AS compiler
WORKDIR /src
COPY . .
RUN cargo build --release --manifest-path compiler/Cargo.toml -p xtmd

FROM node:22-bookworm AS built
ENV npm_config_fund=false npm_config_audit=false npm_config_update_notifier=false
WORKDIR /src
COPY --from=compiler /src/compiler/target/release/xtmd /usr/local/bin/xtmd
RUN xtmd --version
COPY runtime/typescript ./runtime/typescript
COPY widgets/web ./widgets/web
COPY renderers/dom ./renderers/dom
# each package installed, then built, after what it uses; their tests need the xtmd package, which isn't here
RUN set -e; \
    for d in runtime/typescript widgets/web renderers/dom; do \
      cd "/src/$d"; \
      npm pkg delete devDependencies.extended-mark; \
      rm -rf node_modules dist package-lock.json; \
      npm install; \
      npm run build; \
    done
COPY examples/blocks ./examples/blocks
RUN cd examples/blocks/host && XTMD_BINARY=/usr/local/bin/xtmd node build.mjs

FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY --from=built /src/examples/blocks/host/server.mjs /src/examples/blocks/host/package.json ./
COPY --from=built /src/examples/blocks/host/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
