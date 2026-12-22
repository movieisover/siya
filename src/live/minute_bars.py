"""
시야 실시간 — 1분봉 만들기 (2026-12-22)

중계가 받는 체결가를 1분 단위로 묶는다. 네트워크·DB 를 쓰지 않아 단위 테스트가 가능하다.
  · 대상: 회원들이 실시간 탭에 등록한 종목만 (약 50개 × 390분 ≈ 하루 2만 행), 당일치만 보관
  · 거래량은 누적 거래량의 차이로 계산한다 (체결 한 건씩 더하면 놓친 체결만큼 줄어든다)
"""
import threading

OPEN_MIN = 9 * 60
CLOSE_MIN = 15 * 60 + 30     # 15:30 종가 동시호가까지


def minute_of(hms):
    """'HHMMSS' → 자정부터의 분. 형식이 다르면 None"""
    if not hms or len(hms) != 6 or not hms.isdigit():
        return None
    return int(hms[:2]) * 60 + int(hms[2:4])


class MinuteBars:
    def __init__(self):
        self.lock = threading.Lock()
        self.cur = {}        # code → {"m", "o", "h", "l", "c", "v0", "v1"}
        self.last_vol = {}   # code → 직전 누적 거래량
        self.done = []       # 저장 대기 (code, minute, o, h, l, c, v)

    def add(self, code, price, acml_vol, minute):
        """체결가 1건. acml_vol = 당일 누적 거래량"""
        if not code or not price or minute is None or not (OPEN_MIN <= minute <= CLOSE_MIN):
            return
        vol = int(acml_vol or 0)
        with self.lock:
            b = self.cur.get(code)
            if b and minute < b["m"]:
                return                                  # 늦게 도착한 값
            if not b or minute > b["m"]:
                if b:
                    self.done.append(self._row(code, b))
                # 첫 값의 기준 누적량: 직전 값이 없으면(중간 시작) 이 값부터 — 하루치가 한 봉에 몰리는 것 방지
                base = self.last_vol.get(code, 0 if minute == OPEN_MIN else vol)
                b = {"m": minute, "o": price, "h": price, "l": price, "c": price, "v0": base, "v1": vol}
                self.cur[code] = b
            b["h"] = max(b["h"], price)
            b["l"] = min(b["l"], price)
            b["c"] = price
            b["v1"] = max(b["v1"], vol)
            self.last_vol[code] = b["v1"]

    @staticmethod
    def _row(code, b):
        return (code, b["m"], b["o"], b["h"], b["l"], b["c"], max(0, b["v1"] - b["v0"]))

    def take(self, include_open=False):
        """저장할 봉. include_open=True 면 진행 중인 봉도 함께(중간에 화면을 연 사람용)"""
        with self.lock:
            rows, self.done = self.done, []
            if include_open:
                rows = rows + [self._row(c, b) for c, b in self.cur.items()]
        return rows


def bars_from_rest(code, rows, today):
    """주식당일분봉조회 FHKST03010200 output2 → [(code, minute, o, h, l, c, v)] (오늘 정규장만)"""
    out = []
    for r in rows or []:
        if r.get("stck_bsop_date") != today:
            continue
        m = minute_of(r.get("stck_cntg_hour"))
        try:
            o, h, l, c = (float(r[k]) for k in ("stck_oprc", "stck_hgpr", "stck_lwpr", "stck_prpr"))
            v = int(float(r.get("cntg_vol") or 0))
        except (KeyError, TypeError, ValueError):
            continue
        if m is None or not (OPEN_MIN <= m <= CLOSE_MIN) or c <= 0:
            continue
        out.append((code, m, o, h, l, c, v))
    return out
