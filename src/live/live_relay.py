"""
시야 (Siya) — 실시간 시장 대시보드 중계 프로그램 (A안, 사내 이용)

KIS 실시간 시세는 해외 클라우드 IP에서 차단되므로(핵심규칙 10) 국내 IP의 집 PC에서 장중에 실행한다.

  KIS 웹소켓 ─┬─ H0STCNT0 종목 실시간 체결가 (사용자들이 고른 종목, 최대 39건)
             └─ H0UPPGM0 코스피·코스닥 프로그램매매 (2건)        ← 앱키당 등록 한도 41건
  KIS REST  ── 전 종목 장중 순회(30종목/콜, 약 30~40초 한 바퀴 → 테마·스크리너·관심종목 장중 시세)
            ── 지수·코스피200 선물·달러선물(원/달러)·투자자별 순매수·업종/테마 강약·등락률 순위·한도 초과 종목
        │
        ▼
  Supabase ─┬─ Broadcast 'siya:live' (1초마다 바뀐 값만) → 시야 화면 즉시 반영
            └─ live_quotes / live_market 테이블 (5초마다) → 처음 연 화면·재접속용 스냅샷

실행 (집 PC, 아나콘다 프롬프트):
  conda activate siya && set PYTHONIOENCODING=utf-8
  python src/live/live_relay.py            # 장 시간(08:40~15:40)에만 동작, 끝나면 자동 종료
  python src/live/live_relay.py --force    # 장외 시간에도 강제 실행 (연결 점검용)
  python src/live/live_relay.py --no-write # DB·화면 전송 없이 수신 내용만 출력 (점검용)
자동 실행: Windows 작업 스케줄러 평일 08:35 — 창 없이(pythonw) 돌리려면
  pythonw.exe src/live/live_relay.py --log-file logs/live_relay.log  (setup_live_task.ps1 이 등록)
"""

import os
import sys
import io
import json
import time
import asyncio
import zipfile
import argparse
import threading
import traceback
from datetime import datetime, timedelta, timezone

import requests
import websockets

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'data', 'collectors'))

import kis_api                        # noqa: E402  (토큰 공유·REST 호출·0.4초 간격)
from utils import get_supabase        # noqa: E402
import kis_live_parse as P            # noqa: E402
import minute_bars as MB              # noqa: E402
from regular_close import build_price_rows   # noqa: E402

# ── KIS REST: 여러 스레드가 동시에 호출해도 '시작 간격'만 지키는 제한기 + 토큰 캐시 ──
# kis_api.kis_get 은 호출마다 DB에서 토큰을 읽고(왕복 지연) 전역 변수로 간격을 재서 스레드 안전하지 않다.
# 12-16 장중 실측: 순차 호출 시 응답 0.5~0.9초 → 한 바퀴 88초. 동시 3개 + 토큰 캐시로 해결.
class _StartLimiter:
    def __init__(self, interval):
        self.interval = interval
        self.lock = threading.Lock()
        self.next_at = 0.0

    def wait(self):
        with self.lock:
            now = time.time()
            start = max(now, self.next_at)
            self.next_at = start + self.interval
        delay = start - time.time()
        if delay > 0:
            time.sleep(delay)


_LIMIT = None
_orig_kis_get = kis_api.kis_get
_orig_get_token = kis_api.get_access_token
_tok = {"v": None, "t": 0.0}
_tok_lock = threading.Lock()


def _cached_token():
    with _tok_lock:
        if _tok["v"] and time.time() - _tok["t"] < 600:
            return _tok["v"]
        v = _orig_get_token()
        if v:
            _tok.update(v=v, t=time.time())
        return v


def _limited_kis_get(endpoint, tr_id, params):
    _LIMIT.wait()
    return _orig_kis_get(endpoint, tr_id, params)


def install_rest_limiter(interval):
    global _LIMIT
    _LIMIT = _StartLimiter(interval)
    kis_api._MIN_INTERVAL = 0            # 간격은 _StartLimiter 가 지킨다
    kis_api.get_access_token = _cached_token
    kis_api.kis_get = _limited_kis_get


KST = timezone(timedelta(hours=9))
WS_URL = "ws://ops.koreainvestment.com:21000/tryitout"
FUTURES_MASTER_URL = "https://new.real.download.dws.co.kr/common/master/fo_idx_code_mts.mst.zip"
STOCK_MASTER_URLS = {"K": "https://new.real.download.dws.co.kr/common/master/kospi_code.mst.zip",
                     "Q": "https://new.real.download.dws.co.kr/common/master/kosdaq_code.mst.zip"}
COMMODITY_MASTER_URL = "https://new.real.download.dws.co.kr/common/master/fo_com_code.mst.zip"
TOPIC = "siya:live"

WS_LIMIT = 41                  # KIS 웹소켓 등록 한도 (앱키당)
PROGRAM_INDEXES = ["0001", "1001"]
STOCK_WS_SLOTS = WS_LIMIT - len(PROGRAM_INDEXES)   # = 39 → 사용자별 상한과 동일 (DB 트리거)

OPEN_AT = (8, 40)              # 장 시작 전 준비
CLOSE_AT = (15, 40)            # 장 마감(15:30) + 동시호가 반영 여유

