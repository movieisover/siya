"""
당일 정규장 종가 보정.

2026-09-14부터 KRX 애프터마켓(16:00~20:00, 접속매매)이 생겨, 그 시간대에 KIS 일봉을 부르면
'오늘' 행의 종가·고가·저가·거래량에 시간외 체결이 섞인다(지난 날짜 행은 공식 종가로 정상).
실시간 중계(live_relay)가 15:40까지 받아 둔 live_quotes 값이 정규장 종가이므로 오늘 행만 그것으로 바꾼다.
중계 값이 없으면 KIS 값을 그대로 두고, 다음 날 실행이 최근 10거래일을 덮어쓰며 바로잡는다.
"""
from datetime import datetime, time, timedelta, timezone

KST = timezone(timedelta(hours=9))
REGULAR_CLOSE = time(15, 31)   # 15:30 종가 단일가 체결 이후
AFTER_MARKET = time(16, 0)


def is_regular_close(updated_at):
    """중계 값이 정규장 마감 후~애프터마켓 전의 것이면 그 날짜(YYYY-MM-DD), 아니면 None"""
    t = datetime.fromisoformat(str(updated_at).replace('Z', '+00:00')).astimezone(KST)
    return t.strftime('%Y-%m-%d') if REGULAR_CLOSE <= t.time() < AFTER_MARKET else None


def build_close_map(quotes):
    """live_quotes 행 목록 → {(stock_code, trade_date): 행}"""
    out = {}
    for q in quotes:
        day = is_regular_close(q['updated_at']) if q.get('updated_at') else None
        if day and q.get('price') and float(q['price']) > 0:
            out[(q['stock_code'], day)] = q
    return out


def apply_regular_close(row, prev_close, close_map):
    """price_daily 행을 정규장 종가로 교체. 바꿨으면 True"""
    q = close_map.get((row['stock_code'], row['trade_date']))
    if not q:
        return False
    row['close'] = int(float(q['price']))
    for k in ('open', 'high', 'low'):
        v = q.get(k)
        if v is not None and float(v) > 0:
            row[k] = int(float(v))
    if q.get('volume') is not None:
        row['volume'] = int(q['volume'])
    if prev_close and prev_close > 0:
        row['change_pct'] = round((row['close'] - prev_close) / prev_close * 100, 4)
    row['source'] = 'live_close'
    return True


def build_price_rows(quotes, day):
    """중계 시세 → day(YYYY-MM-DD)의 price_daily 행. 정규장 마감 후 값만 쓴다.
    등락률은 KIS 전일대비(기준가 대비) 기준 — 권리락·분할 당일도 일봉과 같은 값이 된다."""
    rows = []
    for (code, d), q in build_close_map(quotes).items():
        if d != day:
            continue
        val = lambda k: int(float(q[k])) if q.get(k) and float(q[k]) > 0 else None
        close = int(float(q['price']))
        prev = close - float(q['change']) if q.get('change') is not None else 0
        rows.append({'stock_code': code, 'trade_date': day, 'open': val('open'), 'high': val('high'),
                     'low': val('low'), 'close': close, 'volume': int(q.get('volume') or 0),
                     'change_pct': round((close - prev) / prev * 100, 4) if prev > 0 else None,
                     'source': 'live_close'})
    return rows
