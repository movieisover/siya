"""일일 수집 — 정규장 종가 보정·RSI 기준일 테스트 (네트워크 불필요)
실행: python -m pytest tests/test_daily_update.py -q
"""
import os
import sys
import types

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'collectors'))
from regular_close import apply_regular_close, build_close_map, build_price_rows  # noqa: E402


def _q(ts, **kw):
    return {'stock_code': '131220', 'price': 4085.0, 'open': 4170, 'high': 4170, 'low': 4000,
            'volume': 3010, 'updated_at': ts, **kw}


def _row(day='2026-12-17'):
    return {'stock_code': '131220', 'trade_date': day, 'open': 4170, 'high': 4440, 'low': 4000,
            'close': 4385, 'volume': 3022, 'change_pct': 7.4755, 'source': 'kis_api'}


def test_replaces_after_market_price():
    row = _row()
    assert apply_regular_close(row, 4080, build_close_map([_q('2026-12-17T06:39:59.64+00:00')]))
    assert (row['close'], row['high'], row['volume']) == (4085, 4170, 3010)
    assert row['change_pct'] == round(5 / 4080 * 100, 4)


def test_past_day_untouched():
    row = _row('2026-12-16')
    assert not apply_regular_close(row, 4080, build_close_map([_q('2026-12-17T06:39:59+00:00')]))
    assert row['close'] == 4385


def test_intraday_or_after_market_quote_ignored():
    assert build_close_map([_q('2026-12-17T06:29:00+00:00'), _q('2026-12-17T07:05:00+00:00')]) == {}


def test_technical_uses_latest_rows(monkeypatch):
    monkeypatch.setenv('SUPABASE_URL', 'http://x')
    monkeypatch.setenv('SUPABASE_SERVICE_KEY', 'x')
    for name, attrs in {'supabase': {'create_client': lambda *a: None}, 'FinanceDataReader': {},
                        'kis_api': {'kis_get': None, 'get_access_token': None},
                        'collect_fx': {'update_fx': None},
                        'collect_stock_status': {'update_stock_status': None, 'describe': None}}.items():
        m = types.ModuleType(name)
        m.__dict__.update(attrs)
        monkeypatch.setitem(sys.modules, name, m)
    import daily_update as D

    prices = [{'trade_date': f'{i:04d}', 'close': 1000 + i % 7 * 10} for i in range(700)]
    saved = []

    class T:
        def __init__(self): self.desc, self.n, self.up = None, None, None
        def select(self, *a): return self
        def eq(self, *a): return self
        def order(self, c, desc=False): self.desc = desc; return self
        def limit(self, n): self.n = n; return self
        def upsert(self, b, **k): self.up = b; return self
        def execute(self):
            if self.up is not None:
                saved.extend(self.up)
                return types.SimpleNamespace(data=[])
            return types.SimpleNamespace(data=(prices[::-1] if self.desc else prices)[:self.n])

    monkeypatch.setattr(D, 'supabase', types.SimpleNamespace(table=lambda n: T()))
    monkeypatch.setattr(D, 'get_all_stocks', lambda: [{'stock_code': '005930'}])
    D.update_technical()
    assert saved[0]['trade_date'] == '0699'
    assert saved[0]['rsi_14'] == round(D.calculate_rsi([p['close'] for p in prices[-200:]]), 2)


def test_build_price_rows():
    ok = '2026-12-24T06:40:01+00:00'
    q = [_q(ok, change=-15.0),                                                # 정상
         {**_q(ok, change=0, open=0, high=0, low=0, volume=0), 'stock_code': '000001'},     # 거래정지: 시고저 없음
         {**_q('2026-12-24T06:30:10+00:00', change=1), 'stock_code': '000002'},           # 마감 확정 전 값
         {**_q('2026-12-23T06:40:01+00:00', change=1), 'stock_code': '000003'}]           # 어제 값
    rows = {r['stock_code']: r for r in build_price_rows(q, '2026-12-24')}
    assert set(rows) == {'131220', '000001'}
    assert rows['131220']['close'] == 4085 and rows['131220']['change_pct'] == round(-15 / 4100 * 100, 4)
    assert rows['000001']['open'] is None and rows['000001']['change_pct'] == 0
    assert rows['131220']['source'] == 'live_close'