# REST 호출 간격(초). KIS 실전 한도는 초당 약 20건 — daily_update(0.4초)와 겹쳐도 합계 초당 10건 안쪽.
REST_INTERVAL = float(os.getenv("LIVE_REST_INTERVAL", "0.12"))   # 12-16 실측: 0.25초에서 한 바퀴 69초(응답 지연 포함) → 0.12초
SWEEP = os.getenv("LIVE_SWEEP", "1") != "0"      # 전 종목 장중 순회 (테마·스크리너 장중 시세용)
SWEEP_WORKERS = int(os.getenv("LIVE_SWEEP_WORKERS", "3"))   # 전 종목 순회 동시 호출 수

BROADCAST_EVERY = 1.0          # 초
DB_EVERY = 5.0
WATCHLIST_EVERY = 30.0
BARS_EVERY = 15.0              # 1분봉 저장 간격 (진행 중인 봉 포함)
VERSION = "2026-12-30a"


def now_kst():
    return datetime.now(KST)


def in_session():
    t = now_kst()
    if t.weekday() >= 5:
        return False
    hm = (t.hour, t.minute)
    return OPEN_AT <= hm < CLOSE_AT


def log(msg):
    print(f"[{now_kst():%H:%M:%S}] {msg}", flush=True)


# ─────────────────────────────────────────────────────────────────────────────
# 공유 상태 (웹소켓 루프 · REST 스레드 · 전송 루프가 함께 쓴다)
# ─────────────────────────────────────────────────────────────────────────────
class State:
    def __init__(self):
        self.lock = threading.Lock()
        self.quotes = {}                 # code → row
        self.dirty_bc = set()            # 다음 브로드캐스트에 보낼 종목
        self.dirty_db = set()            # 다음 DB 저장에 보낼 종목
        self.market = {}                 # key → data
        self.mdirty_bc = set()
        self.mdirty_db = set()
        self.ws_codes = []               # 웹소켓으로 받는 종목
        self.rest_codes = []             # 한도 초과로 REST 로 받는 종목
        self.ws_connected = False
        self.lags = []                   # 최근 체결 지연(초)
        self.last_tick = None
        self.errors = 0
        self.sweep_sec = None
        self.sweep_rounds = 0
        self.started_at = now_kst().isoformat()
        self.bars = MB.MinuteBars()      # 등록 종목 1분봉
        self.names = {}                  # 종목코드 → 이름 (대표 종목 표시용)

    def put_quote(self, row):
        code = row.get("stock_code")
        if not code or row.get("price") is None:
            return
        row["updated_at"] = datetime.now(timezone.utc).isoformat()
        with self.lock:
            prev = self.quotes.get(code)
            # REST 값이 웹소켓 값을 덮어쓰지 않게 (웹소켓 종목은 웹소켓이 우선)
            if prev and prev.get("source") == "ws" and row["source"] == "rest" and code in self.ws_codes:
                return
            self.quotes[code] = row
            self.dirty_bc.add(code)
            self.dirty_db.add(code)
        n = now_kst()
        m = MB.minute_of(row.get("exec_time")) if row["source"] == "ws" else n.hour * 60 + n.minute
        self.bars.add(code, row["price"], row.get("volume"), m)

    def put_sweep(self, rows):
        """전 종목 순회 결과 — DB 스냅샷에만 쓴다(브로드캐스트 안 함). 웹소켓·초과 조회 종목은 건너뛴다."""
        ts = datetime.now(timezone.utc).isoformat()
        with self.lock:
            live = set(self.ws_codes) | set(self.rest_codes)
            for row in rows:
                code = row.get("stock_code")
                if not code or row.get("price") is None or code in live:
                    continue
                row["updated_at"] = ts
                row["source"] = "swp"
                self.quotes[code] = row
                self.dirty_db.add(code)

    def put_market(self, key, data):
        with self.lock:
            self.market[key] = data
            self.mdirty_bc.add(key)
            self.mdirty_db.add(key)

    def take(self, kind):
        with self.lock:
            if kind == "bc":
                q = [self.quotes[c] for c in self.dirty_bc]
                m = {k: self.market[k] for k in self.mdirty_bc}
                self.dirty_bc.clear(); self.mdirty_bc.clear()
            else:
                q = [self.quotes[c] for c in self.dirty_db]
                m = {k: self.market[k] for k in self.mdirty_db}
                self.dirty_db.clear(); self.mdirty_db.clear()
        return q, m


S = State()


