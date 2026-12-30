"""시야 실시간 중계 — KIS 응답 파서 테스트 (네트워크 불필요)
실행: python -m pytest tests/test_live_parse.py -q
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src', 'live'))
import kis_live_parse as P  # noqa: E402


def _stock_fields(code, price, sign, diff, rate, t="093015", vol="1234567", amt="98765432100"):
    f = [""] * len(P.H0STCNT0_COLS)
    idx = {c: i for i, c in enumerate(P.H0STCNT0_COLS)}
    f[idx["MKSC_SHRN_ISCD"]] = code
    f[idx["STCK_CNTG_HOUR"]] = t
    f[idx["STCK_PRPR"]] = price
    f[idx["PRDY_VRSS_SIGN"]] = sign
    f[idx["PRDY_VRSS"]] = diff
    f[idx["PRDY_CTRT"]] = rate
    f[idx["STCK_OPRC"]] = "70000"
    f[idx["STCK_HGPR"]] = "72000"
    f[idx["STCK_LWPR"]] = "69500"
    f[idx["ACML_VOL"]] = vol
    f[idx["ACML_TR_PBMN"]] = amt
    return f


def test_single_record():
    raw = "0|H0STCNT0|001|" + "^".join(_stock_fields("005930", "71200", "2", "800", "1.14"))
    tr, recs = P.split_realtime(raw)
    q = P.quote_from_ws(recs[0])
    assert tr == "H0STCNT0" and q["stock_code"] == "005930"
    assert q["price"] == 71200 and q["change"] == 800 and q["change_rate"] == 1.14
    assert q["volume"] == 1234567 and q["trade_value"] == 98765432100 and q["exec_time"] == "093015"


def test_multi_record_and_down_sign():
    a = _stock_fields("005930", "71200", "2", "800", "1.14")
    b = _stock_fields("000660", "180000", "5", "2500", "-1.37")
    raw = "0|H0STCNT0|002|" + "^".join(a + b)
    _, recs = P.split_realtime(raw)
    assert [r["MKSC_SHRN_ISCD"] for r in recs] == ["005930", "000660"]
    q = P.quote_from_ws(recs[1])
    assert q["change"] == -2500 and q["change_rate"] == -1.37


def test_extra_columns_tolerated():
    f = _stock_fields("005930", "71200", "2", "800", "1.14") + ["K"]   # KIS가 컬럼을 늘린 경우
    _, recs = P.split_realtime("0|H0STCNT0|001|" + "^".join(f))
    assert recs[0]["MKSC_SHRN_ISCD"] == "005930"


def test_control_and_pingpong():
    ok = '{"header":{"tr_id":"H0STCNT0","tr_key":"005930","encrypt":"N"},"body":{"rt_cd":"0","msg_cd":"OPSP0000","msg1":"SUBSCRIBE SUCCESS","output":{"iv":"x","key":"y"}}}'
    c = P.parse_control(ok)
    assert c["ok"] and c["tr_key"] == "005930" and not c["pingpong"]
    over = '{"header":{"tr_id":"H0STCNT0","tr_key":"035720","encrypt":"N"},"body":{"rt_cd":"1","msg_cd":"OPSP0008","msg1":"MAX SUBSCRIBE OVER"}}'
    assert P.parse_control(over)["ok"] is False
    assert P.parse_control('{"header":{"tr_id":"PINGPONG","datetime":"20261216093000"}}')["pingpong"]
    assert P.split_realtime(ok) is None


def test_program_record():
    f = [""] * len(P.H0UPPGM0_COLS)
    idx = {c: i for i, c in enumerate(P.H0UPPGM0_COLS)}
    f[idx["bstp_cls_code"]] = "0001"
    f[idx["nabt_smtn_ntby_tr_pbmn"]] = "-12345"
    f[idx["arbt_smtn_ntby_tr_pbmn"]] = "678"
    _, recs = P.split_realtime("0|H0UPPGM0|001|" + "^".join(f))
    p = P.program_from_ws(recs[0])
    assert p["index"] == "0001" and p["nabt_net"] == -12345 and p["arbt_net"] == 678


def test_num_distinguishes_zero_and_missing():
    assert P.num("0") == 0 and P.num("") is None and P.num("-") is None and P.num("1,234") == 1234


def test_index_and_investor():
    i = P.index_from_rest("0001", {"bstp_nmix_prpr": "2650.12", "bstp_nmix_prdy_vrss": "12.3",
                                   "prdy_vrss_sign": "5", "bstp_nmix_prdy_ctrt": "-0.46",
                                   "ascn_issu_cnt": "300", "down_issu_cnt": "550"})
    assert i["name"] == "코스피" and i["change"] == -12.3 and i["down"] == 550
    inv = P.investor_from_rest([{"frgn_ntby_tr_pbmn": "-150000", "orgn_ntby_tr_pbmn": "20000",
                                 "prsn_ntby_tr_pbmn": "130000"}])
    assert inv["foreign"] == -150000 and inv["individual"] == 130000


def test_sectors_and_themes():
    rows = [{"bstp_cls_code": "0001", "hts_kor_isnm": "종합", "bstp_nmix_prdy_ctrt": "0.1", "prdy_vrss_sign": "2"}]
    rows += [{"bstp_cls_code": f"00{i:02d}", "hts_kor_isnm": f"업종{i}", "bstp_nmix_prdy_ctrt": str(i * 0.3),
              "prdy_vrss_sign": "2" if i % 2 else "5"} for i in range(5, 20)]
    strong, weak = P.sectors_from_rest("코스피", rows, top=3)
    assert all(s["code"] != "0001" for s in strong + weak)
    assert strong[0]["change_rate"] >= strong[-1]["change_rate"] and weak[0]["change_rate"] < 0

    members = {"반도체": ["A", "B"], "2차전지": ["C", "D"], "단독": ["E"]}
    quotes = {"A": {"change_rate": 3.0}, "B": {"change_rate": 1.0}, "C": {"change_rate": -2.0},
              "D": {"change_rate": -1.0}, "E": {"change_rate": 9.0}}
    s, w = P.theme_strength(members, quotes, top=5)
    assert s[0]["name"] == "반도체" and s[0]["avg_rate"] == 2.0 and all(x["name"] != "단독" for x in s)


def test_pick_front_futures():
    # 2026-12-16 집 PC에서 받은 실제 마스터 앞부분
    lines = """1|A01706|KR4A01760003|F 202706| |00000.00|2|2001|KOSPI200
