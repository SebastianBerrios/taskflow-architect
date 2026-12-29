#!/bin/sh
# Generates random credentials on the first start and hands each service only
# the ones it needs, through a dedicated volume. Safe to run again: existing
# values are kept.
set -eu

root=/secrets

random() {
  head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'
}

generate() {
  [ -s "$root/master/$1" ] || random >"$root/master/$1"
}

give() {
  service=$1
  shift
  for name in "$@"; do
    install -m 0444 "$root/master/$name" "$root/$service/$name"
  done
}

umask 077
for name in postgres_password api_db_password worker_db_password \
  rabbitmq_password jwt_secret internal_token; do
  generate "$name"
done

give postgres postgres_password api_db_password worker_db_password
give api api_db_password rabbitmq_password jwt_secret internal_token
give worker worker_db_password rabbitmq_password internal_token

# RabbitMQ reads its user from a configuration file, not from an env variable.
printf 'default_user = taskflow\ndefault_pass = %s\n' \
  "$(cat "$root/master/rabbitmq_password")" >"$root/rabbitmq/user.conf"
chmod 0444 "$root/rabbitmq/user.conf"

# Service containers run as non-root users and need to traverse their folder.
chmod 0755 "$root/postgres" "$root/api" "$root/worker" "$root/rabbitmq"

echo "secrets ready"