# ─────────────────────────────────────────────────────────────────────────────
# Supabase
# ─────────────────────────────────────────────────────────────────────────────
class Sink:
    def __init__(self, write=True):
        self.write = write
        self.sb = get_supabase()
        self.url = os.getenv("SUPABASE_URL").rstrip("/")
        self.key = os.getenv("SUPABASE_SERVICE_KEY")

    def broadcast(self, payload):
        if not self.write:
            return
        body = {"messages": [{"topic": TOPIC, "event": "tick", "payload": payload, "private": True}]}
        try:
            r = requests.post(f"{self.url}/realtime/v1/api/broadcast", json=body, timeout=(3, 5),
                              headers={"apikey": self.key, "Authorization": f"Bearer {self.key}"})
            if r.status_code >= 300:
                log(f"⚠️ 브로드캐스트 실패 {r.status_code}: {r.text[:120]}")
        except requests.RequestException as e:
            log(f"⚠️ 브로드캐스트 오류: {e.__class__.__name__}")

    def save(self, quotes, market):
        if not self.write:
            return
        try:
            for i in range(0, len(quotes), 500):
                self.sb.table("live_quotes").upsert(quotes[i:i + 500], on_conflict="stock_code").execute()
            if market:
                ts = datetime.now(timezone.utc).isoformat()
                rows = [{"key": k, "data": v, "updated_at": ts} for k, v in market.items()]
                self.sb.table("live_market").upsert(rows, on_conflict="key").execute()
        except Exception as e:
            S.errors += 1
            log(f"⚠️ DB 저장 오류: {e.__class__.__name__}: {str(e)[:120]}")

    # ── 당일 종가 (price_daily) ──
    def save_closes(self, rows):
        """저장한 행 수. 실패해도 16:00 일일 수집이 빠진 종목을 KIS 일봉으로 채운다"""
        saved = 0
        if not self.write:
            return saved
        for i in range(0, len(rows), 500):
            part = rows[i:i + 500]
            for attempt in (1, 2, 3):
                try:
                    self.sb.table("price_daily").upsert(part, on_conflict="stock_code,trade_date").execute()
                    saved += len(part)
                    break
                except Exception as e:
                    log(f"⚠️ 종가 저장 오류 ({attempt}/3): {e.__class__.__name__}: {str(e)[:120]}")
                    time.sleep(2)
        return saved

    # ── 1분봉 (live_minutes — 당일치만) ──
    def save_bars(self, rows):
        if not self.write or not rows:
            return
        day = now_kst().replace(hour=0, minute=0, second=0, microsecond=0)
        data = {}
        for c, m, o, h, l, cl, v in rows:      # 같은 봉이 두 번 있으면 뒤의 값(최신)만
            data[(c, m)] = {"stock_code": c, "minute": (day + timedelta(minutes=m)).isoformat(),
                            "open": o, "high": h, "low": l, "close": cl, "volume": v}
        data = list(data.values())
        try:
            for i in range(0, len(data), 500):
                self.sb.table("live_minutes").upsert(data[i:i + 500], on_conflict="stock_code,minute").execute()
        except Exception as e:
            S.errors += 1
            log(f"⚠️ 1분봉 저장 오류: {e.__class__.__name__}: {str(e)[:120]}")

    def clear_old_bars(self):
        if not self.write:
            return
        day = now_kst().replace(hour=0, minute=0, second=0, microsecond=0)
        try:
            self.sb.table("live_minutes").delete().lt("minute", day.isoformat()).execute()
        except Exception as e:
            log(f"⚠️ 지난 1분봉 정리 실패: {e.__class__.__name__}: {str(e)[:120]}")

    def load_watch_union(self):
        """모든 사용자의 실시간 종목 합집합. 많이 고른 종목 → 먼저 등록된 종목 순 (규칙 13: PK 정렬)"""
        rows, off = [], 0
        while True:
            res = (self.sb.table("live_watchlist").select("user_id, stock_code, added_at")
                   .order("user_id").order("stock_code").range(off, off + 999).execute())
            rows += res.data
            if len(res.data) < 1000:
                break
            off += 1000
        score = {}
        for r in rows:
            c = r["stock_code"]
            cnt, first = score.get(c, (0, r["added_at"]))
            score[c] = (cnt + 1, min(first, r["added_at"]))
        return [c for c, _ in sorted(score.items(), key=lambda kv: (-kv[1][0], kv[1][1], kv[0]))]

    def load_all_codes(self):
        """전 종목(상장 중) 코드 — 규칙 13: PK 정렬"""
        codes, off = [], 0
        while True:
            res = (self.sb.table("stocks").select("stock_code, stock_name").eq("is_active", True)
                   .order("stock_code").range(off, off + 999).execute())
            codes += [r["stock_code"] for r in res.data]
            S.names.update({r["stock_code"]: r["stock_name"] for r in res.data})
            if len(res.data) < 1000:
                break
            off += 1000
        return codes

    def load_themes(self):
        """기본 테마 → 종목 매핑 (테마 강약 계산용)"""
        themes = {t["theme_id"]: t["theme_name"] for t in
                  self.sb.table("themes").select("theme_id, theme_name").eq("is_active", True)
                  .order("theme_id").execute().data}
        members, off = {}, 0
        while True:
            res = (self.sb.table("stock_themes").select("id, stock_code, theme_id")
                   .order("id").range(off, off + 999).execute())
            for r in res.data:
                if r["theme_id"] in themes:
                    members.setdefault(themes[r["theme_id"]], []).append(r["stock_code"])
            if len(res.data) < 1000:
                break
            off += 1000
        return members


# ─────────────────────────────────────────────────────────────────────────────
# KIS REST (별도 스레드에서 순차 호출 — kis_api 가 0.4초 간격을 지킨다)
# ─────────────────────────────────────────────────────────────────────────────
Q = "/uapi/domestic-stock/v1/quotations"


def rest_multprice(codes):
    out = []
    for i in range(0, len(codes), 30):
        chunk = codes[i:i + 30]
        params = {}
        for n, c in enumerate(chunk, 1):
            params[f"FID_COND_MRKT_DIV_CODE_{n}"] = "J"
            params[f"FID_INPUT_ISCD_{n}"] = c
        d = kis_api.kis_get(f"{Q}/intstock-multprice", "FHKST11300006", params)
        if d:
            out += [P.quote_from_multprice(r) for r in (d.get("output") or [])]
    return out


