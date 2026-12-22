"""
시야 (Siya) — DART 공시 2분 간격 수집 (AWS 서울 서버, 2026-12-22)

평일 07:00 시작 → 19:00 스스로 종료 (siya-disclosure.timer). 새 공시만 저장하므로
disclosures.collected_at(최초 저장 시각, 재수집해도 안 바뀜) ≈ 공시가 올라온 시각(최대 2분 늦음)이다.
DART 목록 API 에는 접수 '시각'이 없어 이 값으로 화면에 시각을 표시한다.

호출량: 최신순 100건씩 받아 이미 아는 공시만 나오면 멈춘다 → 평소 1콜/회, 하루 약 400콜 (한도 1만).
시작할 때와 18:30 이후 한 번은 최근 3영업일을 끝까지 다시 받아 빠진 것을 메운다.

실행: python src/data/collectors/watch_disclosures.py          # 07~19시 반복
      python src/data/collectors/watch_disclosures.py --once   # 한 번만 (점검용)
"""
import os
import sys
import time
import argparse
from datetime import datetime, timedelta, timezone

import requests
from dotenv import load_dotenv

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
load_dotenv(os.path.join(HERE, '..', '..', '..', '.env'))

LIST_URL = "https://opendart.fss.or.kr/api/list.json"
REPORT_URL = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo={}"
KST = timezone(timedelta(hours=9))
EVERY = 120                 # 초
END_HOUR = 19
FULL_AGAIN = (18, 30)       # 이 시각 이후 한 번 전체 재확인


def now():
    return datetime.now(KST)


def log(msg):
    print(f"[{now():%m-%d %H:%M:%S}] {msg}", flush=True)


def to_row(r):
    """DART 목록 항목 → disclosures 행. 접수번호가 없으면 None"""
    no = (r.get('rcept_no') or '').strip()
    if not no:
        return None
    d = (r.get('rcept_dt') or '').strip()
    code = (r.get('stock_code') or '').strip()
    return {
        'rcept_no': no,
        'corp_code': (r.get('corp_code') or '').strip() or None,
        'stock_code': code if len(code) == 6 else None,      # 비상장사는 빈칸으로 온다
        'corp_name': (r.get('corp_name') or '').strip(),
        'report_name': ' '.join((r.get('report_nm') or '').split()),
        'rcept_date': f"{d[:4]}-{d[4:6]}-{d[6:8]}" if len(d) == 8 else now().strftime('%Y-%m-%d'),
        'flr_name': (r.get('flr_nm') or '').strip() or None,
        'dart_url': REPORT_URL.format(no),
    }


def business_days(n, today):
    out, d = [], today
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d -= timedelta(days=1)
    return out


class Watcher:
    def __init__(self, sb, key, get=requests.get):
        self.sb, self.key, self.get = sb, key, get
        self.known = set()

    def load_known(self, since):
        off = 0
        while True:      # 핵심규칙 13: PK 정렬
            rows = (self.sb.table('disclosures').select('rcept_no').gte('rcept_date', since)
                    .order('id').range(off, off + 999).execute()).data
            self.known |= {r['rcept_no'] for r in rows}
            if len(rows) < 1000:
                return
            off += 1000

    def page(self, bgn, end, no):
        r = self.get(LIST_URL, timeout=(10, 30), params={
            'crtfc_key': self.key, 'bgn_de': bgn, 'end_de': end, 'page_no': no, 'page_count': 100,
            'sort': 'date', 'sort_mth': 'desc', 'last_reprt_at': 'N'})
        r.raise_for_status()
        d = r.json()
        if d.get('status') == '013':                 # 조회된 데이터 없음
            return [], 0
        if d.get('status') != '000':
            raise RuntimeError(f"DART {d.get('status')}: {d.get('message')}")
        return d.get('list') or [], int(d.get('total_page') or 1)

    def poll(self, bgn, end, full=False):
        """새 공시 저장 → 저장 건수. full=False 면 아는 공시만 있는 쪽에서 멈춘다"""
        new, no = [], 1
        while True:
            items, total = self.page(bgn, end, no)
            rows = [x for x in map(to_row, items) if x and x['rcept_no'] not in self.known]
            new += rows
            if no >= total or (not full and not rows):
                break
            no += 1
            time.sleep(0.2)
        # 한 묶음은 collected_at 이 같으므로 먼저 접수된 것부터 넣어 id 순서로도 구분되게 한다
        uniq = sorted({x['rcept_no']: x for x in new}.values(), key=lambda x: x['rcept_no'])
        for i in range(0, len(uniq), 200):
            self.sb.table('disclosures').upsert(uniq[i:i + 200], on_conflict='rcept_no', ignore_duplicates=True).execute()
        self.known |= {x['rcept_no'] for x in uniq}
        return len(uniq)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--once', action='store_true')
    args = ap.parse_args()
    key = os.getenv('DART_API_KEY')
    if not key:
        sys.exit('❌ .env 에 DART_API_KEY 가 없습니다.')
    from utils import get_supabase
    w = Watcher(get_supabase(), key)

    start = business_days(3, now())[-1]
    w.load_known(start.strftime('%Y-%m-%d'))
    log(f"공시 수집 시작 — {start:%m/%d} 이후 저장된 공시 {len(w.known)}건")
    full, evening_done, saved, errors = True, False, 0, 0
    while True:
        t = now()
        if not evening_done and (t.hour, t.minute) >= FULL_AGAIN:
            full = evening_done = True
        try:
            n = w.poll((start if full else t).strftime('%Y%m%d'), t.strftime('%Y%m%d'), full)
            saved += n
            if n or full:
                log(f"새 공시 {n}건 저장{' (전체 확인)' if full else ''} · 오늘 누계 {saved}건")
            full, errors = False, 0
        except Exception as e:
            errors += 1
            # 접속 주소에 인증키가 들어 있으므로 예외 내용은 찍지 않는다
            log(f"⚠️ 수집 실패({errors}회 연속): {e if isinstance(e, RuntimeError) else e.__class__.__name__}")
            if args.once:
                sys.exit(1)
        if args.once or now().hour >= END_HOUR:
            break
        time.sleep(EVERY)
    log(f"종료 — 오늘 새 공시 {saved}건")


if __name__ == '__main__':
    main()
