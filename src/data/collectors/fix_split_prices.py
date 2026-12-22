"""
시야 (Siya) — 액면분할·병합·권리락으로 끊긴 과거 주가를 수정주가로 다시 채우기 (2026-12-22)

일일 수집은 최근 20일만 수정주가로 받으므로, 분할·병합이 생기면 그 이전 행은 옛 가격으로 남아
차트에 절벽이 생기고 52주 고저·이동평균·RSI 가 틀어진다.
전일 대비 등락률과 실제 가격 변화가 8%p 넘게 어긋난 종목을 찾아 전 기간을 다시 받아 덮어쓴다.

안전장치: 받은 자료가 (1) 기존 날짜의 90% 이상을 덮고 (2) 최근 5일 종가가 저장값과 맞을 때만 저장한다.
등락률(change_pct)·당일 행은 건드리지 않는다. 기존에 있던 날짜만 고친다(행 추가·삭제 없음).

실행: python src/data/collectors/fix_split_prices.py               # 전 기간 점검
      python src/data/collectors/fix_split_prices.py --limit 3     # 앞의 3종목만 (시험)
      daily_update.py 가 매일 최근 40일을 점검해 자동 호출한다.
"""
import os
import sys
import time
import argparse
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

URL = '/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice'


def parse_items(items):
    """KIS 일봉 output2 → {날짜: {open, high, low, close, volume}}"""
    out = {}
    for it in items or []:
        d = (it.get('stck_bsop_date') or '').strip()
        close = int(it.get('stck_clpr') or 0)
        if len(d) != 8 or close <= 0:
            continue
        val = lambda k: int(it.get(k) or 0) or None
        out[f'{d[:4]}-{d[4:6]}-{d[6:]}'] = {
            'open': val('stck_oprc'), 'high': val('stck_hgpr'), 'low': val('stck_lwpr'),
            'close': close, 'volume': int(it.get('acml_vol') or 0)}
    return out


def fetch_adjusted(kis_get, code, first, last):
    """first~last(YYYY-MM-DD) 수정주가 일봉. 1회 최대 100건이라 뒤에서부터 나눠 받는다"""
    got, end = {}, last
    while end >= first:
        d = kis_get(URL, 'FHKST03010100', {
            'FID_COND_MRKT_DIV_CODE': 'J', 'FID_INPUT_ISCD': code,
            'FID_INPUT_DATE_1': first.replace('-', ''), 'FID_INPUT_DATE_2': end.replace('-', ''),
            'FID_PERIOD_DIV_CODE': 'D', 'FID_ORG_ADJ_PRC': '0'})
        part = parse_items((d or {}).get('output2'))
        fresh = [k for k in part if k not in got]
        if not fresh:
            break
        got.update(part)
        end = (datetime.strptime(min(part), '%Y-%m-%d') - timedelta(days=1)).strftime('%Y-%m-%d')
    return got


def build_rows(code, old, new):
    """(저장할 행, 사유). old: 저장된 행 목록(날짜순), new: 수정주가. 검증에 걸리면 행 = []"""
    hit = [r for r in old if r['trade_date'] in new]
    if not old or len(hit) < len(old) * 0.9:
        return [], f'받은 날짜 부족 {len(hit)}/{len(old)}'
    for r in hit[-5:]:
        c = new[r['trade_date']]['close']
        if abs(c / r['close'] - 1) > 0.01:
            return [], f"최근 종가 불일치 {r['trade_date']} 저장 {r['close']} / 수신 {c}"
    rows = [{'stock_code': code, 'trade_date': r['trade_date'], **new[r['trade_date']], 'source': 'kis_adj'}
            for r in hit if new[r['trade_date']]['close'] != r['close']]
    return rows, 'ok'


def load_prices(sb, code, before):
    rows, off = [], 0
    while True:
        part = (sb.table('price_daily').select('trade_date, close').eq('stock_code', code)
                .lt('trade_date', before).order('trade_date').range(off, off + 999).execute()).data
        rows += part
        if len(part) < 1000:
            return [r for r in rows if r['close']]
        off += 1000


def run(sb, kis_get, since, limit=None, shard=(0, 1)):
    today = datetime.now().strftime('%Y-%m-%d')
    codes = sorted(sb.rpc('find_price_breaks', {'p_since': since}).execute().data or [])
    codes = [c for c in codes if int(c, 36) % shard[1] == shard[0]][:limit]     # 여러 갈래로 나눠 돌릴 때
    print(f'주가가 끊긴 종목 {len(codes)}개 ({since} 이후)', flush=True)
    fixed = saved = 0
    skipped = []
    for i, code in enumerate(codes, 1):
        try:
            old = load_prices(sb, code, today)
            new = fetch_adjusted(kis_get, code, old[0]['trade_date'], old[-1]['trade_date']) if old else {}
            rows, why = build_rows(code, old, new)
            if why != 'ok':
                skipped.append(f'{code}: {why}')
            for j in range(0, len(rows), 500):
                sb.table('price_daily').upsert(rows[j:j + 500], on_conflict='stock_code,trade_date').execute()
            fixed += bool(rows)
            saved += len(rows)
        except Exception as e:
            skipped.append(f'{code}: {e.__class__.__name__} {str(e)[:100]}')
        if i % 20 == 0 or i == len(codes):
            print(f'  ⏳ {i}/{len(codes)} — 보정 {fixed}종목 {saved}행, 건너뜀 {len(skipped)}', flush=True)
    for s in skipped:
        print(f'  ⚠️ {s}')
    print(f'✅ 주가 보정 완료: {fixed}종목 {saved}행 (건너뜀 {len(skipped)})\n', flush=True)
    return fixed


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--since', default='2023-04-01')
    ap.add_argument('--limit', type=int)
    ap.add_argument('--shard', default='0/1', help='i/n — n갈래 중 i번째(0부터)')
    a = ap.parse_args()
    from utils import get_supabase
    from kis_api import kis_get
    sb = get_supabase()
    t = time.time()
    if run(sb, kis_get, a.since, a.limit, tuple(int(x) for x in a.shard.split('/'))):
        sb.rpc('refresh_stock_metrics', {}).execute()
        print('✅ 점수 원자료 갱신')
    print(f'소요 {(time.time() - t) / 60:.1f}분')