def load_sector_members():
    """업종지수 → 종목코드 (KIS 종목 마스터). 실패하면 빈 값 — 대표 종목 칸만 비고 나머지는 정상"""
    out = {}
    for mk, url in STOCK_MASTER_URLS.items():
        try:
            r = requests.get(url, timeout=(5, 30))
            r.raise_for_status()
            z = zipfile.ZipFile(io.BytesIO(r.content))
            text = z.read(z.namelist()[0]).decode("cp949", errors="replace")
            m = P.sector_members_from_master(text.split("\n"), mk)
            log(f"업종 종목 분류 {'코스피' if mk == 'K' else '코스닥'}: 업종 {len(m)}개 · 종목 {len({c for v in m.values() for c in v})}개")
            out.update(m)
        except Exception as e:
            log(f"⚠️ 업종 종목 분류 실패({mk}): {e.__class__.__name__}: {str(e)[:100]}")
    return out


class BarBackfill(threading.Thread):
    """장중에 새로 등록된 종목·중계 재시작 때 그날 앞부분 1분봉을 채운다 (30개씩 거꾸로, 종목당 최대 13회)"""

    def __init__(self, sink):
        super().__init__(daemon=True)
        self.sink = sink
        self.stop = threading.Event()
        self.done = set()

    def fill(self, code):
        n = now_kst()
        today = n.strftime("%Y%m%d")
        m = min(n.hour * 60 + n.minute, MB.CLOSE_MIN)
        rows = []
        while m >= MB.OPEN_MIN and not self.stop.is_set():
            d = kis_api.kis_get(f"{Q}/inquire-time-itemchartprice", "FHKST03010200", {
                "FID_COND_MRKT_DIV_CODE": "J", "FID_INPUT_ISCD": code,
                "FID_INPUT_HOUR_1": f"{m // 60:02d}{m % 60:02d}00", "FID_PW_DATA_INCU_YN": "N", "FID_ETC_CLS_CODE": ""})
            got = MB.bars_from_rest(code, (d or {}).get("output2"), today)
            if not got:
                break
            rows += got
            first = min(b[1] for b in got)
            if first >= m:
                break
            m = first - 1
            time.sleep(0.3)                     # 시세 순회에 자리를 양보
        now_m = now_kst().hour * 60 + now_kst().minute
        self.sink.save_bars([b for b in rows if b[1] < now_m])   # 진행 중인 봉은 체결로 만든 값이 우선

    def run(self):
        while not self.stop.is_set():
            n = now_kst()
            # 09:01 이전 등록분은 체결로 처음부터 만들어지므로 채울 것이 없다
            if n.hour * 60 + n.minute < MB.OPEN_MIN + 1:
                self.done |= set(S.ws_codes) | set(S.rest_codes)
            else:
                for code in [c for c in S.ws_codes + S.rest_codes if c not in self.done]:
                    try:
                        self.fill(code)
                    except Exception as e:
                        S.errors += 1
                        log(f"⚠️ 1분봉 채우기 오류 {code}: {e.__class__.__name__}: {str(e)[:100]}")
                    self.done.add(code)
                    if self.stop.is_set():
                        break
            self.stop.wait(5)


