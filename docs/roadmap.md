# 시야 (Siya) — 향후 로드맵 · 보류 작업

> 실시간 데이터 3단계 로드맵, 미착수 최적화, 아직 안 끝난 TODO. `CLAUDE.md` "현재 상태"가 여기를 가리킨다.

---

## 미착수 최적화 (성능)

- **[예정 — 중계 안정화 확인 후] 장 마감 종가를 중계 프로그램이 바로 `price_daily`에 저장** (2026-12-16 동철님 결정)
  - 배경: 일일 수집은 GitHub 예약이 밀려 저녁~다음 날 새벽에 도는 날이 있다. 장중 순회로 이미 전 종목 시세를 갖고 있으니 다시 부를 필요가 없다.
  - 방법: 15:30 장 마감 뒤 마지막 순회(시가·고가·저가·종가·거래량·등락률)를 `price_daily`에 오늘 날짜로 upsert(source `live`). `daily_update` ①시세 단계는 오늘 행이 이미 거의 다 있으면 빠진 종목만 수집, 없으면(집 PC 꺼짐) 지금처럼 전 종목 수집.
  - 효과: ①시세(전 종목 ~2,773콜, 약 1시간) 생략 → 3h20m → 2시간 남짓, 오늘 종가는 15:40에 반영. 여력이 되면 ②PER/PBR 재계산도 중계 쪽에서 바로.
  - 착수 조건: 중계 프로그램이 며칠간 끊김 없이 도는지(상태 줄·로그) 확인.

- **[예정 — 2027년 1월 착수, 3월 말 연간 시즌 전 시험 완료] 재무(연간·분기) 수집을 서울 서버에서 자동 실행** (2026-12-16 동철님 제안, 12-18 일정 합의: Cloudflare 이전 다음)
  - 방법: 시즌에만 도는 타이머 — 새 분기 첫날 `--quarters YYYYQn`, 다음 날부터 `--quarters YYYYQn --resume`(한도 분할, 핵심규칙 7), 끝나면 `compute_ttm.py` → 건수 점검 결과 남기기. 늦게 제출하는 회사를 위해 1~2주 뒤 한 번 더.
  - 먼저 고칠 것: `collect_financials.py`의 `YEARS` 하드코딩(2026 추가/자동화), `collect_quarterly.py`의 `range()` 조회에 PK 정렬 추가(핵심규칙 13), 완료 판정은 "성공 0·건너뜀만 남음" 기준, DART 일일 한도는 공시 수집과 공유. 서버 `.env`에 `DART_API_KEY`, 패키지 `opendartreader` 추가.

- **daily_update 병렬화**: 시세·수급·종목상태가 전종목 KIS 순차 호출(~8,300콜)이라 ~3h20m. `kis_api.py`의 rate limiter를 스레드 안전하게 고쳐 동시 5~8개로 병렬화하면 30~40분대로 단축 가능. **단 KIS 초당 제한 초과 시 앱키 일시 정지 위험** — 로컬 소량 테스트 먼저, 신중히. (현재는 `timeout-minutes: 330`으로 안정.)
- **`update_valuation` 종목별 개별 쿼리 일괄화**: PER/PBR 재계산이 종목마다 `price_daily`를 1건씩 조회(~2,700회). 일괄 조회로 리팩터하면 연결 수·시간 절감. 57014(핵심규칙 6)의 사촌 격 병목 — 병렬화와 함께.

---

## 실시간 데이터 로드맵

### 현재 (MVP): REST API + 배치 수집
```
장 마감 후 16:00 → GitHub Actions → KIS REST API → 전 종목 일괄 수집 → DB
```
- 장점: 비용 제로, 구현 간단, API 호출량 최소
- 한계: 장중 실시간 데이터 없음 (16:00 갱신 전까지 전일 종가)

> ⚠️ **Edge Function 해외 IP 제한**: Supabase Edge Function은 해외 서버에서 실행되어 KIS API가 IP를 차단함 (2026-04-15 확인)
> → Edge Function으로 KIS API 직접 호출 불가. 한국 서버 프록시 필요.

### 2단계 (상용화 초기): GitHub Actions 장중 주기적 수집
```
장중 매시 정각 → GitHub Actions → 테마/관심종목만 시세 갱신 (~1분)
```
- 대상: 테마 매핑 종목(~148개) + 관심종목 → 약 160개, ~1분 소요
- 구현: 별도 워크플로 추가 (09:00~15:30 매시 정각)
- GitHub Actions는 해외 서버이지만 KIS API는 REST 호출 시 IP 제한 없음 (토큰만 IP 바인딩)

