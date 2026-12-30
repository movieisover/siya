"""
시야 실시간 — KIS 응답 파서 (네트워크 없이 단위 테스트 가능하도록 분리)

웹소켓 실시간 데이터 형식:  "0|TR_ID|건수|필드1^필드2^...(건수 × 컬럼수)"
  - 첫 글자 0 = 평문, 1 = 암호화(이 중계기에서는 쓰지 않음)
  - 제어 메시지(구독 응답·PINGPONG)는 JSON
컬럼 순서는 KIS 공식 예제(koreainvestment/open-trading-api, examples_llm)를 따른다.
"""

import json

# [실시간-003] 국내주식 실시간체결가(KRX) H0STCNT0
H0STCNT0_COLS = [
    "MKSC_SHRN_ISCD", "STCK_CNTG_HOUR", "STCK_PRPR", "PRDY_VRSS_SIGN",
    "PRDY_VRSS", "PRDY_CTRT", "WGHN_AVRG_STCK_PRC", "STCK_OPRC",
    "STCK_HGPR", "STCK_LWPR", "ASKP1", "BIDP1", "CNTG_VOL", "ACML_VOL",
    "ACML_TR_PBMN", "SELN_CNTG_CSNU", "SHNU_CNTG_CSNU", "NTBY_CNTG_CSNU",
    "CTTR", "SELN_CNTG_SMTN", "SHNU_CNTG_SMTN", "CCLD_DVSN", "SHNU_RATE",
    "PRDY_VOL_VRSS_ACML_VOL_RATE", "OPRC_HOUR", "OPRC_VRSS_PRPR_SIGN",
    "OPRC_VRSS_PRPR", "HGPR_HOUR", "HGPR_VRSS_PRPR_SIGN", "HGPR_VRSS_PRPR",
    "LWPR_HOUR", "LWPR_VRSS_PRPR_SIGN", "LWPR_VRSS_PRPR", "BSOP_DATE",
    "NEW_MKOP_CLS_CODE", "TRHT_YN", "ASKP_RSQN1", "BIDP_RSQN1",
    "TOTAL_ASKP_RSQN", "TOTAL_BIDP_RSQN", "VOL_TNRT",
    "PRDY_SMNS_HOUR_ACML_VOL", "PRDY_SMNS_HOUR_ACML_VOL_RATE",
    "HOUR_CLS_CODE", "MRKT_TRTM_CLS_CODE", "VI_STND_PRC",
]