class RestWorker(threading.Thread):
    def __init__(self, sink, futures_code, usd_code=None):
        super().__init__(daemon=True)
        self.sink = sink
        self.fut = futures_code
        self.usd = usd_code
        self.usd_div = None          # 상품선물 시장구분 코드 (CF 우선, 안 되면 F) — 첫 성공 값을 기억
        self.stop = threading.Event()
        self.themes = {}
        self.theme_quotes = {}
        self.sector_members = {}
        self.next = {}

    def due(self, name, every):
        t = time.time()
        if t >= self.next.get(name, 0):
            self.next[name] = t + every
            return True
        return False

    def run(self):
        while not self.stop.is_set():
            try:
                self.tick()
            except Exception as e:
                S.errors += 1
                log(f"⚠️ REST 오류: {e.__class__.__name__}: {e}")
                traceback.print_exc()
                time.sleep(3)
            time.sleep(0.2)

    def tick(self):
        # 지수 (5초)
        if self.due("index", 5):
            idx = {}
            for code in ("0001", "1001", "2001"):
                d = kis_api.kis_get(f"{Q}/inquire-index-price", "FHPUP02100000",
                                    {"FID_COND_MRKT_DIV_CODE": "U", "FID_INPUT_ISCD": code})
                if d and d.get("output"):
                    idx[code] = P.index_from_rest(code, d["output"])
            if idx:
                S.put_market("indices", idx)

        # 한도 초과 종목 (3초)
        if S.rest_codes and self.due("overflow", 3):
            for q in rest_multprice(list(S.rest_codes)):
                S.put_quote(q)

        # 코스피200 선물 (10초)
        if self.fut and self.due("futures", 10):
            d = kis_api.kis_get("/uapi/domestic-futureoption/v1/quotations/inquire-price", "FHMIF10000000",
                                {"FID_COND_MRKT_DIV_CODE": "F", "FID_INPUT_ISCD": self.fut})
            if d and d.get("output1"):
                S.put_market("futures", P.futures_from_rest(self.fut, d["output1"]))

        # 원/달러: KRX 미국달러선물 근월물 (5초) — 현물환율 실시간은 무료 경로가 없어 선물로 대신한다
        if self.usd and self.due("usd", 5):
            for div in ([self.usd_div] if self.usd_div else ["CF", "F"]):
                d = kis_api.kis_get("/uapi/domestic-futureoption/v1/quotations/inquire-price", "FHMIF10000000",
                                    {"FID_COND_MRKT_DIV_CODE": div, "FID_INPUT_ISCD": self.usd})
                if d and d.get("output1") and P.num(d["output1"].get("futs_prpr")):
                    if not self.usd_div:
                        self.usd_div = div
                        log(f"달러선물 조회 시장구분 = {div}")
                    S.put_market("usd", P.futures_from_rest(self.usd, d["output1"], value_div=1_000_000))
                    break
            else:
                if not self.usd_div and self.due("usd_warn", 600):
                    log("⚠️ 달러선물 시세 조회 실패 — 화면은 일간 매매기준율로 표시")

        # 투자자별 순매수 (30초): 코스피·코스닥·선물
        if self.due("investor", 30):
            inv = {}
            for key, a, b in (("kospi", "KSP", "0001"), ("kosdaq", "KSQ", "1001"), ("futures", "K2I", "F001")):
                d = kis_api.kis_get(f"{Q}/inquire-investor-time-by-market", "FHPTJ04030000",
                                    {"FID_INPUT_ISCD": a, "FID_INPUT_ISCD_2": b})
                if d:
                    inv[key] = P.investor_from_rest(d.get("output") or d.get("output1"))
            if inv:
                S.put_market("investors", inv)

        # 업종 강약 (60초)
        if self.due("sectors", 60):
            strong, weak = [], []
            for market, (code, cls, kinds) in P.SECTOR_QUERIES.items():
                rows = []
                for kind in kinds:
                    d = kis_api.kis_get(f"{Q}/inquire-index-category-price", "FHPUP02140000",
                                        {"FID_COND_MRKT_DIV_CODE": "U", "FID_INPUT_ISCD": code,
                                         "FID_COND_SCR_DIV_CODE": "20214", "FID_MRKT_CLS_CODE": cls,
                                         "FID_BLNG_CLS_CODE": kind})
                    rows += (d or {}).get("output2") or []
                s, w = P.sectors_from_rest(market, rows, top=5)
                strong += s; weak += w
            strong.sort(key=lambda x: x["change_rate"], reverse=True)
            weak.sort(key=lambda x: x["change_rate"])
            if strong or weak:
                strong, weak = strong[:5], weak[:5]
                data = {"strong": strong, "weak": weak}
                if not self.sector_members and self.due("sector_members", 600):
                    self.sector_members = load_sector_members()
                if self.sector_members and S.sweep_rounds > 0:
                    with S.lock:
                        quotes = dict(S.quotes)
                    data["leaders_up"] = P.leaders(strong, self.sector_members, quotes, S.names, "up")
                    data["leaders_down"] = P.leaders(weak, self.sector_members, quotes, S.names, "down")
                S.put_market("sectors", data)

        # 강세·약세 종목 (60초): 등락률 순위, 거래량 10만주 이상·ETF/우선주 등 제외
        if self.due("ranking", 60):
            res = {}
            for key, sort in (("up", "0"), ("down", "1")):
                d = kis_api.kis_get("/uapi/domestic-stock/v1/ranking/fluctuation", "FHPST01700000", {
                    "fid_cond_mrkt_div_code": "J", "fid_cond_scr_div_code": "20170",
                    "fid_input_iscd": "0000", "fid_rank_sort_cls_code": sort, "fid_input_cnt_1": "0",
                    "fid_prc_cls_code": "1", "fid_input_price_1": "", "fid_input_price_2": "",
                    "fid_vol_cnt": "100000", "fid_trgt_cls_code": "0",
                    "fid_trgt_exls_cls_code": "1111111111", "fid_div_cls_code": "0",
                    "fid_rsfl_rate1": "", "fid_rsfl_rate2": ""})
                if d:
                    res[key] = P.ranking_from_rest(d.get("output"), top=10)
            if res:
                S.put_market("movers", res)

        # 테마 강약 (60초): 시야 기본 테마 종목 시세 → 테마 평균 등락률
        if (not SWEEP or S.sweep_rounds > 0) and self.due("themes", 60):   # 첫 순회가 끝난 뒤부터
            if not self.themes or self.due("theme_reload", 600):
                self.themes = self.sink.load_themes()
            if not SWEEP:   # 전 종목 순회를 끈 경우에만 테마 종목을 따로 조회
                codes = sorted({c for v in self.themes.values() for c in v})
                for q in rest_multprice(codes):
                    self.theme_quotes[q["stock_code"]] = q
            with S.lock:   # 순회·웹소켓 값 중 최신으로 덮는다
                for c, q in S.quotes.items():
                    self.theme_quotes[c] = q
            strong, weak = P.theme_strength(self.themes, self.theme_quotes)
            S.put_market("themes", {
                "strong": strong, "weak": weak,
                "leaders_up": P.leaders(strong, self.themes, self.theme_quotes, S.names, "up"),
                "leaders_down": P.leaders(weak, self.themes, self.theme_quotes, S.names, "down")})


