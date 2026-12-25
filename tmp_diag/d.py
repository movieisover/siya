import sys
sys.path.insert(0, 'src/data/collectors')
import kis_api
d = kis_api.kis_get("/uapi/domestic-stock/v1/quotations/chk-holiday", "CTCA0903R", {"BASS_DT": "20261225", "CTX_AREA_NK": "", "CTX_AREA_FK": ""})
print("== rt", (d or {}).get("rt_cd"), (d or {}).get("msg1"))
print("== rows", [(r.get("bass_dt"), r.get("opnd_yn")) for r in (d or {}).get("output") or []][:12])