# [실시간] 국내지수 실시간프로그램매매 H0UPPGM0
H0UPPGM0_COLS = [
    "bstp_cls_code", "bsop_hour", "arbt_seln_entm_cnqn", "arbt_seln_onsl_cnqn",
    "arbt_shnu_entm_cnqn", "arbt_shnu_onsl_cnqn", "nabt_seln_entm_cnqn",
    "nabt_seln_onsl_cnqn", "nabt_shnu_entm_cnqn", "nabt_shnu_onsl_cnqn",
    "arbt_seln_entm_cntg_amt", "arbt_seln_onsl_cntg_amt", "arbt_shnu_entm_cntg_amt",
    "arbt_shnu_onsl_cntg_amt", "nabt_seln_entm_cntg_amt", "nabt_seln_onsl_cntg_amt",
    "nabt_shnu_entm_cntg_amt", "nabt_shnu_onsl_cntg_amt", "arbt_smtn_seln_vol",
    "arbt_smtm_seln_vol_rate", "arbt_smtn_seln_tr_pbmn", "arbt_smtm_seln_tr_pbmn_rate",
    "arbt_smtn_shnu_vol", "arbt_smtm_shnu_vol_rate", "arbt_smtn_shnu_tr_pbmn",
    "arbt_smtm_shnu_tr_pbmn_rate", "arbt_smtn_ntby_qty", "arbt_smtm_ntby_qty_rate",
    "arbt_smtn_ntby_tr_pbmn", "arbt_smtm_ntby_tr_pbmn_rate", "nabt_smtn_seln_vol",
    "nabt_smtm_seln_vol_rate", "nabt_smtn_seln_tr_pbmn", "nabt_smtm_seln_tr_pbmn_rate",
    "nabt_smtn_shnu_vol", "nabt_smtm_shnu_vol_rate", "nabt_smtn_shnu_tr_pbmn",
    "nabt_smtm_shnu_tr_pbmn_rate", "nabt_smtn_ntby_qty", "nabt_smtm_ntby_qty_rate",
    "nabt_smtn_ntby_tr_pbmn", "nabt_smtm_ntby_tr_pbmn_rate", "whol_entm_seln_vol",
    "entm_seln_vol_rate", "whol_entm_seln_tr_pbmn", "entm_seln_tr_pbmn_rate",
    "whol_entm_shnu_vol", "entm_shnu_vol_rate", "whol_entm_shnu_tr_pbmn",
    "entm_shnu_tr_pbmn_rate", "whol_entm_ntby_qt", "entm_ntby_qty_rat",
    "whol_entm_ntby_tr_pbmn", "entm_ntby_tr_pbmn_rate", "whol_onsl_seln_vol",
    "onsl_seln_vol_rate", "whol_onsl_seln_tr_pbmn", "onsl_seln_tr_pbmn_rate",
    "whol_onsl_shnu_vol", "onsl_shnu_vol_rate", "whol_onsl_shnu_tr_pbmn",
    "onsl_shnu_tr_pbmn_rate", "whol_onsl_ntby_qty", "onsl_ntby_qty_rate",
    "whol_onsl_ntby_tr_pbmn", "onsl_ntby_tr_pbmn_rate", "total_seln_qty",
    "whol_seln_vol_rate", "total_seln_tr_pbmn", "whol_seln_tr_pbmn_rate",
    "shnu_cntg_smtn", "whol_shun_vol_rate", "total_shnu_tr_pbmn",
    "whol_shun_tr_pbmn_rate", "whol_ntby_qty", "whol_smtm_ntby_qty_rate",
    "whol_ntby_tr_pbmn", "whol_ntby_tr_pbmn_rate", "arbt_entm_ntby_qty",
    "arbt_entm_ntby_tr_pbmn", "arbt_onsl_ntby_qty", "arbt_onsl_ntby_tr_pbmn",
    "nabt_entm_ntby_qty", "nabt_entm_ntby_tr_pbmn", "nabt_onsl_ntby_qty",
    "nabt_onsl_ntby_tr_pbmn", "acml_vol", "acml_tr_pbmn",
]

COLUMNS = {"H0STCNT0": H0STCNT0_COLS, "H0UPPGM0": H0UPPGM0_COLS}

# KIS 업종(지수) 코드 → 표시명
INDEX_NAMES = {"0001": "코스피", "1001": "코스닥", "2001": "코스피200"}


def num(v):
    """KIS 문자열 숫자 → float. 빈값·'-'·변환불가는 None (0과 구분)."""
    if v is None:
        return None
    s = str(v).strip().replace(",", "")
    if s in ("", "-"):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def signed(value, sign):
    """KIS '전일대비'는 부호 없이 오는 경우가 있어 부호코드(4·5=하락)로 맞춘다."""
    v = num(value)
    if v is None:
        return None
    if str(sign) in ("4", "5") and v > 0:
        return -v
    return v