# ─────────────────────────────────────────────────────────────────────────────
# KIS 웹소켓
# ─────────────────────────────────────────────────────────────────────────────
class SweepWorker(threading.Thread):
    """전 종목 장중 순회: 30종목/콜을 동시 SWEEP_WORKERS 개씩. 간격은 _StartLimiter 공용."""

    def __init__(self, sink):
        super().__init__(daemon=True)
        self.sink = sink
        self.stop = threading.Event()
        self.codes = []
        self.loaded_at = 0.0

    def run(self):
        from concurrent.futures import ThreadPoolExecutor, as_completed
        with ThreadPoolExecutor(max_workers=SWEEP_WORKERS) as pool:
            while not self.stop.is_set():
                try:
                    if not self.codes or time.time() - self.loaded_at > 3600:
                        self.codes = self.sink.load_all_codes()
                        self.loaded_at = time.time()
                        log(f"전 종목 순회 대상 {len(self.codes)}개 (동시 {SWEEP_WORKERS})")
                    t0 = time.time()
                    chunks = [self.codes[i:i + 30] for i in range(0, len(self.codes), 30)]
                    futs = [pool.submit(rest_multprice, c) for c in chunks]
                    for f in as_completed(futs):
                        if self.stop.is_set():
                            break
                        try:
                            S.put_sweep(f.result())
                        except Exception as e:
                            S.errors += 1
                            log(f"⚠️ 순회 조회 오류: {e.__class__.__name__}")
                    S.sweep_sec = round(time.time() - t0, 1)
                    S.sweep_rounds += 1
                except Exception as e:
                    S.errors += 1
                    log(f"⚠️ 순회 오류: {e.__class__.__name__}: {e}")
                    time.sleep(5)


def get_approval_key():
    r = requests.post("https://openapi.koreainvestment.com:9443/oauth2/Approval", timeout=(5, 15),
                      json={"grant_type": "client_credentials", "appkey": kis_api.APP_KEY,
                            "secretkey": kis_api.APP_SECRET})
    r.raise_for_status()
    return r.json()["approval_key"]


def sub_msg(key, tr_id, tr_key, on=True):
    return json.dumps({
        "header": {"approval_key": key, "custtype": "P", "tr_type": "1" if on else "2",
                   "content-type": "utf-8"},
        "body": {"input": {"tr_id": tr_id, "tr_key": tr_key}},
    })


class WsClient:
    def __init__(self):
        self.key = None
        self.ws = None
        self.subscribed = set()     # (tr_id, tr_key)
        self.want = set()
        self.rejected = set()       # 한도 초과 등으로 거부된 종목 → REST 로
        self.codes = []

    def desired(self, codes):
        self.codes = list(codes)
        want = {("H0UPPGM0", c) for c in PROGRAM_INDEXES}
        stocks = [c for c in codes if c not in self.rejected][:STOCK_WS_SLOTS]
        want |= {("H0STCNT0", c) for c in stocks}
        self.want = want
        S.ws_codes = stocks
        S.rest_codes = [c for c in codes if c not in stocks]

    async def sync(self):
        if not self.ws:
            return
        for tr, k in sorted(self.subscribed - self.want):
            await self.ws.send(sub_msg(self.key, tr, k, on=False))
            self.subscribed.discard((tr, k))
            await asyncio.sleep(0.05)
        for tr, k in sorted(self.want - self.subscribed):
            await self.ws.send(sub_msg(self.key, tr, k, on=True))
            self.subscribed.add((tr, k))
            await asyncio.sleep(0.05)

    def on_data(self, raw):
        res = P.split_realtime(raw)
        if not res:
            return
        tr_id, recs = res
        for r in recs:
            if tr_id == "H0STCNT0":
                q = P.quote_from_ws(r)
                S.put_quote(q)
                et = q.get("exec_time")
                if et and len(et) == 6:
                    n = now_kst()
                    t = n.replace(hour=int(et[:2]), minute=int(et[2:4]), second=int(et[4:]), microsecond=0)
                    lag = (n - t).total_seconds()
                    if -5 < lag < 600:
                        S.lags = (S.lags + [lag])[-200:]
                S.last_tick = now_kst().isoformat()
            elif tr_id == "H0UPPGM0":
                p = P.program_from_ws(r)
                with S.lock:
                    prog = dict(S.market.get("program", {}))
                prog[p["index"]] = p
                S.put_market("program", prog)

    async def on_control(self, raw):
        c = P.parse_control(raw)
        if not c:
            return
        if c["pingpong"]:
            await self.ws.pong(raw.encode() if isinstance(raw, str) else raw)
            return
        if c["ok"] is False:
            log(f"⚠️ 구독 거부 {c['tr_id']} {c['tr_key']}: {c['msg']}")
            if c["tr_id"] == "H0STCNT0" and c["tr_key"]:
                self.rejected.add(c["tr_key"])
                self.subscribed.discard(("H0STCNT0", c["tr_key"]))
                self.desired(self.codes)          # 거부 종목은 REST 조회로 넘긴다
                await self.sync()

    async def run(self, stop):
        backoff = 2
        while not stop.is_set():
            try:
                self.key = get_approval_key()
                async with websockets.connect(WS_URL, ping_interval=None, open_timeout=10, close_timeout=5) as ws:
                    self.ws, self.subscribed = ws, set()
                    S.ws_connected = True
                    log(f"✅ KIS 웹소켓 연결 — 종목 {len(S.ws_codes)}개 + 프로그램매매 {len(PROGRAM_INDEXES)}건 구독")
                    await self.sync()
                    backoff = 2
                    last_data = time.monotonic()
                    while not stop.is_set():
                        try:
                            raw = await asyncio.wait_for(ws.recv(), timeout=10)
                        except asyncio.TimeoutError:
                            raw = None
                        n = now_kst()
                        # 연결은 살아 있는데 체결만 안 오는 경우(2026-12-28 08:50~) → 끊고 다시 접속
                        silent = time.monotonic() - last_data
                        if not (raw and raw[0] in ("0", "1")) and P.is_silent(n.hour * 60 + n.minute, silent, len(S.ws_codes), MB.OPEN_MIN):
                            raise ConnectionError(f"{silent:.0f}초 동안 체결 수신 없음")
                        if raw is None:
                            continue
                        if raw and raw[0] in ("0", "1"):
                            last_data = time.monotonic()
                            self.on_data(raw)
                        else:
                            await self.on_control(raw)
            except Exception as e:
                S.errors += 1
                log(f"⚠️ 웹소켓 끊김: {e.__class__.__name__}: {str(e)[:120]} — {backoff}초 후 재연결")
            finally:
                S.ws_connected = False
                self.ws = None
            if stop.is_set():
                break
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 60)


