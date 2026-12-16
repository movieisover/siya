#!/usr/bin/env bash
# 시야 일일 수집 — 서울 서버에 1회 설치 (먼저 setup.sh 가 끝나 있어야 함)
#   bash ~/siya/deploy/server/setup_daily.sh
# 하는 일: 스왑 1GB · 전용 가상환경(.venv-daily, 중계와 분리) · systemd 타이머(평일 16:00) 등록
set -euo pipefail
DIR="$(cd "$(dirname "$0")/../.." && pwd)"

for k in SUPABASE_URL SUPABASE_SERVICE_KEY KIS_APP_KEY KIS_APP_SECRET ECOS_API_KEY; do
  grep -qE "^[[:space:]]*$k[[:space:]]*=[[:space:]]*[^[:space:]]" "$DIR/.env" 2>/dev/null \
    || { echo "❌ .env 에 $k 가 없습니다. 추가한 뒤 다시 실행하세요: nano $DIR/.env"; exit 1; }
done

if [ ! -e /swapfile ]; then
  echo "▶ 스왑 1GB (메모리 부족으로 강제 종료되는 것 방지)"
  sudo fallocate -l 1G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "▶ 가상환경 (.venv-daily)"
[ -d "$DIR/.venv-daily" ] || python3 -m venv "$DIR/.venv-daily"
"$DIR/.venv-daily/bin/pip" install -q --upgrade pip
"$DIR/.venv-daily/bin/pip" install -q -r "$DIR/deploy/server/requirements-daily.txt"
mkdir -p "$DIR/logs"
chmod +x "$DIR/deploy/server/run_daily.sh"

echo "▶ systemd 등록 (평일 16:00 KST)"
sed "s#__USER__#$USER#g; s#__DIR__#$DIR#g" "$DIR/deploy/server/siya-daily.service" | sudo tee /etc/systemd/system/siya-daily.service >/dev/null
sudo cp "$DIR/deploy/server/siya-daily.timer" /etc/systemd/system/siya-daily.timer
sudo systemctl daemon-reload
sudo systemctl enable --now siya-daily.timer
systemctl list-timers 'siya-*' --no-pager
echo "✅ 설치 완료. 로그: tail -f $DIR/logs/daily_update.log"