def split_realtime(raw):
    """실시간 데이터 문자열 → (tr_id, [레코드 dict, ...]). 제어(JSON) 메시지면 None."""
    if not raw or raw[0] not in ("0", "1"):
        return None
    parts = raw.split("|", 3)
    if len(parts) < 4:
        return None
    enc, tr_id, cnt, body = parts
    if enc == "1":
        return tr_id, []          # 암호화 TR은 구독하지 않는다
    cols = COLUMNS.get(tr_id)
    if not cols:
        return tr_id, []
    fields = body.split("^")
    try:
        n = max(int(cnt), 1)
    except ValueError:
        n = 1
    # 건수만큼 균등 분할 (예제 컬럼 수보다 필드가 많으면 KIS가 컬럼을 추가한 것 → 앞쪽만 사용)
    per = len(fields) // n if n else len(fields)
    if per < len(cols):
        per = len(fields)
        n = 1
    recs = []
    for i in range(n):
        chunk = fields[i * per:(i + 1) * per]
        recs.append(dict(zip(cols, chunk)))
    return tr_id, recs


def parse_control(raw):
    """제어 메시지(JSON). 반환 dict: tr_id, tr_key, ok, msg, pingpong"""
    try:
        d = json.loads(raw)
    except (ValueError, TypeError):
        return None
    h = d.get("header", {}) or {}
    b = d.get("body") or {}
    return {
        "tr_id": h.get("tr_id"),
        "tr_key": h.get("tr_key"),
        "ok": b.get("rt_cd") == "0" if b else None,
        "msg": b.get("msg1", ""),
        "pingpong": h.get("tr_id") == "PINGPONG",
    }


def quote_from_ws(r):
    """H0STCNT0 레코드 → live_quotes 행"""
    return {
        "stock_code": r.get("MKSC_SHRN_ISCD"),
        "price": num(r.get("STCK_PRPR")),
        "change": signed(r.get("PRDY_VRSS"), r.get("PRDY_VRSS_SIGN")),
        "change_rate": num(r.get("PRDY_CTRT")),
        "sign": r.get("PRDY_VRSS_SIGN"),
        "open": num(r.get("STCK_OPRC")),
        "high": num(r.get("STCK_HGPR")),
        "low": num(r.get("STCK_LWPR")),
        "volume": int(num(r.get("ACML_VOL")) or 0),
        "trade_value": int(num(r.get("ACML_TR_PBMN")) or 0),
        "exec_time": r.get("STCK_CNTG_HOUR"),
        "source": "ws",
    }


def quote_from_multprice(r):
    """관심종목(멀티종목) 시세조회 FHKST11300006 output 행 → live_quotes 행"""
    return {
        "stock_code": r.get("inter_shrn_iscd"),
        "price": num(r.get("inter2_prpr")),
        "change": signed(r.get("inter2_prdy_vrss"), r.get("prdy_vrss_sign")),
        "change_rate": num(r.get("prdy_ctrt")),
        "sign": r.get("prdy_vrss_sign"),
        "open": num(r.get("inter2_oprc")),
        "high": num(r.get("inter2_hgpr")),
        "low": num(r.get("inter2_lwpr")),
        "volume": int(num(r.get("acml_vol")) or 0),
        "trade_value": int(num(r.get("acml_tr_pbmn")) or 0),
        "exec_time": None,
        "source": "rest",
    }


def program_from_ws(r):
    """H0UPPGM0 레코드 → 프로그램매매 요약 (금액 단위는 KIS 원값 그대로)"""
    return {
        "index": r.get("bstp_cls_code"),
        "time": r.get("bsop_hour"),
        "arbt_net": num(r.get("arbt_smtn_ntby_tr_pbmn")),     # 차익 순매수 대금
        "nabt_net": num(r.get("nabt_smtn_ntby_tr_pbmn")),     # 비차익 순매수 대금
        "total_net": num(r.get("whol_ntby_tr_pbmn")),         # 전체 순매수 대금
    }


def index_from_rest(code, o):
    """업종 지수 현재가 FHPUP02100000 output → 지수 요약"""
    return {
        "code": code,
        "name": INDEX_NAMES.get(code, code),
        "value": num(o.get("bstp_nmix_prpr")),
        "change": signed(o.get("bstp_nmix_prdy_vrss"), o.get("prdy_vrss_sign")),
        "change_rate": num(o.get("bstp_nmix_prdy_ctrt")),
        "trade_value": num(o.get("acml_tr_pbmn")),            # 백만원
        "up": num(o.get("ascn_issu_cnt")),
        "down": num(o.get("down_issu_cnt")),
        "flat": num(o.get("stnr_issu_cnt")),
    }