# ─────────────────────────────────────────────────────────────────────────────
def find_futures_code():
    override = os.getenv("LIVE_FUTURES_CODE")
    if override:
        return override
    try:
        r = requests.get(FUTURES_MASTER_URL, timeout=(5, 30))
        r.raise_for_status()
        z = zipfile.ZipFile(io.BytesIO(r.content))
        text = z.read(z.namelist()[0]).decode("cp949", errors="replace")
        code = P.pick_front_futures(text.splitlines())
        log(f"코스피200 선물 최근월물: {code}")
        return code
    except Exception as e:
        log(f"⚠️ 선물 종목코드 확인 실패({e.__class__.__name__}) — 선물 지표 생략. "
            f".env 에 LIVE_FUTURES_CODE=코드 로 지정 가능")
        return None


def find_usd_futures_code():
    override = os.getenv("LIVE_USD_FUTURES_CODE")
    if override:
        return override
    try:
        r = requests.get(COMMODITY_MASTER_URL, timeout=(5, 30))
        r.raise_for_status()
        z = zipfile.ZipFile(io.BytesIO(r.content))
        text = z.read(z.namelist()[0]).decode("cp949", errors="replace")
        code = P.pick_usd_futures(text.splitlines())
        log(f"미국달러선물 최근월물: {code}")
        return code
    except Exception as e:
        log(f"⚠️ 달러선물 종목코드 확인 실패({e.__class__.__name__}) — 원/달러는 일간 값으로 표시. "
            f".env 에 LIVE_USD_FUTURES_CODE=코드 로 지정 가능")
        return None