### 3단계 (상용화 확장): 한국 서버 + 웹소켓 실시간

> **2026-12-16 1차 구현(A안, 사내)**: 한국 서버 대신 **집 PC**에서 `src/live/live_relay.py` 실행 → 웹소켓 실시간 + Supabase Broadcast. 남은 것: 해외선물(나스닥·WTI) 시세 신청 여부, 미 국채·실시간 환율 소스, 모바일 화면, PC가 꺼질 때를 대비한 서울 서버 이전.
```
한국 서버 (AWS Seoul / NCP 등)
  └── KIS 웹소켓 연결 (H0STCNT0: 실시간 체결가)
  └── 관심종목/선택 종목만 구독 등록
  └── 체결 데이터 수신 → Supabase Realtime으로 프론트엔드 푸시
```
- **핵심: 한국 내 서버 필수** (KIS API IP 제한 때문)
- 장점: 초단위 실시간, API 호출 제한 없음
- 필요 인프라: 상시 연결 유지할 한국 서버 (비용 발생)
- 시기: 사용자 수 증가 + 실시간 수요 확인 후
- 참고: 한투 API 웹소켓 연결 예제는 [open-trading-api GitHub](https://github.com/koreainvestment/open-trading-api) 참고

---

## TODO: 보류 작업

### [확정 — 추가 안건 2건 논의 후 한꺼번에 착수] 12/22 팀 의견 반영 6건 (2026-12-22 동철님 확정)
1. **종합점수**: ①적자 PER(0 이하)은 PER 점수 0점 ②PBR 하락은 1년 전 `valuation.pbr`과 비교 ③품질·개선을 최근 4분기(TTM) 기준으로(불가 종목은 연간 폴백), 화면의 ROE도 같은 기준 ④**관심종목 탭 점수 오류** — `useWatchlistStocks`가 전년값을 null로 넘겨 0으로 계산돼 개선 점수가 거의 만점(삼성전자 상세 51.8 / 관심종목 67.8). 원칙: **어느 화면에서든 같은 종목은 같은 점수** → 평균 PER 기준도 화면별(테마·시장·업종)로 다른 것을 업종 평균으로 통일(착수 전 동철님께 고지함).
2. **헤더 시계**: `2026.12.22(화) 19:47:05`, 한국 시간 고정.
3. **실시간 표에 관심종목 지표**(점수/PER/PBR/ROE/부채/배당) 추가. PER·PBR은 장중 가격 반영. 관심종목 탭과 계산 공유(향후 두 탭 통합 대비). 1번 먼저.
4. **공시 메인탭**: 전체 회원 공개, 기본 "주요 공시만" + "전체" 전환. `DisclosureTab`의 오늘 날짜가 UTC라 09시 전엔 어제로 열리는 오류 수정.
5. **최신 공시 카드**: "미연결" 칸을 교체. 공시 제목이 길어 이 칸을 넓게, 나머지 지표 칸은 좁게. 클릭하면 레이어로 내용(+원문 열기). 수집은 GitHub(하루 4회 예약이 밀림) → AWS 서버 평일 2분 간격으로. DART 목록엔 시각이 없어 최초 발견 시각 컬럼 필요(`collected_at`은 재수집 때 덮어써짐). DART 원문 iframe 가능 여부 확인 필요.
6. **좌우 3개씩**: 왼쪽 투자자별·테마 강약·테마 강세/약세 종목, 오른쪽 업종 강약·업종 강세/약세 종목·등락률 상하위. 강세종목 = 강세 테마(업종) 5개에서 가장 많이 오른 종목 1개씩, 약세는 반대. 업종은 KRX 업종을 종목별로 새로 받아야 함(`stocks.sector`는 KSIC 162개). 좁은 화면은 현재 배치 유지.


### [예정 — 서버 수집이 며칠 안정된 뒤] 웹 화면 배포를 Vercel 무료 → Cloudflare로 이전 (2026-12-17 동철님 결정)
- **이유**: Vercel에 월 요금제 결제 내역이 없어 무료(Hobby)로 보이는데, Hobby는 개인·비상업 용도 한정. 시야는 ETS 사업이고 사내에서 쓰므로 약관에 어긋날 소지. **유료 서비스·투자 설명을 시작하기 전에** 끝낸다.
- **AWS 중계 서버로 옮기지 않는 이유**: 서버 장애 시 화면·실시간·수집이 함께 멈추고, KIS·DB 키가 있는 1GB 서버를 외부에 공개하게 되며, 자동 배포·인증서·보안 관리를 떠안는다.
- **대안**: Vercel Pro(월 20달러 수준, 결제 전 금액 확인) — 이전에 문제가 있으면 이쪽.
- **순서**
  1. Cloudflare 무료 요금제의 상업적 이용 조건 확인(안 되면 Pro로).
  2. Vercel은 켜 둔 채 Cloudflare에 같은 저장소 연결(루트 `app`, `npm run build` → `dist`), Vercel 환경변수(`VITE_*`) 이름 대조해 등록.
  3. 임시 주소에서 시험: 로그인, 실시간 탭, 시야 AI, 비밀번호 재설정 링크, 모바일 PWA. Supabase Auth 허용 주소와 Edge Function CORS도 확인.
  4. 정상이면 Namecheap에서 `stocksiya.com` 주소 연결 변경(메일용 레코드는 건드리지 않음, 장 마감 후 진행). 문제 시 이전 값으로 복귀.
  5. 며칠 확인 뒤 Vercel 프로젝트 정리. 같은 계정의 `haimusic.io` 도메인은 별개이니 건드리지 않는다.


### pykrx API — 완전 대체 완료 (KIS API)
- **상태**: 2026-04-01 기준 pykrx 고장 → KIS API로 전면 대체 완료
- **시세**: KIS API 일봉 조회 ✅
- **수급**: KIS API 투자자별 매매동향 ✅
- **PER/PBR**: FDR 발행주식수 + 자체계산 ✅
- **RSI/MACD**: 자체계산 ✅
- **결론**: pykrx import 제거, GitHub Actions에서도 제거 (2026-05-13)
- **세션 시작 시 pykrx 복구 확인 불필요**

### Claude API 크레딧 충전 필요
- **상태**: API 키 발급 및 `app/.env` 입력 완료 (2026-04-07)
- **문제**: Evaluation access(무료) 플랜 크레딧 소진 → "Your credit balance is too low" 에러
- **해결**: console.anthropic.com → Plans & Billing → 크레딧 구매 (최소 $5)
- **영향**: 키 없이도 앱 정상 실행, 시야 AI 탭에서 질문 시에만 에러 발생

### 시야 AI: 직접 호출 → Edge Function 프록시 전환
- **현재 방식**: 프론트에서 Claude API 직접 호출 (`lib/ai.ts`)
- **문제**: API 키가 클라이언트(앱)에 포함됨 — 배포 시 보안 이슈
- **전환 계획**: Supabase Edge Function으로 프록시 생성, `lib/ai.ts`의 엔드포인트만 변경
- **전환 시점**: MVP 완료 후 배포 준비 단계에서 실행

### 데이터 자동 수집 설정 (UI 마무리 후 진행)
- **방법**: GitHub Actions (기존 Python 스크립트 재활용, 무료)
- **스케줄**: 매일 장 마감 후 (KST 16:30 = UTC 07:30)
- **수집 항목**:
  - 매일 16:00: 일별 시세(KIS API), PER/PBR(자체계산), RSI/MACD(자체계산), 기관/외국인 수급(KIS API)
  - 매주 월요일 17:00: 배당 DPS/수익률 + 배당 일정(KIS API ksdinfo/dividend)
  - 매시 정각 (09~18시): DART 공시 목록
  - 월 1회: 종목 마스터 (신규 상장/상폐 반영)
  - 연 1회: 재무제표 (4~5월 사업보고서 공시 후)
- **순서**: UI 마무리 → 자동화 설정 → 배포

### 2025년 사업보고서 수집 ✅ 완료 (2026-04-07)
- `update_financials_2025.py` 실행 완료 — 2025년 2,356개 수집 + 2022년 2,036건 삭제
- 최종 상태: 2023년 2,427개 / 2024년 2,560개 / 2025년 2,591개
- `collect_financials.py`의 YEARS도 [2025, 2024, 2023]으로 변경 완료

---

## 참고 링크

- [FinanceDataReader GitHub](https://github.com/financedata-org/FinanceDataReader)
- [pykrx GitHub](https://github.com/sharebook-kr/pykrx)
- [OpenDartReader GitHub](https://github.com/FinanceData/OpenDartReader)
- [TradingView-Screener GitHub](https://github.com/shner-elmo/TradingView-Screener)
- [DART API 키 발급](https://opendart.fss.or.kr/)
- [Tauri 공식 문서](https://tauri.app/)
