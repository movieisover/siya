#!/usr/bin/env bash
# 시야 공시 2분 수집 — 서울 서버에 1회 설치 (setup.sh 가 끝나 있어야 함)
#   cd ~/siya && git pull && bash deploy/server/setup_disclosures.sh
# DART 인증키가 .env 에 없으면 화면에 보이지 않게 입력받아 저장한다. 다시 실행해도 안전하다.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
ENV="$DIR/.env"

if ! grep -qE '^[[:space:]]*DART_API_KEY[[:space:]]*=[[:space:]]*[0-9a-fA-F]{40}[[:space:]]*$' "$ENV"; then
  echo "DART 인증키(40자)를 한 번 붙여 넣고 Enter 를 누르세요. 화면에는 아무것도 보이지 않습니다."
  read -rsp "> " KEY </dev/tty; echo
  KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
  if ! [[ "$KEY" =~ ^[0-9a-fA-F]{40}$ ]]; then
    echo "❌ 40자 인증키가 아닙니다 (입력된 길이 ${#KEY}). 저장하지 않았습니다. 다시 실행해 주세요."; exit 1
  fi
  sed -i '/^[[:space:]]*DART_API_KEY[[:space:]]*=/d' "$ENV"
  [ -z "$(tail -c1 "$ENV")" ] || echo >> "$ENV"
  printf 'DART_API_KEY=%s\n' "$KEY" >> "$ENV"
  unset KEY
  echo "▶ 인증키 저장 완료"
fi

mkdir -p "$DIR/logs"
chmod +x "$DIR/deploy/server/run_disclosures.sh"
echo "▶ 한 번 받아 보기"
PYTHONIOENCODING=utf-8 "$DIR/.venv/bin/python" "$DIR/src/data/collectors/watch_disclosures.py" --once

echo "▶ systemd 등록 (평일 07:00~19:00, 2분 간격)"
sed "s#__USER__#$USER#g; s#__DIR__#$DIR#g" "$DIR/deploy/server/siya-disclosure.service" | sudo tee /etc/systemd/system/siya-disclosure.service >/dev/null
sudo cp "$DIR/deploy/server/siya-disclosure.timer" /etc/systemd/system/siya-disclosure.timer
sudo systemctl daemon-reload
sudo systemctl enable --now siya-disclosure.timer
systemctl list-timers 'siya-*' --no-pager
echo "✅ 설치 완료. 로그: tail -f $DIR/logs/disclosures.log"
