import os, sys
from datetime import datetime, timedelta
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'collectors'))
import fix_split_prices as F

DAYS = [(datetime(2026, 1, 1) + timedelta(days=i)).strftime('%Y-%m-%d') for i in range(250)]


def fake_kis(url, tr, p):
    """5:1 병합 종목 — 전 기간 수정주가 5,000원. 최신순 100건 제한"""
    a, b = (f'{x[:4]}-{x[4:6]}-{x[6:]}' for x in (p['FID_INPUT_DATE_1'], p['FID_INPUT_DATE_2']))
    ds = [d for d in DAYS if a <= d <= b][-100:][::-1]
    return {'output2': [{'stck_bsop_date': d.replace('-', ''), 'stck_clpr': '5000', 'stck_oprc': '4900', 'stck_hgpr': '5100', 'stck_lwpr': '4800', 'acml_vol': '10'} for d in ds] + [{}]}


def test_fetch_all_pages_and_fix_only_old_rows():
    new = F.fetch_adjusted(fake_kis, 'A', DAYS[0], DAYS[-1])
    assert len(new) == 250
    old = [{'trade_date': d, 'close': 1000 if i < 200 else 5000} for i, d in enumerate(DAYS)]
    rows, why = F.build_rows('A', old, new)
    assert why == 'ok' and len(rows) == 200 and rows[0]['close'] == 5000 and 'change_pct' not in rows[0]


def test_guards():
    new = F.fetch_adjusted(fake_kis, 'A', DAYS[0], DAYS[-1])
    assert F.build_rows('A', [{'trade_date': d, 'close': 7000} for d in DAYS], new)[0] == []        # 최근 값이 다르면 저장 안 함
    assert F.build_rows('A', [{'trade_date': d, 'close': 5000} for d in DAYS], dict(list(new.items())[:100]))[0] == []