def futures_from_rest(code, o, value_div=1000):
    """선물옵션 시세 FHMIF10000000 output1 → 선물 요약

    누적 거래대금 단위가 상품마다 달라 백만원으로 맞춘다 (2026-12-16 실측):
      코스피200 선물 = 천원 (619계약 × 744.15 × 25만 ≈ 1,150억 → 115,080,588) → value_div=1000
      미국달러 선물  = 원   (2,383계약 × $1만 × 1,340 ≈ 319억 → 31,926,683,000) → value_div=1_000_000
    """
    return {
        "code": code,
        "name": (o.get("hts_kor_isnm") or "").strip() or code,
        "price": num(o.get("futs_prpr")),
        "change": signed(o.get("futs_prdy_vrss"), o.get("prdy_vrss_sign")),
        "change_rate": num(o.get("futs_prdy_ctrt")),
        "volume": num(o.get("acml_vol")),                     # 계약 건수
        "trade_value": (lambda v: None if v is None else round(v / value_div, 1))(num(o.get("acml_tr_pbmn"))),  # 백만원
        "open_interest": num(o.get("hts_otst_stpl_qty")),
        "oi_change": num(o.get("otst_stpl_qty_icdc")),
        "basis": num(o.get("mrkt_basis") or o.get("basis")),
    }


def investor_from_rest(rows):
    """시장별 투자자매매동향(시세) FHPTJ04030000 → 외국인·기관·개인 순매수 대금(백만원)"""
    if isinstance(rows, list):
        rows = rows[0] if rows else {}
    rows = rows or {}
    return {
        "foreign": num(rows.get("frgn_ntby_tr_pbmn")),
        "institution": num(rows.get("orgn_ntby_tr_pbmn")),
        "individual": num(rows.get("prsn_ntby_tr_pbmn")),
        "foreign_qty": num(rows.get("frgn_ntby_qty")),
        "institution_qty": num(rows.get("orgn_ntby_qty")),
        "individual_qty": num(rows.get("prsn_ntby_qty")),
    }


def is_sector_code(code):
    """업종지수만 남긴다 (2026-12-16 실측: 목록에 VKOSPI·테마지수·해외 ETN 기초지수까지 섞여 옴)
    코스피 0005~0099, 코스닥 1005~1039(1042~1045 는 우량·벤처 등 소속부). 종합(0001/1001)·대형/중형/소형(0002~0004/1002~1004) 제외."""
    if not (code.isdigit() and len(code) == 4):
        return False
    n = int(code)
    return 5 <= n <= 99 or 1005 <= n <= 1039


# 업종별 전체시세(FHPUP02140000) 요청 구분 (2026-12-23 실측)
#   코스피는 소속 0(전업종) 한 번이면 된다. 코스닥은 0으로 부르면 ETF 기초지수 등 100개만 오고 코스닥 업종은 없다.
#   3(일반구분)에 17개 업종, 1(기타구분)에 1015 오락·문화가 있다.
SECTOR_QUERIES = {"코스피": ("0001", "K", ("0",)), "코스닥": ("1001", "Q", ("3", "1"))}


def open_minute(day):
    """정규장 개장 시각(자정부터의 분). 평소 09:00, 새해 첫 거래일(1/1 다음 첫 평일)은 개장식으로 10:00"""
    if day.month == 1 and 2 <= day.day <= 4 and day.weekday() < 5:
        if all(day.replace(day=d).weekday() >= 5 for d in range(2, day.day)):
            return 10 * 60
    return 9 * 60


