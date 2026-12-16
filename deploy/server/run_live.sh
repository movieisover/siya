#!/usr/bin/env bash
# systemd 가 평일 08:35 에 실행 — 최신 코드를 받은 뒤 중계 시작 (집 노트북에서 push 한 수정이 다음 날 아침 자동 반영)
set -uo pipefail
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$DIR"
mkdir -p logs
{
  echo "=== $(date '+%F %T') 시작 ==="
  git pull --ff-only -q && echo "git pull: $(git log -1 --format='%h %s')" || echo "⚠️ git pull 실패 — 기존 코드로 실행"
  .venv/bin/pip install -q -r deploy/server/requirements-live.txt || true
} >> logs/live_relay.log 2>&1
export PYTHONIOENCODING=utf-8
exec .venv/bin/python src/live/live_relay.py --log-file logs/live_relay.log
