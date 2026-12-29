#!/usr/bin/env bash
# Prepares an Ubuntu 24.04 server to run TaskFlow. Safe to run more than once.
#
#   sudo ./ops/setup.sh [--dry-run] [--only=user,files,docker,firewall,service]
#
#   user      system account without login that runs the service
#   files     code in /opt/taskflow, read-only for that account
#   docker    Docker Engine from the official repository, with log rotation
#   firewall  ufw: only SSH and HTTP from outside
#   service   systemd unit, plus a daily database backup timer
#
# Settings: WEB_PORT (default 80), SSH_PORT (default 22).
set -euo pipefail

readonly APP_USER=taskflow
readonly APP_DIR=/opt/taskflow
readonly BACKUP_DIR=/var/backups/taskflow
readonly WEB_PORT=${WEB_PORT:-80}
readonly SSH_PORT=${SSH_PORT:-22}
REPO_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
readonly REPO_DIR

dry_run=0
steps=user,files,docker,firewall,service

log() { printf '\n==> %s\n' "$*"; }
die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

# Every change to the system goes through `run`, so --dry-run can show it.
run() {
  if ((dry_run)); then
    printf '+ %s\n' "$*"
  else
    "$@"
  fi
}

# write_file PATH MODE CONTENT
write_file() {
  if ((dry_run)); then
    printf '+ write %s (mode %s)\n' "$1" "$2"
    return
  fi
  printf '%s\n' "$3" >"$1"
  chmod "$2" "$1"
}

create_user() {
  log "System user '$APP_USER'"
  if id "$APP_USER" &>/dev/null; then
    echo "already exists"
    return
  fi
  run useradd --system --user-group --home-dir "$APP_DIR" --no-create-home \
    --shell /usr/sbin/nologin "$APP_USER"
}

install_files() {
  log "Code in $APP_DIR, data folder in $BACKUP_DIR"
  run install -d -o root -g "$APP_USER" -m 0750 "$APP_DIR"
  run install -d -o "$APP_USER" -g "$APP_USER" -m 0700 "$BACKUP_DIR"

  if [[ $REPO_DIR != "$APP_DIR" ]]; then
    if ((dry_run)); then
      echo "+ copy $REPO_DIR to $APP_DIR"
    else
      tar -C "$REPO_DIR" --exclude=.git --exclude=node_modules --exclude=dist \
        --exclude=.env -cf - . | tar -C "$APP_DIR" --no-same-owner -xf -
    fi
  fi

  # Access is controlled by the top folder (root:taskflow 0750). Inside it,
  # files stay world-readable because Docker copies their modes into the images,
  # where non-root users have to read them.
  run chown -R "root:$APP_USER" "$APP_DIR"
  run chmod -R u=rwX,go=rX "$APP_DIR"
  run chmod 0750 "$APP_DIR"
  run chmod 0755 "$APP_DIR/ops/backup.sh" "$APP_DIR/ops/setup.sh"

  [[ -f $APP_DIR/.env ]] || write_file "$APP_DIR/.env" 0640 "WEB_PORT=$WEB_PORT"
  # After the recursive chmod above, which would widen it on a second run.
  run chown "root:$APP_USER" "$APP_DIR/.env"
  run chmod 0640 "$APP_DIR/.env"
}

install_docker() {
  log "Docker Engine"
  if command -v docker &>/dev/null && docker compose version &>/dev/null; then
    echo "already installed"
  else
    # shellcheck source=/dev/null
    . /etc/os-release
    run apt-get update
    run apt-get install -y ca-certificates curl
    run install -d -m 0755 /etc/apt/keyrings
    run curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
    write_file /etc/apt/sources.list.d/docker.list 0644 \
      "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable"
    run apt-get update
    run apt-get install -y docker-ce docker-ce-cli containerd.io \
      docker-buildx-plugin docker-compose-plugin
  fi

  # Without limits, container logs eventually fill the disk.
  if [[ ! -f /etc/docker/daemon.json ]]; then
    run install -d -m 0755 /etc/docker
    write_file /etc/docker/daemon.json 0644 \
      '{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }'
    run systemctl restart docker
  fi
  run systemctl enable --now docker
}

configure_firewall() {
  log "Firewall: SSH ($SSH_PORT) and HTTP ($WEB_PORT)"
  command -v ufw &>/dev/null || run apt-get install -y ufw
  run ufw default deny incoming
  run ufw default allow outgoing
  # `limit` blocks an address that keeps retrying: brute force protection.
  run ufw limit "$SSH_PORT/tcp"
  run ufw allow "$WEB_PORT/tcp"
  run ufw --force enable
  # Docker publishes ports past ufw, which is why compose.yaml only publishes
  # Nginx: the database and the broker have no port on the host at all.
}

install_service() {
  log "systemd service and daily backup"
  local unit
  for unit in taskflow.service taskflow-backup.service taskflow-backup.timer; do
    run install -m 0644 "$REPO_DIR/ops/systemd/$unit" "/etc/systemd/system/$unit"
  done
  run systemctl daemon-reload
  run systemctl enable taskflow.service
  run systemctl enable --now taskflow-backup.timer
  # `restart` also applies the new code when the script runs again.
  run systemctl restart taskflow.service
}

main() {
  local argument
  for argument in "$@"; do
    case $argument in
      --dry-run) dry_run=1 ;;
      --only=*) steps=${argument#--only=} ;;
      -h | --help)
        sed -n '2,/^set /{/^set /!s/^# \{0,1\}//p}' "${BASH_SOURCE[0]}"
        return
        ;;
      *) die "unknown option: $argument (see --help)" ;;
    esac
  done

  ((dry_run)) || ((EUID == 0)) || die "run as root (or use --dry-run)"

  local step
  for step in ${steps//,/ }; do
    case $step in
      user) create_user ;;
      files) install_files ;;
      docker) install_docker ;;
      firewall) configure_firewall ;;
      service) install_service ;;
      *) die "unknown step: $step" ;;
    esac
  done
  log "Done"
}

main "$@"
