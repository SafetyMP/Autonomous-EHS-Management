# Rebuild the upstream gosu 1.20 sources with an updated toolchain and x/sys.
FROM --platform=$BUILDPLATFORM golang:1.26.12-alpine@sha256:d8fb4fff81351d1107e8cf6e1e542e556dcb78bb55e70631c65813e4a4e685dd AS gosu-build
WORKDIR /build
ENV GOTOOLCHAIN=local CGO_ENABLED=0
COPY go.mod go.sum ./
RUN sha256sum go.mod go.sum > /tmp/checksums \
 && go mod download \
 && go mod verify \
 && sha256sum -c /tmp/checksums

ARG TARGETARCH
ARG TARGETVARIANT
RUN set -eu; \
    export GOOS=linux GOARCH="$TARGETARCH" GOPROXY=off; \
    if [ "$TARGETARCH" = arm ] && [ -n "$TARGETVARIANT" ]; then export GOARM="${TARGETVARIANT#v}"; fi; \
    go build -trimpath -mod=readonly -o /out/gosu github.com/tianon/gosu; \
    mkdir -p /out/licenses; \
    go version -m /out/gosu > /out/licenses/build-info.txt; \
    cat /out/licenses/build-info.txt; \
    cp "$(go env GOROOT)/LICENSE" /out/licenses/go.LICENSE; \
    cp "$(go env GOROOT)/PATENTS" /out/licenses/go.PATENTS; \
    for module in github.com/tianon/gosu github.com/moby/sys/user golang.org/x/sys; do \
        dir="$(go list -m -f '{{.Dir}}' "$module")"; \
        cp "$dir/LICENSE" "/out/licenses/${module##*/}.LICENSE"; \
        if [ -f "$dir/PATENTS" ]; then cp "$dir/PATENTS" "/out/licenses/${module##*/}.PATENTS"; fi; \
    done

FROM postgres:16-alpine@sha256:38fc304aa5b136f221507ef048367b45c83eb46f171b72bb944de128966a79d6 AS vector-build
# pg_config and the PostgreSQL server headers come from the runtime image.
ADD --checksum=sha256:4c51677b5620bce4544f06b34e354805ce05662be58927ae6119ce54c4d15952 https://github.com/pgvector/pgvector/archive/refs/tags/v1.0.0.tar.gz /tmp/pgvector.tar.gz
WORKDIR /tmp/pgvector
# GCC exposes __FLT16_MAX__ on arm64 even when musl's float.h omits FLT16_MAX.
RUN apk add --no-cache gcc=15.2.0-r9 make=4.4.1-r4 musl-dev=1.2.6-r7 \
    && tar -xzf /tmp/pgvector.tar.gz --strip-components=1 \
    && make -j2 with_llvm=no OPTFLAGS="-DFLT16_MAX=__FLT16_MAX__" \
    && make install with_llvm=no DESTDIR=/stage \
    && install -Dm644 LICENSE /stage/usr/local/share/doc/pgvector/LICENSE \
    && install -m644 README.md /stage/usr/local/share/doc/pgvector/README.md \
    && sha256sum /tmp/pgvector.tar.gz > /stage/usr/local/share/doc/pgvector/source.sha256

FROM postgres:16-alpine@sha256:38fc304aa5b136f221507ef048367b45c83eb46f171b72bb944de128966a79d6
COPY --from=gosu-build --chmod=0755 /out/gosu /usr/local/bin/gosu
COPY --from=gosu-build /out/licenses/ /usr/local/share/doc/gosu/
RUN gosu --version && gosu nobody true && test "$(gosu postgres id -u)" = "$(id -u postgres)"
COPY --from=vector-build /stage/ /
COPY --chmod=0755 guard.sh /usr/local/bin/ehs-postgres
COPY --chmod=0755 mark-layout.sh /docker-entrypoint-initdb.d/00-ehs-layout.sh
ENTRYPOINT ["/usr/local/bin/ehs-postgres"]
CMD ["postgres"]
