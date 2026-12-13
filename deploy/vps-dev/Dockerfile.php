FROM composer:2 AS composer
FROM php:8.5-fpm

RUN apt-get update && apt-get install -y --no-install-recommends \
        unzip libpq-dev libicu-dev libzip-dev \
    && docker-php-ext-install -j2 pdo_pgsql intl bcmath pcntl sockets zip \
    && rm -rf /var/lib/apt/lists/* \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf 'memory_limit=512M\nupload_max_filesize=20M\npost_max_size=25M\n' > "$PHP_INI_DIR/conf.d/ucg.ini"
COPY --from=composer /usr/bin/composer /usr/local/bin/composer
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction --no-progress --no-scripts --no-plugins --no-autoloader
COPY artisan ./
COPY app/ app/
COPY bootstrap/ bootstrap/
COPY config/ config/
COPY database/migrations/ database/migrations/
COPY lang/ lang/
COPY public/ public/
COPY resources/ resources/
COPY routes/ routes/
RUN mkdir -p database/seeders database/factories bootstrap/cache storage/app/private storage/app/public \
        storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs \
    && composer dump-autoload --no-dev --optimize --no-plugins --no-scripts \
    && composer check-platform-reqs --no-dev \
    && chmod -R a+rX app bootstrap config database lang public resources routes artisan composer.json composer.lock \
    && chown -R www-data:www-data bootstrap/cache storage
USER www-data
CMD ["php-fpm"]