def status_payload(ws):
    lag = sorted(S.lags)[len(S.lags) // 2] if S.lags else None
    return {
        "ws_connected": S.ws_connected,
        "ws_stocks": len(S.ws_codes),
        "rest_stocks": len(S.rest_codes),
        "rejected": sorted(ws.rejected),
        "lag_sec": lag,                      # 체결시각 → 수신 지연(중앙값, 초)
        "last_tick": S.last_tick,
        "errors": S.errors,
        "sweep_sec": S.sweep_sec,            # 전 종목 한 바퀴(초)
        "sweep_rounds": S.sweep_rounds,
        "started_at": S.started_at,
        "heartbeat": now_kst().isoformat(),
        "session_end": f"{CLOSE_AT[0]:02d}:{CLOSE_AT[1]:02d}",
        "version": VERSION,
    }


async def main_async(args):
    sink = Sink(write=not args.no_write)
    stop = asyncio.Event()
    ws = WsClient()

    codes = sink.load_watch_union()
    ws.desired(codes)
    log(f"실시간 종목 합계 {len(codes)}개 → 웹소켓 {len(S.ws_codes)} / REST {len(S.rest_codes)}")

    rest = RestWorker(sink, find_futures_code(), find_usd_futures_code())
    rest.start()
    sweep = SweepWorker(sink)
    if SWEEP:
        sweep.start()
    await asyncio.to_thread(sink.clear_old_bars)
    backfill = BarBackfill(sink)
    backfill.start()
    ws_task = asyncio.create_task(ws.run(stop))

    last_db = last_watch = last_bars = 0.0
    while True:
        await asyncio.sleep(BROADCAST_EVERY)
        t = time.time()

        if t - last_watch >= WATCHLIST_EVERY:
            last_watch = t
            try:
                new = sink.load_watch_union()
                if new != codes:
                    codes = new
                    ws.desired(codes)
                    await ws.sync()
                    log(f"종목 변경 반영 → 웹소켓 {len(S.ws_codes)} / REST {len(S.rest_codes)}")
            except Exception as e:
                log(f"⚠️ 종목 목록 갱신 실패: {e.__class__.__name__}")
            S.put_market("status", status_payload(ws))

        q, m = S.take("bc")
        if q or m:
            if args.no_write:
                for row in q[:3]:
                    log(f"  {row['stock_code']} {row['price']:,.0f} ({row['change_rate']}%) [{row['source']}]")
                for k in m:
                    log(f"  [{k}] {json.dumps(m[k], ensure_ascii=False)[:160]}")
            await asyncio.to_thread(sink.broadcast, {"q": q, "m": m, "t": now_kst().isoformat()})

        if t - last_db >= DB_EVERY:
            last_db = t
            S.put_market("status", status_payload(ws))
            q2, m2 = S.take("db")
            await asyncio.to_thread(sink.save, q2, m2)

        if t - last_bars >= BARS_EVERY:
            last_bars = t
            await asyncio.to_thread(sink.save_bars, S.bars.take(include_open=True))

        if not args.force and not in_session():
            log("장 종료 시간 — 중계를 마칩니다.")
            break

    stop.set()
    rest.stop.set()
    sweep.stop.set()
    backfill.stop.set()
    sink.save_bars(S.bars.take(include_open=True))
    st = status_payload(ws); st["ws_connected"] = False; st["stopped"] = True
    S.put_market("status", st)
    q2, m2 = S.take("db")
    sink.save(q2, m2)
    save_day_closes(sink)
    ws_task.cancel()


def save_day_closes(sink):
    """정규장 종가를 price_daily 에 바로 저장 (일일 수집을 기다리지 않게). 오류가 나도 중계 종료에는 영향 없음"""
    try:
        if not S.last_tick:      # 휴장일에도 REST 는 전 거래일 값을 준다 → 오늘 체결을 받은 날만 저장
            log("오늘 체결이 없어 종가를 저장하지 않습니다 (휴장일)")
            return
        with S.lock:
            quotes = dict(S.quotes)
        # 웹소켓 종목은 마지막 체결이 15:30 직후라 마감 확정 전 값일 수 있다 → 한 번 더 조회
        for q in rest_multprice(list(S.ws_codes) + list(S.rest_codes)):
            if q.get("stock_code") and q.get("price"):
                q["updated_at"] = datetime.now(timezone.utc).isoformat()
                quotes[q["stock_code"]] = q
        rows = build_price_rows(quotes.values(), now_kst().strftime("%Y-%m-%d"))
        log(f"정규장 종가 저장: {sink.save_closes(rows)}/{len(rows)}종목 (시세 보유 {len(quotes)})")
    except Exception as e:
        log(f"⚠️ 종가 저장 실패: {e.__class__.__name__}: {str(e)[:150]} — 16:00 일일 수집이 대신 채웁니다")


def is_holiday():
    """오늘이 휴장일인지 KIS 에 묻는다 (하루 1회 권장이라 시작할 때만). 조회 실패·애매하면 평소대로 실행.
    휴장일에도 REST 는 전 거래일 시간외 값을 줘서, 그냥 돌리면 '오늘 시세'처럼 보인다 (2026-12-25)"""
    day = now_kst().strftime("%Y%m%d")
    try:
        d = kis_api.kis_get("/uapi/domestic-stock/v1/quotations/chk-holiday", "CTCA0903R",
                            {"BASS_DT": day, "CTX_AREA_NK": "", "CTX_AREA_FK": ""})
        rows = (d or {}).get("output")
        if not rows:
            log("⚠️ 휴장일 조회 응답 없음 — 평소대로 실행")
        return P.is_closed_day(rows, day)
    except Exception as e:
        log(f"⚠️ 휴장일 조회 실패 — 평소대로 실행: {e.__class__.__name__}")
        return False


def main():
    ap = argparse.ArgumentParser(description="시야 실시간 대시보드 중계")
    ap.add_argument("--force", action="store_true", help="장외 시간에도 실행")
    ap.add_argument("--no-write", action="store_true", help="DB·브로드캐스트 없이 수신만 출력")
    ap.add_argument("--log-file", help="출력을 이 파일에 덧붙임 (창 없이 pythonw 로 실행할 때)")
    args = ap.parse_args()

    if args.log_file:
        os.makedirs(os.path.dirname(os.path.abspath(args.log_file)), exist_ok=True)
        f = open(args.log_file, "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stderr = f

    if not kis_api.APP_KEY or not os.getenv("SUPABASE_URL"):
        sys.exit("❌ .env 에 KIS_APP_KEY / SUPABASE_URL 등이 없습니다.")

    if not args.force:
        while not in_session():
            t = now_kst()
            if t.weekday() >= 5 or (t.hour, t.minute) >= CLOSE_AT:
                log("오늘은 장 시간이 아닙니다. 종료합니다. (점검은 --force)")
                return
            log(f"장 시작 대기 중… ({OPEN_AT[0]:02d}:{OPEN_AT[1]:02d} 시작)")
            time.sleep(30)
        if is_holiday():
            log("오늘은 휴장일입니다. 종료합니다. (마지막 거래일 값이 화면에 남습니다)")
            return

    MB.OPEN_MIN = P.open_minute(now_kst())      # 1분봉·침묵 감지 모두 이 시각부터
    if MB.OPEN_MIN != 9 * 60:
        log(f"오늘은 {MB.OPEN_MIN // 60}시 개장입니다 (새해 첫 거래일)")

    install_rest_limiter(REST_INTERVAL)       # 스레드 공용 시작 간격 + 토큰 캐시
    log(f"시야 실시간 중계 시작 (v{VERSION}) — REST {1 / REST_INTERVAL:.1f}건/초, 전 종목 순회 {'동시 ' + str(SWEEP_WORKERS) if SWEEP else '꺼짐'}")
    asyncio.run(main_async(args))


if __name__ == "__main__":
    main()
