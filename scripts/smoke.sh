#!/usr/bin/env bash
# End-to-end and failure tests. Needs only bash and Docker.
#
#   ./scripts/smoke.sh          run and remove the test stack
#   KEEP=1 ./scripts/smoke.sh   leave it running to inspect it
#
# It uses its own Compose project ("taskflow-test"): your data is never touched.
set -euo pipefail
cd "$(dirname "$0")/.."

export WEB_PORT=0           # any free port: the tests go through the internal network
export MSYS_NO_PATHCONV=1   # keeps Git Bash on Windows from rewriting arguments

dc() { docker compose -f compose.test.yaml --profile test "$@"; }
step() { printf '\n== %s\n' "$*"; }
ok() { printf '  ok    %s\n' "$*"; }
fail() {
  printf '  FAIL  %s\n' "$*" >&2
  dc logs --tail 30 api worker >&2
  exit 1
}
expect() { if [[ $1 == "$2" ]]; then ok "$3"; else fail "$3: expected '$2', got '$1'"; fi; }

TOKEN='' STATUS='' BODY=''

# request METHOD PATH [JSON] -> sets STATUS and BODY
request() {
  local args=(-sS -m 15 -X "$1" -H 'Content-Type: application/json' -w '\n%{http_code}')
  if [[ -n $TOKEN ]]; then args+=(-H "Authorization: Bearer $TOKEN"); fi
  if [[ $# -ge 3 ]]; then args+=(--data "$3"); fi
  local output
  output=$(dc exec -T e2e curl "${args[@]}" "http://web:8080/api$2")
  STATUS=${output##*$'\n'}
  BODY=${output%$'\n'*}
}

json() { printf '%s' "$BODY" | dc exec -T e2e jq -r "$1" | tr -d '\r'; }

create() {
  request POST /tasks "{\"title\":\"$1\"}"
  expect "$STATUS" 201 "create task '$1'"
}

# The report is eventually consistent, so wait for it: "all pending inProgress completed"
report_shows() {
  for _ in $(seq 1 60); do
    request GET /reports/tasks
    if [[ $STATUS == 200 ]] &&
      [[ $(json '.totals | "\(.all) \(.pending) \(.inProgress) \(.completed)"') == "$1" ]]; then
      ok "report shows $1 (all, pending, in progress, completed)"
      return
    fi
    sleep 1
  done
  fail "report never showed $1; last answer: $STATUS $BODY"
}

queue_depth() {
  dc exec -T rabbitmq rabbitmqctl -q list_queues name messages |
    awk -v queue="$1" '$1 == queue { print $2 }' | tr -d '\r'
}

cleanup() {
  if [[ ${KEEP:-0} != 1 ]]; then dc down --volumes --remove-orphans >/dev/null 2>&1; fi
}
trap cleanup EXIT

step "Starting an empty stack"
dc down --volumes --remove-orphans >/dev/null 2>&1
dc up -d --build --wait --wait-timeout 300 web worker e2e >/dev/null

step "Large cookies left by other apps on the same host"
cookies="other-app=$(printf 'a%.0s' $(seq 1 20000))"
for path in / /api/health/live; do
  status=$(dc exec -T e2e curl -sS -m 15 -o /dev/null -w '%{http_code}' -H "Cookie: $cookies" "http://web:8080$path")
  expect "$status" 200 "$path still answers"
done

step "Authentication"
credentials="{\"email\":\"e2e-$(date +%s)@example.com\",\"password\":\"correct-horse\"}"
request GET /tasks
expect "$STATUS" 401 "tasks require a token"
request POST /auth/register "$credentials"
expect "$STATUS" 201 "register"
request POST /auth/register "$credentials"
expect "$STATUS" 409 "the same email cannot register twice"
request POST /auth/login "${credentials/correct-horse/wrong-horse}"
expect "$STATUS" 401 "wrong password"
request POST /auth/login "$credentials"
expect "$STATUS" 200 "login"
TOKEN=$(json .accessToken)

step "Task lifecycle"
create first
first=$(json .id)
create second
second=$(json .id)
create third
third=$(json .id)
request PATCH "/tasks/$first/status" '{"status":"completed"}'
expect "$STATUS" 200 "complete a task"
request PATCH "/tasks/$second/status" '{"status":"in_progress"}'
expect "$STATUS" 200 "start a task"
request PATCH "/tasks/$first/status" '{"status":"in_progress"}'
expect "$STATUS" 409 "a completed task cannot go to in progress"
request PATCH "/tasks/$second/status" '{"status":"completed","version":1}'
expect "$STATUS" 409 "a stale version is rejected"
request DELETE "/tasks/$third"
expect "$STATUS" 204 "delete a task"
request GET "/tasks/$third"
expect "$STATUS" 404 "the deleted task is gone"
report_shows "2 0 1 1"
request GET '/reports/tasks?format=csv'
expect "$(grep -c '^completed,1' <<<"${BODY//$'\r'/}")" 1 "CSV report"

step "Failure: broker down"
dc stop rabbitmq >/dev/null 2>&1
create "while the broker was down"
dc start rabbitmq >/dev/null 2>&1
report_shows "3 1 1 1"

step "Failure: worker down"
dc stop worker >/dev/null 2>&1
request GET /reports/tasks
expect "$STATUS" 503 "the report degrades to 503"
create "while the worker was down"
dc start worker >/dev/null 2>&1
report_shows "4 2 1 1"

step "Failure: every event delivered a second time"
request GET /reports/tasks
before=$(json 'del(.generatedAt) | tojson')
dc exec -T postgres psql -U postgres -d taskflow -qc 'UPDATE outbox SET published_at = NULL'
for _ in $(seq 1 30); do
  duplicates=$(dc logs worker 2>/dev/null | grep -c ': duplicate' || true)
  if ((duplicates >= 8)); then break; fi
  sleep 1
done
expect "$((duplicates >= 8))" 1 "the worker recognised the duplicates"
request GET /reports/tasks
expect "$(json 'del(.generatedAt) | tojson')" "$before" "the metrics did not change"

step "Failure: a message that is not an event"
dc exec -T worker python -c '
import asyncio, aio_pika
from taskflow_worker.config import load_settings

async def main():
    settings = load_settings()
    async with await aio_pika.connect_robust(settings.rabbitmq_url) as connection:
        channel = await connection.channel()
        exchange = await channel.get_exchange(settings.exchange)
        await exchange.publish(aio_pika.Message(b"not an event"), "task.created")

asyncio.run(main())
'
for _ in $(seq 1 30); do
  if [[ $(queue_depth analytics.tasks.dlq) == 1 ]]; then break; fi
  sleep 1
done
expect "$(queue_depth analytics.tasks.dlq)" 1 "it ends in the dead-letter queue"
report_shows "4 2 1 1"

printf '\nAll end-to-end checks passed.\n'