1|A01703|KR4A01730006|F 202703| |00000.00|1|2001|KOSPI200
1|A01709|KR4A01790000|F 202709| |00000.00|3|2001|KOSPI200
7|A04701|KR4A04710005|변동성F 202701| |00000.00|1|0503|VKOSPI
B|A05701|KR4A05710004|미니F 202701| |00000.00|1|2001|KOSPI200
3|A06703|KR4A06730001|코스닥150F 202703| |00000.00|1|3003|KSQ150""".splitlines()
    assert P.pick_front_futures(lines) == "A01703"

def _com_row(kind, code, std, name, tail="0USD미국달러"):
    return f"F{kind}{code:<9}{std:<12}{name:<32}" + "        " + tail


def test_pick_usd_futures():
    lines = [
        _com_row("1", "175W1000", "KR4175W10003", "미국달러 F 202701"),
        _com_row("1", "175W2000", "KR4175W20002", "미국달러 F 202702"),
        _com_row("1", "175V9000", "KR4175V90004", "미국달러 F 202612"),
        _com_row("4", "475V9W10", "KR4475V9W103", "미국달러 SP 2612-2701"),
        _com_row("1", "176V9000", "KR4176V90002", "엔 F 202612", tail="0JPY엔"),
    ]
    assert P.pick_usd_futures(lines) == "175V9000"


def test_sector_filter_and_futures_units():
    rows = [{"bstp_cls_code": c, "hts_kor_isnm": n, "bstp_nmix_prdy_ctrt": r, "prdy_vrss_sign": "2"} for c, n, r in [
        ("6832", "Nikkei 225 Futures Leveraged Index", "3.05"), ("0503", "VKOSPI", "5.0"), ("2283", "코스피 200 기후변화지수", "1.0"),
        ("0002", "대형주", "0.9"), ("0013", "전기전자", "1.2"), ("1012", "IT부품", "0.7")]]
    strong, _ = P.sectors_from_rest("코스피", rows, top=5)
    assert [x["name"] for x in strong] == ["전기전자"]      # 코스닥(1012)은 코스피 목록에서 뺀다
    f = P.futures_from_rest("A01703", {"futs_prpr": "744.15", "acml_tr_pbmn": "115080588"})
    assert f["trade_value"] == 115080.6          # 천원 → 백만원 (화면 1,151억)
    u = P.futures_from_rest("A75612", {"futs_prpr": "1340.6", "acml_tr_pbmn": "31926683000"}, value_div=1_000_000)
    assert u["trade_value"] == 31926.7          # 원 → 백만원


# ── 2026-12-22: 업종 종목 분류 · 대표 종목 · 1분봉 ──
def _mst(code, name, kind, l, m, s, market):
    tail = P.MASTER_TAIL[market]
    return f"{code:<9}KR7{code}003{name:<40}" + f"{kind:<2}0{l}{m}{s}".ljust(tail)


def test_sector_members_from_master():
    k = [_mst("005930", "삼성전자", "ST", "0027", "0013", "0000", "K") + "\r\n",
         _mst("069500", "KODEX 200", "EF", "0000", "0000", "0000", "K")]
    assert P.sector_members_from_master(k, "K") == {"0027": ["005930"], "0013": ["005930"]}
    q = [_mst("247540", "에코프로비엠", "ST", "1009", "1019", "0000", "Q"), _mst("035900", "JYP Ent.", "ST", "0015", "    ", "0000", "Q"), ""]
    assert P.sector_members_from_master(q, "Q") == {"1009": ["247540"], "1019": ["247540"], "1015": ["035900"]}


def test_leaders():
    members = {"방산": ["000010", "000020", "000025"], "우주": ["000020", "000030"]}
    names = {"000010": "가", "000020": "나", "000025": "나우", "000030": "다"}
    q = {"000010": {"change_rate": 3, "trade_value": 5e8}, "000020": {"change_rate": 7, "trade_value": 5e8},
         "000025": {"change_rate": 20, "trade_value": 5e8}, "000030": {"change_rate": 5, "trade_value": 5e8}}
    r = P.leaders([{"name": "방산"}, {"name": "우주"}], members, q, names)
    assert [(x["group"], x["name"]) for x in r] == [("방산", "나"), ("우주", "다")]     # 우선주 제외, 중복 종목은 차순위
    assert P.leaders([{"name": "방산"}], members, q, names, "down") == []               # 내린 종목이 없으면 비움
    q["000020"]["trade_value"] = 1e6
    assert P.leaders([{"name": "방산"}], members, q, names)[0]["name"] == "가"          # 거래가 거의 없으면 제외


def test_minute_bars():
    import minute_bars as MB
    b = MB.MinuteBars()
    b.add("A", 100, 10, 539)                 # 장 시작 전 → 무시
    b.add("A", 100, 10, 540); b.add("A", 105, 30, 540); b.add("A", 99, 50, 540)
    b.add("A", 101, 80, 541); b.add("A", 100, 60, 540)   # 늦게 온 값 무시
    assert b.take() == [("A", 540, 100, 105, 99, 99, 50)]
    assert b.take(include_open=True) == [("A", 541, 101, 101, 101, 101, 30)]
    b.add("B", 10, 5000, 700)                # 중간에 등록 → 하루 누적량이 한 봉에 몰리지 않는다
    assert ("B", 700, 10, 10, 10, 10, 0) in b.take(include_open=True)
    row = {"stck_bsop_date": "20261223", "stck_cntg_hour": "100100", "stck_oprc": "10", "stck_hgpr": "12", "stck_lwpr": "9", "stck_prpr": "11", "cntg_vol": "7"}
    old = dict(row, stck_bsop_date="20261222"); late = dict(row, stck_cntg_hour="160000")
    assert MB.bars_from_rest("A", [row, old, late], "20261223") == [("A", 601, 10, 12, 9, 11, 7)]


# ── 2026-12-23: 코스닥 업종에 코스피 업종이 섞여 중복 표시된 문제 ──
def test_sectors_keep_own_market_once():
    r = lambda c, n, v: {"bstp_cls_code": c, "hts_kor_isnm": n, "bstp_nmix_prdy_ctrt": v, "prdy_vrss_sign": "2"}
    rows = [r("0011", "금속", "2.7"), r("1026", "금속", "1.1"), r("1015", "오락·문화", "0.5"),
            r("1015", "오락·문화", "0.5"), r("6305", "DJCI Silver TR", "9"), r("1042", "우량기업", "3"), r("1003", "중형주", "3")]
    q, _ = P.sectors_from_rest("코스닥", rows, top=5)
    assert [(x["code"], x["market"]) for x in q] == [("1026", "코스닥"), ("1015", "코스닥")]
    k, _ = P.sectors_from_rest("코스피", rows, top=5)
    assert [x["code"] for x in k] == ["0011"]


def test_is_closed_day():
    rows = [{"bass_dt": "20261225", "opnd_yn": "N"}, {"bass_dt": "20261228", "opnd_yn": "Y"}]
    assert P.is_closed_day(rows, "20261225")
    assert not P.is_closed_day(rows, "20261228")
    assert not P.is_closed_day(rows, "20261229") and not P.is_closed_day(None, "20261225")


def test_is_silent():
    m = lambda h, mi: h * 60 + mi
    assert P.is_silent(m(9, 6), 61, 39)
    assert not P.is_silent(m(9, 6), 30, 39)          # 아직 짧다
    assert not P.is_silent(m(9, 0), 900, 39)         # 개장 직후는 기다린다
    assert not P.is_silent(m(15, 25), 300, 39)       # 마감 동시호가는 체결이 없다
    assert not P.is_silent(m(10, 0), 300, 2)         # 등록 종목이 적으면 판단하지 않는다
    assert not P.is_silent(m(9, 30), 3000, 39, open_min=600)     # 10시 개장일
    assert P.is_silent(m(10, 3), 61, 39, open_min=600)


def test_open_minute():
    from datetime import datetime as D
    assert P.open_minute(D(2027, 1, 4)) == 600      # 1/2·1/3 이 주말
    assert P.open_minute(D(2027, 1, 5)) == 540
    assert P.open_minute(D(2026, 1, 2)) == 600      # 금요일
    assert P.open_minute(D(2025, 1, 3)) == 540      # 1/2(목)이 첫 거래일
    assert P.open_minute(D(2026, 12, 30)) == 540
