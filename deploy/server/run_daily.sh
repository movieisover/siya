#!/usr/bin/env bash
# systemd 가 평일 16:00 에 실행 — 최신 코드를 받은 뒤 환율 → 일일 수집 순서로 실행
set -uo pipefail
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$DIR" || exit 1
mkdir -p logs
exec >> logs/daily_update.log 2>&1
export PYTHONIOENCODING=utf-8 PYTHONUNBUFFERED=1
PY="$DIR/.venv-daily/bin/python"

echo "=== $(date '+%F %T') 시작 ==="
git pull --ff-only -q && echo "git pull: $(git log -1 --format='%h %s')" || echo "⚠️ git pull 실패 — 기존 코드로 실행"
"$DIR/.venv-daily/bin/pip" install -q -r deploy/server/requirements-daily.txt || echo "⚠️ 패키지 갱신 실패 — 기존 패키지로 실행"

# 환율은 보조지표 — 실패해도 일일 수집은 계속한다 (--days 10 으로 겹쳐 받아 다음 날 자동 만회)
"$PY" src/data/collectors/collect_fx.py --days 10 || echo "⚠️ 환율 수집 실패 — 일일 수집은 계속"

"$PY" src/data/collectors/daily_update.py
rc=$?
echo "=== $(date '+%F %T') 종료 (코드 $rc) ==="
exit $rc