def is_silent(minute, silent_sec, stock_count, open_min=540, limit=60):
    """웹소켓이 연결된 채 데이터만 끊겼는지. 접속매매 시간(개장 2분 뒤~15:19)에만 판단한다
    (장 시작 전·15:20 이후 동시호가에는 체결이 없는 것이 정상). minute = 자정부터의 분"""
    return open_min + 2 <= minute < 15 * 60 + 19 and stock_count >= 5 and silent_sec > limit


def is_closed_day(rows, day):
    """국내휴장일조회 CTCA0903R output → day(YYYYMMDD)가 휴장일이면 True. 그 날짜가 없으면 False(= 평소대로 실행)"""
    return any(r.get("bass_dt") == day and r.get("opnd_yn") == "N" for r in rows or [])


def sectors_from_rest(market, rows, top=5):
    """업종별 전체시세 FHPUP02140000 output2 → 강세·약세 업종.
    응답에 다른 시장 업종이 섞여 오므로 코드 앞자리로 그 시장 것만, 코드당 한 번만 쓴다."""
    items, seen = [], set()
    for r in rows or []:
        code = (r.get("bstp_cls_code") or "").strip()
        rate = num(r.get("bstp_nmix_prdy_ctrt"))
        if rate is None or not is_sector_code(code) or code in seen:
            continue
        if (int(code) >= 1000) != (market == "코스닥"):
            continue
        seen.add(code)
        rate = -abs(rate) if str(r.get("prdy_vrss_sign")) in ("4", "5") else rate
        items.append({"market": market, "code": code,
                      "name": (r.get("hts_kor_isnm") or "").strip(), "change_rate": rate})
    items.sort(key=lambda x: x["change_rate"], reverse=True)
    return items[:top], list(reversed(items[-top:])) if len(items) > top else []


def ranking_from_rest(rows, top=10):
    """등락률 순위 FHPST01700000 output → 종목 리스트"""
    out = []
    for r in (rows or [])[:top]:
        code = r.get("stck_shrn_iscd") or r.get("mksc_shrn_iscd")
        rate = num(r.get("prdy_ctrt"))
        if not code or rate is None:
            continue
        out.append({"code": code, "name": (r.get("hts_kor_isnm") or "").strip(),
                    "price": num(r.get("stck_prpr")), "change_rate": rate})
    return out


def theme_strength(theme_members, quotes, top=5):
    """테마별 평균 등락률. theme_members: {테마명: [코드...]}, quotes: {코드: {change_rate}}"""
    rows = []
    for name, codes in theme_members.items():
        rates = [quotes[c]["change_rate"] for c in codes
                 if c in quotes and quotes[c].get("change_rate") is not None]
        if len(rates) < 2:
            continue
        up = sum(1 for x in rates if x > 0)
        rows.append({"name": name, "avg_rate": round(sum(rates) / len(rates), 2),
                     "up": up, "count": len(rates)})
    rows.sort(key=lambda x: x["avg_rate"], reverse=True)
    strong = rows[:top]
    weak = list(reversed(rows[-top:])) if len(rows) > top else []
    return strong, weak


# ── 업종·테마 대표 종목 (2026-12-22) ──
# KIS 종목 마스터(kospi_code.mst / kosdaq_code.mst): 줄 끝 고정폭 구간의 앞부분이
#   [0:2] 증권그룹 [2:3] 시총규모 [3:7] 지수업종 대분류 [7:11] 중분류 [11:15] 소분류
# 고정폭 구간 길이는 공식 예제(stocks_info/kis_*_code_mst.py)의 228·222 에서 줄바꿈 1을 뺀 값.
MASTER_TAIL = {"K": 227, "Q": 221}


