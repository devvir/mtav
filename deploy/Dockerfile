# MTAV's release image: the whole app in one image, the same in every environment.
#
# One image runs every role, chosen by its command (deploy/slot.yml): the web server
# (FrankenPHP: Caddy and PHP in one process, serving pages and built assets), the
# websocket server (Reverb) and the queue worker. Everything that differs between
# environments comes from the environment at run time, never from the build. How it is
# deployed (deploy/host, the compose files) is the host's own, never carried here.
#
# Build context: the repository root.

# ---------------------------------------------------------------------------------------
# The frontend, built once
FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS assets

# A new version brings new checksums (the release's assets on GitHub show them)
ARG PNPM_VERSION=12.15.0
RUN case "$(uname -m)" in \
        x86_64) arch=x64 sum=d33802cc987dcfbe02a991473764ba25ad1b2344189e2097a2570baed66f008a;; \
        aarch64) arch=arm64 sum=1188ef8a57bfc5786f3f739a98067242e531a4636e3f52e9e9ddc75564ea804d;; \
    esac \
    && mkdir -p /opt/pnpm \
    && wget -qO /tmp/pnpm.tar.gz "https://github.com/pnpm/pnpm/releases/download/v${PNPM_VERSION}/pnpm-linux-${arch}-musl.tar.gz" \
    && echo "${sum}  /tmp/pnpm.tar.gz" | sha256sum -c - \
    && tar xzf /tmp/pnpm.tar.gz -C /opt/pnpm \
    && rm /tmp/pnpm.tar.gz \
    && ln -s /opt/pnpm/pnpm /usr/local/bin/pnpm

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY vite.config.ts tsconfig.json ./
COPY resources/ resources/
COPY lang/ lang/
RUN pnpm run build

# ---------------------------------------------------------------------------------------
# The app
FROM dunglas/frankenphp:1.13.5-php8.5.12-alpine@sha256:2423ae33ccb78af1e83e4815b5776b59e61af1000a5bb707c2cd8b84103e853d AS app

# What the app calls besides PHP: glpsol solves the lottery, ffmpeg makes video thumbnails
RUN apk add --no-cache ffmpeg glpk \
    && install-php-extensions bcmath exif gd intl opcache pcntl pdo_mysql sockets zip

# The Claude command line: the Assistant on a signed-in account, in dev and staging (config/assistant.php)
ARG CLAUDE_CODE_VERSION=2.1.316
RUN apk add --no-cache libgcc libstdc++ ripgrep npm \
    && npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
    && apk del npm

COPY --from=composer:2.10.2@sha256:d020706319701a44468968321dccd0fce6620190159a7a9ec195d78e6e971c71 /usr/bin/composer /usr/bin/composer
COPY deploy/php.ini $PHP_INI_DIR/conf.d/99-mtav.ini

WORKDIR /app

# Dependencies first, so that a code change rebuilds only what follows
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction

COPY artisan ./
COPY app/ app/
COPY bootstrap/ bootstrap/
COPY config/ config/
COPY database/ database/
COPY lang/ lang/
COPY public/ public/
COPY resources/views/ resources/views/
COPY routes/ routes/
# Each deployment's variant, read by the containers of the environment it is named after
COPY variants/ variants/
COPY --from=assets /app/public/build public/build

RUN composer dump-autoload --optimize --no-dev --classmap-authoritative \
    && mkdir -p storage/app/public storage/app/media storage/framework/cache/data \
        storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && ln -sfn ../storage/app/public public/storage \
    && rm /usr/bin/composer

COPY deploy/entrypoint.sh /usr/local/bin/mtav-entrypoint

# Unprivileged: the web server listens on 8080, behind the environment's switch
# (and Tinker, for people on the host, keeps its settings in /config/psysh)
RUN adduser -D -u 1000 mtav \
    && mkdir -p /config/psysh \
    && chown -R mtav:mtav storage bootstrap/cache /data/caddy /config/caddy /config/psysh
USER mtav

# The built assets are named after their content: browsers keep each for good, never asking
# again (the manifest, outside assets/, is always asked for). The image's Caddyfile puts this
# variable in its site block
ENV SERVER_NAME=:8080 \
    SERVER_ROOT=/app/public \
    CADDY_SERVER_EXTRA_DIRECTIVES='header /build/assets/* Cache-Control "public, max-age=31536000, immutable"' \
    APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr

EXPOSE 8080
ENTRYPOINT ["mtav-entrypoint"]
CMD ["frankenphp", "run", "--config", "/etc/frankenphp/Caddyfile"]
