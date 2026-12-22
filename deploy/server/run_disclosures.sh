#!/usr/bin/env bash
# systemd 가 평일 07:00 에 실행 — 19:00 에 스스로 끝난다 (중계와 같은 가상환경 .venv 사용)
set -uo pipefail
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$DIR" || exit 1
mkdir -p logs
exec >> logs/disclosures.log 2>&1
git pull --ff-only -q || echo "⚠️ git pull 실패 — 기존 코드로 실행"
export PYTHONIOENCODING=utf-8 PYTHONUNBUFFERED=1
exec .venv/bin/python src/data/collectors/watch_disclosures.py