def sector_members_from_master(lines, market):
    """종목 마스터 줄 목록 → {업종지수코드: [종목코드...]}. market: 'K'(코스피) | 'Q'(코스닥)"""
    tail = MASTER_TAIL[market]
    out = {}
    for ln in lines:
        ln = ln.rstrip("\r\n")
        if len(ln) <= tail + 9:
            continue
        code, spec = ln[:9].strip(), ln[-tail:]
        if len(code) != 6 or spec[:2] != "ST":          # 주식만 (ETF·ETN·리츠 등 제외)
            continue
        for a in (3, 7, 11):
            s = spec[a:a + 4].strip()
            if not s.isdigit() or int(s) == 0:
                continue
            n = int(s)
            if market == "Q" and n < 1000:              # 코스닥이 앞자리 없이 오는 경우
                n += 1000
            key = f"{n:04d}"
            if is_sector_code(key) and code not in out.setdefault(key, []):
                out[key].append(code)
    return out


def leaders(groups, members, quotes, names, kind="up", min_value=1e8):
    """강세(약세) 테마·업종마다 가장 많이 오른(내린) 종목 1개씩.

    groups: [{"name", "code"?}, ...] 강한 순. members: {그룹 키: [종목코드]} — 키는 code 가 있으면 code, 없으면 name.
    같은 종목이 여러 그룹에 있으면 먼저 나온 그룹이 갖고 다음 그룹은 차순위 종목을 쓴다.
    우선주·스팩, 거래대금 1억 원 미만은 뺀다.
    """
    used, out = set(), []
    for g in groups:
        cands = []
        for c in members.get(g.get("code") or g["name"], []):
            q = quotes.get(c)
            nm = names.get(c)
            if c in used or not q or not nm or not c.endswith("0") or "스팩" in nm:
                continue
            r = q.get("change_rate")
            if r is None or (q.get("trade_value") or 0) < min_value or (r <= 0 if kind == "up" else r >= 0):
                continue
            cands.append((r, c))
        if not cands:
            continue
        r, c = max(cands) if kind == "up" else min(cands)
        used.add(c)
        out.append({"group": g["name"], "code": c, "name": names[c], "change_rate": r})
    return out


def pick_front_futures(lines):
    """지수선물 마스터(fo_idx_code_mts.mst, '|' 구분) 줄 목록 → 코스피200 선물 최근월물 단축코드.

    실제 형식(2026-12-16 확인):
      1|A01703|KR4A01730006|F 202703| |00000.00|1|2001|KOSPI200
      상품종류|단축코드|표준코드|종목명|ATM|행사가|월물구분(1=최근월)|기초자산코드|기초자산명
    미니(B|미니F …)·변동성(7|변동성F …)·코스닥150(3|코스닥150F …)은 종목명이 'F '로 시작하지 않아 빠진다.
    """
    cands = []
    for ln in lines:
        p = [x.strip() for x in ln.split("|")]
        if len(p) < 9:
            continue
        name, under = p[3], p[8].upper().replace(" ", "")
        if under != "KOSPI200" or not name.upper().startswith("F "):
            continue
        try:
            order = int(p[6])
        except ValueError:
            order = 99
        digits = "".join(ch for ch in name if ch.isdigit())
        cands.append((order, digits, p[1]))
    if not cands:
        return None
    cands.sort()
    return cands[0][2]


def pick_usd_futures(lines):
    """상품선물 마스터(fo_com_code.mst, 고정폭·cp949) 줄 목록 → 미국달러선물 최근월물 단축코드.

    KIS 공식 정제 코드(stocks_info/domestic_commodity_future_code.py)와 같은 위치로 자른다:
    [2:11] 단축코드, [23:55] 한글종목명.
    """
    cands = []
    for row in lines:
        code = row[2:11].strip()
        name = row[23:55].strip()
        if not code or not name:
            continue
        up = name.upper()
        toks = f" {up} "
        if not ("미국달러" in name or "USD" in up):
            continue
        if " F " not in toks or " SP " in toks or "미니" in name or "MINI" in up:
            continue
        cands.append((name, code))
    if not cands:
        return None

    def month_key(c):
        digits = "".join(ch for ch in c[0] if ch.isdigit())
        return digits[-6:] if digits else "999999"
    cands.sort(key=month_key)
    return cands[0][1]
