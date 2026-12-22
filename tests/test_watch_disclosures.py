import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'collectors'))
import watch_disclosures as W


class Resp:
    def __init__(self, d): self.d = d
    def raise_for_status(self): pass
    def json(self): return self.d


class FakeSB:
    def __init__(self): self.saved = []
    def table(self, _): return self
    def upsert(self, rows, **kw): self.saved += rows; assert kw['ignore_duplicates']; return self
    def execute(self): return self


def item(i, code='005930'):
    return {'rcept_no': f'2026122300{i:04d}', 'corp_name': '삼성전자', 'report_nm': '현금ㆍ현물배당결정              ', 'rcept_dt': '20261223', 'stock_code': code, 'corp_code': '1', 'flr_nm': '삼성전자'}


def test_poll_stops_at_known_page():
    calls = []
    pages = {1: [item(5), item(4)], 2: [item(3), item(2)], 3: [item(1)]}
    def get(url, params, timeout):
        calls.append(params['page_no']); return Resp({'status': '000', 'list': pages[params['page_no']], 'total_page': 3})
    sb = FakeSB(); w = W.Watcher(sb, 'k', get); w.known = {item(i)['rcept_no'] for i in (1, 2, 3)}
    assert w.poll('20261223', '20261223') == 2
    assert calls == [1, 2] and [r['rcept_no'][-1] for r in sb.saved] == ['4', '5']
    assert sb.saved[0]['report_name'] == '현금ㆍ현물배당결정' and sb.saved[0]['rcept_date'] == '2026-12-23'
    calls.clear(); assert w.poll('20261223', '20261223') == 0 and calls == [1]
    calls.clear(); w.poll('20261223', '20261223', full=True); assert calls == [1, 2, 3]


def test_no_data_and_unlisted():
    w = W.Watcher(FakeSB(), 'k', lambda *a, **k: Resp({'status': '013', 'message': '조회된 데이타가 없습니다.'}))
    assert w.poll('20261223', '20261223') == 0
    assert W.to_row(item(1, code=' '))['stock_code'] is None
