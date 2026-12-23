import sys
sys.path.insert(0, 'src/data/collectors')
import kis_api
U="/uapi/domestic-stock/v1/quotations/inquire-index-category-price"
def go(iscd, cls, blng):
    d = kis_api.kis_get(U, "FHPUP02140000", {"FID_COND_MRKT_DIV_CODE":"U","FID_INPUT_ISCD":iscd,"FID_COND_SCR_DIV_CODE":"20214","FID_MRKT_CLS_CODE":cls,"FID_BLNG_CLS_CODE":blng})
    rows = (d or {}).get("output2") or []
    print("==", iscd, cls, blng, "rt", (d or {}).get("rt_cd"), len(rows))
    print(", ".join(f"{r.get('bstp_cls_code')}:{(r.get('hts_kor_isnm') or '').strip()}" for r in rows))
for a in [("0001","K","0"),("1001","Q","0"),("1001","Q","1"),("1001","Q","2"),("1001","Q","3"),("1001","K","0"),("0001","Q","0")]:
    go(*a)
