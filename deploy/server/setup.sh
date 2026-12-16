#!/usr/bin/env bash
# 시야 실시간 중계 — 서울 클라우드 서버(Ubuntu) 1회 설치
#   curl -fsSL https://raw.githubusercontent.com/movieisover/siya/main/deploy/server/setup.sh | bash
# 하는 일: 시간대 KST · python/git 설치 · 저장소 받기 · 가상환경 · systemd 서비스+타이머(평일 08:35) 등록
set -euo pipefail
REPO_URL="https://github.com/movieisover/siya.git"
DIR="$HOME/siya"

echo "▶ 시간대 Asia/Seoul"
sudo timedatectl set-timezone Asia/Seoul

echo "▶ 패키지 설치"
sudo apt-get update -qq
sudo apt-get install -y -qq python3-venv python3-pip git >/dev/null

echo "▶ 저장소"
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull --ff-only; else git clone -q "$REPO_URL" "$DIR"; fi

echo "▶ 가상환경"
python3 -m venv "$DIR/.venv"
"$DIR/.venv/bin/pip" install -q --upgrade pip
"$DIR/.venv/bin/pip" install -q -r "$DIR/deploy/server/requirements-live.txt"
mkdir -p "$DIR/logs"
chmod +x "$DIR/deploy/server/run_live.sh"

echo "▶ systemd 등록 (평일 08:35 KST 시작, 15:40 스스로 종료)"
sed "s#__USER__#$USER#g; s#__DIR__#$DIR#g" "$DIR/deploy/server/siya-live.service" | sudo tee /etc/systemd/system/siya-live.service >/dev/null
sudo cp "$DIR/deploy/server/siya-live.timer" /etc/systemd/system/siya-live.timer
sudo systemctl daemon-reload
sudo systemctl enable --now siya-live.timer

if [ ! -f "$DIR/.env" ]; then
  echo ""
  echo "⚠️  아직 .env 가 없습니다. 다음 명령으로 만들고 4줄을 붙여 넣으세요:"
  echo "    nano $DIR/.env"
  echo "    KIS_APP_KEY=... / KIS_APP_SECRET=... / SUPABASE_URL=... / SUPABASE_SERVICE_KEY=..."
fi
echo ""
echo "✅ 설치 완료. 연결 점검:  $DIR/.venv/bin/python $DIR/src/live/live_relay.py --force --no-write"
