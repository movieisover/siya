const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const lu = require("react-icons/lu");
const { applyTheme } = require("/root/.claude/skills/synced/f974b076-b5ef-4ab7-90f8-9733d9d9af5a_54af5847-f391-4b15-acd2-fd16225559cc/pptx/scripts/apply_theme.js");

const THEME = {
  name: "Siya",
  headFontFace: "Malgun Gothic",
  bodyFontFace: "Malgun Gothic",
  colors: {
    dk1: "1F2937", lt1: "FFFFFF", dk2: "0B1B33", lt2: "F3F6FB",
    accent1: "2F6BFF", accent2: "F5A524", accent3: "12B886", accent4: "64748B",
    accent5: "9DB4FF", accent6: "E5484D", hlink: "2F6BFF", folHlink: "64748B",
  },
};
const HEX = { navy: "0B1B33", blue: "2F6BFF", amber: "F5A524", green: "12B886", slate: "64748B", ink: "1F2937", grid: "E2E8F0", red: "E5484D" };

// Siya opening artwork, redrawn from app/src/components/common/SplashModal.tsx
async function introChart() {
  const pts = "0,300 50,290 100,295 150,280 200,285 250,270 300,250 350,240 400,220 440,200 480,170 520,150 560,120 600,130 640,100 680,70 720,50 760,35 800,20";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 350" width="2400" height="1050">
  <defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4F8EF7" stop-opacity="0.32"/><stop offset="1" stop-color="#4F8EF7" stop-opacity="0"/></linearGradient>
  <linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4F8EF7" stop-opacity="0.35"/><stop offset="1" stop-color="#6FA3FF"/></linearGradient></defs>
  <line x1="0" y1="87" x2="800" y2="87" stroke="#4A9EFF" stroke-opacity="0.08"/><line x1="0" y1="175" x2="800" y2="175" stroke="#4A9EFF" stroke-opacity="0.08"/><line x1="0" y1="262" x2="800" y2="262" stroke="#4A9EFF" stroke-opacity="0.08"/>
  <polygon points="${pts} 800,350 0,350" fill="url(#a)"/>
  <polyline points="${pts}" fill="none" stroke="url(#l)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="784" cy="26" r="14" fill="#4F8EF7" fill-opacity="0.3"/><circle cx="784" cy="26" r="6.5" fill="#4F8EF7"/></svg>`;
  return "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
}
async function siyaLogo() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="512" height="512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse"><stop stop-color="#4F8EF7"/><stop offset="1" stop-color="#1B5FD1"/></linearGradient></defs>
  <rect width="48" height="48" rx="12" fill="url(#g)"/><path d="M14 28L20 18L26 24L34 14" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="34" cy="14" r="3" fill="#fff"/></svg>`;
  return "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
}

async function icon(Comp, color = "FFFFFF", size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: "#" + color, size: String(size) }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
  pres.title = "시야(Siya) 사업개요서";
  pres.author = "한동철";
  pres.company = "ETS 주식회사";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;
  const W = 13.333, M = 0.6;

  // ---------- Layouts ----------
  pres.defineSlideMaster({
    title: "COVER",
    background: { color: C.text2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: M, y: 1.85, w: W - 2 * M, h: 2.1, fontSize: 56, bold: true, color: C.background1, valign: "middle", align: "center", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: M, y: 4.25, w: W - 2 * M, h: 0.6, fontSize: 18, color: C.accent5, valign: "top", align: "center", margin: 0 }, text: "" } },
    ],
  });
  pres.defineSlideMaster({
    title: "CONTENT",
    background: { color: C.background1 },
    margin: [0.6, 0.6, 0.7, 0.6],
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: M, y: 0.42, w: W - 2 * M, h: 0.75, fontSize: 28, bold: true, color: C.text2, valign: "middle", align: "left", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "kicker", type: "body", x: M, y: 0.12, w: 6, h: 0.32, fontSize: 11, bold: true, color: C.accent1, valign: "middle", margin: 0 }, text: "" } },
      { text: { text: "SIYA  ·  사업개요서", options: { x: M, y: 7.02, w: 4, h: 0.3, fontSize: 9, color: C.accent4, margin: 0 } } },
    ],
    slideNumber: { x: W - M - 0.6, y: 7.02, w: 0.6, h: 0.3, fontSize: 9, color: C.accent4, align: "right" },
  });
  pres.defineSlideMaster({
    title: "DARK",
    background: { color: C.text2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: M, y: 0.42, w: W - 2 * M, h: 0.75, fontSize: 28, bold: true, color: C.background1, valign: "middle", align: "left", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "kicker", type: "body", x: M, y: 0.12, w: 6, h: 0.32, fontSize: 11, bold: true, color: C.accent2, valign: "middle", margin: 0 }, text: "" } },
    ],
    slideNumber: { x: W - M - 0.6, y: 7.02, w: 0.6, h: 0.3, fontSize: 9, color: C.accent5, align: "right" },
  });

  const content = (section, kicker, title, master = "CONTENT") => {
    const s = pres.addSlide({ masterName: master, sectionTitle: section });
    s.addText(kicker, { placeholder: "kicker" });
    s.addText(title, { placeholder: "title" });
    return s;
  };
  const card = (s, x, y, w, h, fill, name) =>
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: fill }, line: { color: fill, width: 0 }, objectName: name });
  const circleIcon = async (s, x, y, d, fill, Comp, name) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill, width: 0 }, objectName: name + " circle" });
    const p = d * 0.22;
    s.addImage({ data: await icon(Comp), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p, altText: name, objectName: name + " icon" });
  };
  const T = (s, text, opt) => s.addText(text, Object.assign({ isTextBox: true, margin: 0, valign: "top", fontSize: 14, color: C.text1 }, opt));
  const CANDLE = "image/png;base64," + require("fs").readFileSync(__dirname + "/candle_round.png").toString("base64");
  const coverArt = async (s) => {
    s.addImage({ data: await introChart(), x: 6.1, y: 4.05, w: 7.233, h: 3.165, altText: "시야 오프닝 상승 차트", objectName: "intro chart" });
  };

  // ================= 1. Cover =================
  pres.addSection({ title: "표지" });
  {
    const s = pres.addSlide({ masterName: "COVER", sectionTitle: "표지" });
    s.addText("시장을 넓게 보고,\n원칙대로 실행한다", { placeholder: "title" });
    T(s, "SIYA  ·  사업개요서", { x: M, y: 1.2, w: W - 2 * M, h: 0.55, align: "center", fontSize: 21, bold: true, color: C.accent2, charSpacing: 2, objectName: "brand" });
    // three pillars, one per line
    const rows = [["시야", "한국 주식 분석 플랫폼", HEX.blue], ["시야트레이더", "규칙 기반 자동매매", HEX.green], ["시야 Live", "실시간 시장 대시보드", HEX.amber]];
    rows.forEach(([n, d, c], i) => {
      const y = 4.3 + i * 0.5, px = 4.6;
      s.addShape(pres.shapes.OVAL, { x: px, y: y + 0.11, w: 0.14, h: 0.14, fill: { color: c }, line: { color: c, width: 0 }, objectName: "pillar dot " + (i + 1) });
      T(s, n, { x: px + 0.32, y, w: 1.75, h: 0.36, fontSize: 17, bold: true, color: C.background1, valign: "middle", objectName: "pillar name " + (i + 1) });
      T(s, d, { x: px + 1.95, y, w: 3.0, h: 0.36, fontSize: 17, color: C.accent5, valign: "middle", objectName: "pillar desc " + (i + 1) });
    });
    T(s, "ETS 주식회사  ·  stocksiya.com", { x: M, y: 6.6, w: 6, h: 0.4, fontSize: 14, bold: true, color: C.accent5, objectName: "company" });
    await coverArt(s);
  }

  // ================= 2. Summary =================
  pres.addSection({ title: "개요" });
  {
    const s = content("개요", "EXECUTIVE SUMMARY", "분석·자동매매·실시간 화면, 세 서비스가 같은 데이터를 씁니다");
    const cols = [
      { t: "시야", sub: "분석 플랫폼 · 운영 중", d: "전 종목 재무·수급·테마를 매일 수집해 테마 분석과 스크리너, AI 해설로 종목을 좁힙니다", Ic: lu.LuEye, c: HEX.blue },
      { t: "시야트레이더", sub: "자동매매 · 페이퍼 검증 중", d: "논문으로 효과가 확인된 가치·수익성 기준으로 20종목을 고르고, 정해 둔 규칙대로만 사고팝니다", Ic: lu.LuBot, c: HEX.green },
      { t: "시야 Live", sub: "실시간 대시보드 · 계획", d: "장중 지표와 주요 종목을 한 화면에 띄웁니다. 여력이 생기면 유튜브로도 내보냅니다", Ic: lu.LuRadio, c: HEX.amber },
    ];
    const cw = 3.85, gap = 0.3, y0 = 1.6;
    for (let i = 0; i < 3; i++) {
      const x = M + i * (cw + gap), c = cols[i];
      card(s, x, y0, cw, 3.25, "F3F6FB", "pillar " + c.t);
      await circleIcon(s, x + 0.35, y0 + 0.35, 0.75, c.c, c.Ic, c.t);
      T(s, c.t, { x: x + 0.35, y: y0 + 1.25, w: cw - 0.7, h: 0.45, fontSize: 22, bold: true, color: C.text2 });
      T(s, c.sub, { x: x + 0.35, y: y0 + 1.7, w: cw - 0.7, h: 0.3, fontSize: 12, bold: true, color: c.c === HEX.amber ? "B7791F" : c.c });
      T(s, c.d, { x: x + 0.35, y: y0 + 2.1, w: cw - 0.7, h: 1.0, fontSize: 14, color: C.text1 });
    }
    const stats = [["2,773", "분석 대상 종목 (KOSPI+KOSDAQ)"], ["31개", "자체 테마 · 267개 종목 매핑"], ["1,442만 명", "국내 개인 주식 소유자 (2025년 말)"], ["1억 원", "가상 자본 페이퍼 트레이딩 가동"]];
    const sw = (W - 2 * M - 3 * 0.3) / 4;
    for (let i = 0; i < 4; i++) {
      const x = M + i * (sw + 0.3);
      T(s, stats[i][0], { x, y: 5.15, w: sw, h: 0.75, fontSize: 32, bold: true, color: C.accent1 });
      T(s, stats[i][1], { x, y: 5.9, w: sw, h: 0.6, fontSize: 12, color: C.accent4 });
    }
    s.addNotes("시야는 이미 라이브로 운영 중인 분석 플랫폼이고, 시야트레이더는 그 데이터 위에서 규칙 기반 매매를 검증 중입니다. 시야 Live는 실시간 대시보드 계획입니다.");
  }

  // ================= 3. Problem =================
  pres.addSection({ title: "문제와 해법" });
  {
    const s = content("문제와 해법", "PROBLEM", "개인투자자는 1,442만 명, 근거를 갖고 고를 도구는 부족합니다");
    // left big stat
    card(s, M, 1.6, 4.6, 4.9, HEX.navy, "stat panel");
    T(s, "60.4%", { x: M + 0.45, y: 2.0, w: 3.8, h: 1.1, fontSize: 60, bold: true, color: C.accent2 });
    T(s, "개인투자자 1,446만 6천 명 중 보유 주식이 1천만 원 미만인 비율", { x: M + 0.45, y: 3.2, w: 3.7, h: 0.9, fontSize: 14, color: C.background1 });
    T(s, "99.1%", { x: M + 0.45, y: 4.3, w: 3.8, h: 0.8, fontSize: 40, bold: true, color: C.accent5 });
    T(s, "상장사 주식 소유자 중 개인 비중 (2025년 말, 예탁결제원)", { x: M + 0.45, y: 5.15, w: 3.7, h: 0.9, fontSize: 14, color: C.background1 });
    const probs = [
      { t: "데이터는 많은데 판단 근거는 없습니다", d: "HTS·MTS는 시세와 재무를 보여줄 뿐, 무엇을 왜 사야 하는지는 개인 몫입니다", Ic: lu.LuLayers },
      { t: "검증 안 된 추천이 넘칩니다", d: "유튜브·리딩방·유사투자자문의 종목 추천은 근거와 성과를 확인하기 어렵습니다", Ic: lu.LuMegaphone },
      { t: "감정이 매매를 망칩니다", d: "손절을 미루고 물타기를 하다가, 단타로 산 종목을 장기 보유로 돌려 버리는 일이 흔합니다", Ic: lu.LuHeartCrack },
    ];
    for (let i = 0; i < 3; i++) {
      const y = 1.65 + i * 1.65, x = M + 5.0;
      await circleIcon(s, x, y + 0.05, 0.7, HEX.red, probs[i].Ic, probs[i].t);
      T(s, probs[i].t, { x: x + 0.95, y, w: 6.4, h: 0.45, fontSize: 18, bold: true, color: C.text2 });
      T(s, probs[i].d, { x: x + 0.95, y: y + 0.5, w: 6.4, h: 0.8, fontSize: 14, color: C.text1 });
    }
    s.addNotes("출처: 한국예탁결제원 2025년 12월 결산 상장법인 주식 소유자 현황(2026-03-18), 예탁원 제출 자료(2026-06-22 보도).");
  }

  // ================= 4. Solution =================
  {
    const s = content("문제와 해법", "SOLUTION", "시야가 종목을 고르면 시야트레이더가 정해 둔 규칙대로 사고팝니다");
    const steps = [
      { n: "01", t: "넓게 봅니다", d: "2,773종목 재무·수급·공시·테마를 매일 자동 수집", c: HEX.blue, Ic: lu.LuScanSearch },
      { n: "02", t: "근거로 좁힙니다", d: "테마 신뢰도·종합점수·문헌 기반 팩터로 후보 선별", c: HEX.blue, Ic: lu.LuFilter },
      { n: "03", t: "설명합니다", d: "시야 AI가 데이터와 공시를 묶어 종목을 해설", c: HEX.blue, Ic: lu.LuMessageSquareText },
      { n: "04", t: "실행합니다", d: "살 때 정한 손절선과 보유 기간을 끝까지 지킵니다", c: HEX.green, Ic: lu.LuShieldCheck },
    ];
    const bw = 2.75, gap = 0.33, y = 1.9;
    for (let i = 0; i < 4; i++) {
      const x = M + i * (bw + gap), st = steps[i];
      card(s, x, y, bw, 3.4, "F3F6FB", "step " + st.n);
      await circleIcon(s, x + 0.3, y + 0.3, 0.7, st.c, st.Ic, st.t);
      T(s, st.n, { x: x + bw - 0.9, y: y + 0.35, w: 0.6, h: 0.4, fontSize: 16, bold: true, color: C.accent4, align: "right" });
      T(s, st.t, { x: x + 0.3, y: y + 1.25, w: bw - 0.6, h: 0.5, fontSize: 20, bold: true, color: C.text2 });
      T(s, st.d, { x: x + 0.3, y: y + 1.85, w: bw - 0.6, h: 1.3, fontSize: 14, color: C.text1 });
      if (i < 3) s.addShape(pres.shapes.LINE, { x: x + bw + 0.05, y: y + 1.7, w: gap - 0.1, h: 0, line: { color: "94A3B8", width: 1.5, endArrowType: "triangle" }, objectName: "arrow " + i });
    }
    card(s, M, 5.65, W - 2 * M, 0.95, HEX.navy, "principle bar");
    T(s, "운영 원칙", { x: M + 0.35, y: 5.88, w: 1.6, h: 0.5, fontSize: 14, bold: true, color: C.accent2, valign: "middle" });
    T(s, "AI는 해설과 보조 필터에만 쓰고 매수·매도 결정은 맡기지 않습니다. 수익 전략보다 손실 방지 장치를 먼저 만듭니다", { x: M + 1.95, y: 5.88, w: W - 2 * M - 2.3, h: 0.5, fontSize: 14, color: C.background1, valign: "middle" });
  }

  // ================= 5. Product: Siya =================
  pres.addSection({ title: "제품" });
  {
    const s = content("제품", "PRODUCT 1 · 시야", "시야는 stocksiya.com에서 지금 운영 중입니다");
    // real screenshot
    const iw = 7.4, ih = iw * 728 / 1568;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: M - 0.06, y: 1.55 - 0.06, w: iw + 0.12, h: ih + 0.12, rectRadius: 0.08, fill: { color: "111827" }, line: { color: "111827", width: 0 }, shadow: { type: "outer", color: "000000", opacity: 0.25, blur: 8, offset: 3, angle: 90 }, objectName: "shot frame" });
    s.addImage({ path: "shot_theme.png", x: M, y: 1.55, w: iw, h: ih, altText: "시야 테마 분석 화면: 왼쪽 테마 목록과 신호, 가운데 차트와 종목 점수 목록, 오른쪽 종목 상세와 100점 종합점수", objectName: "screenshot theme" });
    T(s, "실제 운영 화면 · 테마 분석 (2026년 12월 11일 종가 기준)", { x: M, y: 1.55 + ih + 0.12, w: iw, h: 0.3, fontSize: 10, color: C.accent4 });
    const chips = [["31개", "테마별 신뢰도·타이밍 신호"], ["100점", "품질·밸류·개선 종합점수"], ["매일", "장 마감 후 전 종목 갱신"]];
    chips.forEach((c, i) => {
      const x = M + i * 2.53, y = 5.55;
      card(s, x, y, 2.35, 1.05, "F3F6FB", "chip " + i);
      T(s, c[0], { x: x + 0.2, y: y + 0.12, w: 2.0, h: 0.45, fontSize: 20, bold: true, color: C.accent1 });
      T(s, c[1], { x: x + 0.2, y: y + 0.6, w: 2.05, h: 0.35, fontSize: 11, color: C.text1 });
    });
    // feature list
    const feats = [
      ["테마 분석 (Top-down)", "거래량·수급·동반상승으로 뜨는 테마와 관련 종목 포착"],
      ["스크리너 (Bottom-up)", "ROE·PER·PBR·부채비율 필터와 종합점수 정렬"],
      ["공시 모니터링", "DART 공시를 3시간 간격으로 자동 수집"],
      ["사용자 맞춤 테마", "나만의 테마를 만들어 종목 묶음 관리"],
      ["시야 AI", "DB 데이터와 웹 검색을 묶은 Claude 기반 종목 해설"],
    ];
    const fx = M + 7.75;
    feats.forEach((f, i) => {
      const y = 1.6 + i * 0.98;
      s.addShape(pres.shapes.OVAL, { x: fx, y: y + 0.08, w: 0.28, h: 0.28, fill: { color: HEX.blue }, line: { color: HEX.blue, width: 0 }, objectName: "dot " + i });
      T(s, f[0], { x: fx + 0.45, y, w: 3.9, h: 0.42, fontSize: 16, bold: true, color: C.text2 });
      T(s, f[1], { x: fx + 0.45, y: y + 0.42, w: 3.9, h: 0.55, fontSize: 13, color: C.text1 });
    });
  }

  // ================= 5b. Screener =================
  {
    const s = content("제품", "PRODUCT 1 · 스크리너", "스크리너는 100점 만점 점수로 종목 순위를 매깁니다");
    const iw = 6.9, ih = iw * 728 / 1568;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: M - 0.05, y: 1.55 - 0.05, w: iw + 0.1, h: ih + 0.1, rectRadius: 0.06, fill: { color: "111827" }, line: { color: "111827", width: 0 }, objectName: "screener frame" });
    s.addImage({ path: "shot_screener.png", x: M, y: 1.55, w: iw, h: ih, altText: "시야 스크리너 화면: 왼쪽 PER·PBR·ROE·부채비율·배당 필터, 가운데 종합점수순 종목 목록, 오른쪽 종목 상세", objectName: "screenshot screener" });
    T(s, "실제 운영 화면 · 스크리너 (필터 결과 56개 종목, 2026년 12월 11일 종가 기준)", { x: M, y: 1.55 + ih + 0.08, w: iw, h: 0.3, fontSize: 10, color: C.accent4 });
    // step 1 filter
    const fy = 5.3;
    T(s, "1단계  자격 필터 · 네 조건을 모두 넘은 종목만 점수를 받습니다", { x: M, y: fy, w: iw, h: 0.4, fontSize: 14, bold: true, color: C.text2 });
    const fl = [["ROE", "10% 이상"], ["PBR", "1.5 이하"], ["PER", "흑자 · 업종 평균 ×1.2 이하"], ["부채비율", "100% 이하"]];
    const fw = [1.45, 1.45, 2.4, 1.45];
    let fx = M;
    fl.forEach((f, i) => {
      card(s, fx, fy + 0.5, fw[i], 0.95, "F3F6FB", "filter " + f[0]);
      T(s, f[0], { x: fx + 0.18, y: fy + 0.6, w: fw[i] - 0.3, h: 0.35, fontSize: 12, bold: true, color: C.accent1 });
      T(s, f[1], { x: fx + 0.18, y: fy + 0.95, w: fw[i] - 0.3, h: 0.4, fontSize: 12, color: C.text1 });
      fx += fw[i] + 0.05 + 0.02;
    });
    // right: score composition
    const rx = M + 7.3, rw = W - M - rx;
    T(s, "2단계  종합점수 100점", { x: rx, y: 1.55, w: rw, h: 0.4, fontSize: 14, bold: true, color: C.text2 });
    const segs = [["품질", 50, HEX.blue], ["밸류", 20, "8B5CF6"], ["개선", 30, HEX.amber]];
    let sx = rx;
    segs.forEach(([n, v, c]) => {
      const w = rw * v / 100;
      s.addShape(pres.shapes.RECTANGLE, { x: sx, y: 2.05, w: w - 0.03, h: 0.5, fill: { color: c }, line: { color: c, width: 0 }, objectName: "seg " + n });
      T(s, n + " " + v, { x: sx, y: 2.05, w: w - 0.03, h: 0.5, fontSize: 13, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
      sx += w;
    });
    const det = [
      ["품질 50", "ROE 20 · ROA 15 · 영업이익률 15", HEX.blue],
      ["밸류 20", "PBR 10 · 업종 평균 대비 PER 10", "8B5CF6"],
      ["개선 30", "ROE 개선 12 · 이익률 개선 12 · PBR 하락 6", "B7791F"],
    ];
    det.forEach((d, i) => {
      const y = 2.75 + i * 0.45;
      T(s, d[0], { x: rx, y, w: 1.0, h: 0.4, fontSize: 12, bold: true, color: d[2] });
      T(s, d[1], { x: rx + 1.0, y, w: rw - 1.0, h: 0.4, fontSize: 12, color: C.text1 });
    });
    card(s, rx, 4.25, rw, 2.6, HEX.navy, "diff panel");
    T(s, "시야 점수의 계산 원칙", { x: rx + 0.3, y: 4.42, w: rw - 0.6, h: 0.4, fontSize: 15, bold: true, color: C.accent2 });
    const df = [
      "PER은 업종 평균과 비교합니다. 바이오와 은행을 같은 기준으로 보지 않기 위해서입니다",
      "실적은 최근 4분기 합계로, 주당 가치는 지배주주 몫으로 계산합니다",
      "작년보다 나아진 정도는 따로 점수를 줍니다",
      "항목마다 상한을 둬서 튀는 값 하나가 순위를 뒤집지 못하게 했습니다",
    ];
    s.addText(df.map((p, i) => ({ text: p, options: { bullet: true, breakLine: i < df.length - 1, paraSpaceAfter: 5 } })),
      { isTextBox: true, x: rx + 0.3, y: 4.9, w: rw - 0.55, h: 1.85, fontSize: 12, color: "FFFFFF", margin: 0, valign: "top" });
    s.addNotes("점수 산식 출처: stock-analyzer docs/로직.md 3장. 필터 기본값은 사용자가 슬라이더로 조정 가능.");
  }

  // ================= 5c. Theme + Detail =================
  {
    const s = content("제품", "PRODUCT 1 · 테마 분석 · 종목 상세", "테마 분석에서 찾은 종목은 상세 화면에서 재무와 수급까지 확인합니다");
    const ih = 4.95, tw = ih * 276 / 728, dw = ih * 490 / 728;
    const frame = (x, w, name) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - 0.05, y: 1.55 - 0.05, w: w + 0.1, h: ih + 0.1, rectRadius: 0.06, fill: { color: "111827" }, line: { color: "111827", width: 0 }, objectName: name });
    frame(M, tw, "theme frame");
    s.addImage({ path: "crop_themes.png", x: M, y: 1.55, w: tw, h: ih, altText: "테마 목록: 테마별 신뢰도 등급(HIGH·MEDIUM·LOW)과 RSI·골든크로스 비율, 타이밍 신호", objectName: "screenshot themes" });
    const tx = M + tw + 0.3, txw = 3.55;
    T(s, "테마 분석 (Top-down)", { x: tx, y: 1.55, w: txw, h: 0.45, fontSize: 17, bold: true, color: C.text2 });
    T(s, "31개 테마, 267개 종목을 매일 계산해 요즘 돈이 몰리는 테마를 보여줍니다", { x: tx, y: 2.05, w: txw, h: 0.65, fontSize: 12, color: C.text1 });
    const tf = [["신뢰도 100점", "거래량 급증 30 + 기관·외국인 수급 50 + 동반상승 20 → HIGH · MEDIUM · LOW"], ["타이밍", "테마 평균 RSI와 MACD 골든크로스 비율 → 진입 적기 · 관망 · 과열 주의"], ["종목 줄 세우기", "테마 안 종목을 종합점수로 정렬, PER은 테마 평균과 비교"]];
    tf.forEach((f, i) => {
      const y = 2.85 + i * 1.2;
      card(s, tx, y, txw, 1.05, "F3F6FB", "theme rule " + i);
      T(s, f[0], { x: tx + 0.2, y: y + 0.1, w: txw - 0.4, h: 0.35, fontSize: 12, bold: true, color: C.accent1 });
      T(s, f[1], { x: tx + 0.2, y: y + 0.45, w: txw - 0.4, h: 0.55, fontSize: 11, color: C.text1 });
    });
    const dx = tx + txw + 0.35;
    frame(dx, dw, "detail frame");
    s.addImage({ path: "shot_detail.png", x: dx, y: 1.55, w: dw, h: ih, altText: "종목 상세: 재무 추이, 동종업계 비교 막대, 경쟁사 개별 비교 표, 환율 민감도, 기관·외국인 수급", objectName: "screenshot detail" });
    const rx = dx + dw + 0.3, rw = W - M - rx;
    T(s, "종목 상세", { x: rx, y: 1.55, w: rw, h: 0.45, fontSize: 17, bold: true, color: C.text2 });
    const items = ["52주 위치와 종합점수 분해", "핵심 지표를 업종 평균과 비교", "매출·이익 3년 재무 추이", "동종업계·경쟁사 5곳 나란히 비교", "환율 민감도와 기관·외국인 수급", "배당 일정과 이력"];
    s.addText(items.map((p, i) => ({ text: p, options: { bullet: true, breakLine: i < items.length - 1, paraSpaceAfter: 9 } })),
      { isTextBox: true, x: rx, y: 2.1, w: rw, h: 4.3, fontSize: 12, color: C.text1, margin: 0, valign: "top" });
    T(s, "실제 운영 화면", { x: M, y: 1.55 + ih + 0.08, w: 4, h: 0.3, fontSize: 10, color: C.accent4 });
  }

  // ================= 5d. Disclosure / custom theme / AI =================
  {
    const s = content("제품", "PRODUCT 1 · 공시 · 맞춤 테마 · 시야 AI", "공시, 내 테마, AI 해설도 같은 화면에서 봅니다");
    const cw = 3.85, gap = 0.29, y0 = 1.55, imgH = 2.6;
    const cols = [
      { t: "공시 모니터링", d: "DART 공시를 3시간마다 가져옵니다. 날짜나 회사 이름, 공시 제목으로 검색할 수 있습니다", img: "crop_disc.png", alt: "공시사항 탭: 날짜별 DART 공시 목록 500건", Ic: lu.LuFileText },
      { t: "사용자 맞춤 테마", d: "기본 31개 테마 외에 내 테마를 만들 수 있습니다. 종목을 검색해 넣고 빼면서 자주 보는 종목을 내 기준으로 묶어 둡니다", img: "crop_edit.png", alt: "테마·종목 편집 모드: 새 테마 추가, 테마 이름 수정·삭제, 종목 검색 추가", Ic: lu.LuFolderPlus },
      { t: "시야 AI", d: "질문하면 Claude가 시야 DB의 재무 숫자와 최신 뉴스를 보고 강점과 리스크를 정리합니다. DB 숫자를 먼저 넘겨 지어낸 답을 줄였습니다", img: null, Ic: lu.LuSparkles },
    ];
    for (let i = 0; i < 3; i++) {
      const x = M + i * (cw + gap), c = cols[i];
      card(s, x, y0, cw, 4.95, "F3F6FB", "feature " + c.t);
      if (c.img) {
        s.addImage({ path: c.img, x: x + 0.15, y: y0 + 0.15, w: cw - 0.3, h: imgH, altText: c.alt, objectName: "shot " + c.t });
      } else {
        const ax = x + 0.15, ay = y0 + 0.15, aw = cw - 0.3;
        s.addShape(pres.shapes.RECTANGLE, { x: ax, y: ay, w: aw, h: imgH, fill: { color: "111827" }, line: { color: "111827", width: 0 }, objectName: "ai mock bg" });
        card(s, ax + 1.2, ay + 0.2, aw - 1.35, 0.45, "1E293B", "ai q");
        T(s, "이 종목 투자 매력은?", { x: ax + 1.3, y: ay + 0.2, w: aw - 1.5, h: 0.45, fontSize: 11, color: "E2E8F0", valign: "middle" });
        card(s, ax + 0.15, ay + 0.8, aw - 0.3, 1.65, "1E293B", "ai a");
        T(s, "시야", { x: ax + 0.3, y: ay + 0.88, w: 1, h: 0.25, fontSize: 9, bold: true, color: "60A5FA" });
        const ans = ["강점  업종 평균 ROE −2.3% 속 13.6% 유지", "강점  부채비율 35%대로 재무 안정", "리스크  PER이 업종 평균보다 높음", "종합  우량하나 가격 매력은 보통"];
        ans.forEach((a, j) => T(s, a, { x: ax + 0.3, y: ay + 1.15 + j * 0.31, w: aw - 0.6, h: 0.3, fontSize: 10, color: j === 2 ? "FCA5A5" : "CBD5E1" }));
      }
      await circleIcon(s, x + 0.25, y0 + imgH + 0.35, 0.55, HEX.blue, c.Ic, c.t);
      T(s, c.t, { x: x + 0.95, y: y0 + imgH + 0.38, w: cw - 1.1, h: 0.5, fontSize: 17, bold: true, color: C.text2, valign: "middle" });
      T(s, c.d, { x: x + 0.25, y: y0 + imgH + 1.05, w: cw - 0.5, h: 1.5, fontSize: 12, color: C.text1 });
    }
    T(s, "공시·맞춤 테마는 실제 운영 화면, 시야 AI는 실제 답변(2026-12-14)을 요약해 다시 그린 그림", { x: M, y: 6.62, w: 9, h: 0.25, fontSize: 9, color: C.accent4 });
    s.addNotes("시야 AI 예시는 한솔케미칼(014680) 질문에 대한 실제 답변을 요약한 것.");
  }

  // ================= 6. Data moat =================
  {
    const s = content("제품", "DATA & TECHNOLOGY", "데이터 정확도에 가장 많은 시간을 썼습니다");
    // pipeline row
    const nodes = [
      { t: "데이터 원천", d: "KIS · DART · ECOS\nFinanceDataReader", c: "F3F6FB", tc: C.text2 },
      { t: "자동 수집", d: "매일 장 마감 후\nGitHub Actions", c: "F3F6FB", tc: C.text2 },
      { t: "Supabase DB", d: "PostgreSQL · 서울 리전\n시세 3년 · 재무 · 수급", c: HEX.navy, tc: C.background1 },
      { t: "서비스", d: "웹 · 모바일 PWA\n데스크톱(Tauri)", c: "F3F6FB", tc: C.text2 },
    ];
    const nw = 2.7, ng = 0.42, ny = 1.65;
    nodes.forEach((n, i) => {
      const x = M + i * (nw + ng);
      card(s, x, ny, nw, 1.45, n.c, "node " + n.t);
      T(s, n.t, { x: x + 0.25, y: ny + 0.2, w: nw - 0.5, h: 0.4, fontSize: 16, bold: true, color: n.tc });
      T(s, n.d, { x: x + 0.25, y: ny + 0.65, w: nw - 0.5, h: 0.7, fontSize: 12, color: n.c === HEX.navy ? C.accent5 : C.text1 });
      if (i < 3) s.addShape(pres.shapes.LINE, { x: x + nw + 0.06, y: ny + 0.72, w: ng - 0.12, h: 0, line: { color: "94A3B8", width: 1.5, endArrowType: "triangle" }, objectName: "flow " + i });
    });
    const stats = [
      ["2,450", "종목", "최근 4분기(TTM) 기준 PER 산출"],
      ["14,152", "행", "2023~2024 분기 재무 백필, 채움률 94.5%"],
      ["99.7%", "", "영업현금흐름(CFO) 커버리지"],
      ["13", "개", "실제 장애를 겪으며 만든 데이터 운영 규칙"],
    ];
    const sw = (W - 2 * M - 3 * 0.3) / 4;
    stats.forEach((st, i) => {
      const x = M + i * (sw + 0.3);
      card(s, x, 3.45, sw, 1.75, "F3F6FB", "stat " + i);
      s.addText([{ text: st[0], options: { fontSize: 34, bold: true, color: C.accent1 } }, { text: st[1] ? " " + st[1] : "", options: { fontSize: 16, color: C.accent1 } }], { isTextBox: true, x: x + 0.25, y: 3.6, w: sw - 0.5, h: 0.7, margin: 0, valign: "top" });
      T(s, st[2], { x: x + 0.25, y: 4.35, w: sw - 0.5, h: 0.7, fontSize: 13, color: C.text1 });
    });
    const pts = [
      "EPS·BPS·ROE는 지배주주 기준으로 계산하고, 0과 빈 값을 구분해 잘못된 숫자가 점수에 섞이지 않게 했습니다",
      "분기 보고서가 나오면 최근 4분기 실적으로 PER을 다시 계산합니다",
      "수집 누락이나 지연이 생기면 원인을 찾아 고치고, 재발 방지 규칙으로 남깁니다",
    ];
    s.addText(pts.map((p, i) => ({ text: p, options: { bullet: true, breakLine: i < pts.length - 1, paraSpaceAfter: 6 } })),
      { isTextBox: true, x: M, y: 5.45, w: W - 2 * M, h: 1.4, fontSize: 14, color: C.text1, margin: 0, valign: "top" });
  }

  // ================= 7. Product: Trader =================
  {
    const s = content("제품", "PRODUCT 2 · 시야트레이더", "시야트레이더는 논문에서 효과가 확인된 기준으로만 종목을 고릅니다");
    // funnel-like selection logic left
    const rows = [
      { t: "품질 게이트", d: "Piotroski F-score 6점 이상", c: HEX.navy, w: 6.2 },
      { t: "가치", d: "EV/EBIT 낮은 순", c: HEX.blue, w: 5.6 },
      { t: "수익성", d: "총이익/자산 높은 순 (Novy-Marx)", c: HEX.blue, w: 5.0 },
      { t: "결합", d: "두 순위의 합 상위 20종목 · 동일가중", c: HEX.green, w: 4.4 },
    ];
    rows.forEach((r, i) => {
      const y = 1.65 + i * 0.95, x = M + (6.2 - r.w) / 2;
      card(s, x, y, r.w, 0.8, r.c, "rule " + r.t);
      T(s, r.t, { x: x + 0.25, y, w: 1.5, h: 0.8, fontSize: 15, bold: true, color: C.background1, valign: "middle" });
      T(s, r.d, { x: x + 1.7, y, w: r.w - 1.9, h: 0.8, fontSize: 13, color: C.background1, valign: "middle" });
    });
    T(s, "배제: 금융·지주·우선주·스팩·리츠·영업적자·관리종목·거래정지", { x: M, y: 5.5, w: 6.2, h: 0.4, fontSize: 12, color: C.accent4, align: "center" });
    // right: risk rules
    const rx = M + 6.7, rw = W - M - rx;
    card(s, rx, 1.65, rw, 4.9, "F3F6FB", "risk panel");
    T(s, "손실을 막는 장치", { x: rx + 0.35, y: 1.85, w: rw - 0.7, h: 0.45, fontSize: 18, bold: true, color: C.text2 });
    const rules = [
      ["편입", "연 1회(4월 1일), 분기마다 보유 종목 안전점검"],
      ["손절", "매수가 −30% · 종목당 포트폴리오 약 −1.5%"],
      ["서킷브레이커", "전고점 −20%에서 신규 매매 중단"],
      ["전략 고정", "진입 시 손절선·보유기간 확정, 도중 전환 금지"],
      ["AI 역할", "보조 필터로만 쓰고 매매 결정은 맡기지 않음"],
    ];
    rules.forEach((r, i) => {
      const y = 2.45 + i * 0.8;
      T(s, r[0], { x: rx + 0.35, y, w: 1.55, h: 0.7, fontSize: 14, bold: true, color: C.accent3 });
      T(s, r[1], { x: rx + 1.95, y, w: rw - 2.3, h: 0.7, fontSize: 13, color: C.text1 });
    });
  }

  // ================= 7b. Research journey =================
  {
    const s = content("제품", "RESEARCH · 시야트레이더 검증 과정", "백테스트와 논문 검토를 거쳐 선정 기준을 정했습니다");
    const ms = [
      { d: "7월 초", t: "검증 원칙 확정", x: "개별 지표는 논문으로, 시야가 정한 가중치는 백테스트로 확인하기로 했습니다" },
      { d: "7월", t: "백테스트 엔진 직접 구현", x: "다음 날 시가 체결, 공시 지연, 거래세와 슬리피지까지 넣었습니다. 시세 200만 행에 수급·밸류 3년치를 채웠습니다" },
      { d: "7월", t: "소거법 백테스트 5회", x: "신호를 하나씩 빼 보며 효과를 쟀습니다. 더 돌리면 과최적화가 된다고 보고 멈췄습니다" },
      { d: "8월", t: "학술 문헌 조사", x: "재현성 연구와 한국 시장 논문을 읽고, 경제적 이유와 해외·한국 실증이 다 있는 팩터만 골랐습니다" },
      { d: "8월 말", t: "선정 엔진과 검산", x: "손계산과 별도 구현으로 결과를 맞춰 보다 결함 2건을 찾아 고쳤습니다. 분기 재무 14,152행을 더 채웠습니다" },
      { d: "8월 27일~", t: "과거 재현과 페이퍼 시작", x: "과거 6개 시점을 다시 돌려 보니 종목 교체가 너무 잦았습니다. 연 1회 편입으로 바꾸고 페이퍼 트레이딩을 시작했습니다" },
    ];
    const cw = (W - 2 * M - 5 * 0.15) / 6, y = 1.75;
    s.addShape(pres.shapes.LINE, { x: M + 0.2, y: y + 0.18, w: W - 2 * M - 0.4, h: 0, line: { color: "CBD5E1", width: 2 }, objectName: "journey line" });
    ms.forEach((m, i) => {
      const x = M + i * (cw + 0.15), last = i === ms.length - 1;
      s.addShape(pres.shapes.OVAL, { x: x + 0.05, y: y, w: 0.36, h: 0.36, fill: { color: last ? HEX.green : HEX.blue }, line: { color: "FFFFFF", width: 2 }, objectName: "ms dot " + i });
      T(s, String(i + 1), { x: x + 0.05, y: y, w: 0.36, h: 0.36, fontSize: 11, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
      card(s, x, y + 0.55, cw, 2.75, last ? HEX.navy : "F3F6FB", "ms " + i);
      T(s, m.t, { x: x + 0.18, y: y + 0.75, w: cw - 0.3, h: 0.65, fontSize: 14, bold: true, color: last ? C.background1 : C.text2 });
      T(s, m.x, { x: x + 0.18, y: y + 1.45, w: cw - 0.3, h: 1.7, fontSize: 11, color: last ? "E2E8F0" : HEX.ink });
    });
    const st = [["5회", "소거법 백테스트. 그 뒤로는 일부러 더 돌리지 않았습니다"], ["452개", "이상현상을 다시 검증한 Hou·Xue·Zhang 연구를 기준으로 삼았습니다"], ["6,406개", "기술적 매매 규칙을 66년치로 검증한 연구를 참고해, 매매 시점 판단에만 씁니다"], ["0.0000%", "330종목의 최근 4분기 이익을 두 방식으로 계산해 비교한 차이"]];
    const sw = (W - 2 * M - 3 * 0.3) / 4;
    st.forEach((v, i) => {
      const x = M + i * (sw + 0.3);
      T(s, v[0], { x, y: 5.3, w: sw, h: 0.65, fontSize: 28, bold: true, color: C.accent1 });
      T(s, v[1], { x, y: 5.95, w: sw, h: 0.6, fontSize: 11, color: C.text1 });
    });
    s.addNotes("출처: siya-trader CLAUDE.md §11~20, docs/팩터_문헌_정리.md, docs/기술지표_타이밍_정리. 문헌: Hou·Xue·Zhang(2020), Harvey·Liu·Zhu, Jensen·Kelly·Pedersen(2023), Park·Irwin 리뷰, 한국시장 팩터 논문 5편.");
  }

  // ================= 7c. Ablation lesson =================
  {
    const s = content("제품", "RESEARCH · 백테스트에서 배운 것", "백테스트 결과가 나빴던 부분도 그대로 설계에 반영했습니다");
    const rows = [
      ["시야 신호 5종 결합", -6.1], ["품질 신호 제외", -4.92], ["개선 신호 제외", -5.17], ["수급 신호 제외", -5.21],
      ["타이밍 신호 제외", -9.16], ["밸류 신호 제외", -10.74], ["성장 신호 추가", -11.23], ["성장 단독", 3.08], ["수급 단독(조건 완화)", 5.12],
    ];
    const cols = rows.map((r) => (r[1] >= 0 ? HEX.green : r[0].startsWith("시야 신호") ? HEX.red : "94A3B8"));
    s.addChart(pres.charts.BAR, [{ name: "연환산 수익률", labels: rows.map((r) => r[0]), values: rows.map((r) => r[1]) }], {
      x: M, y: 1.5, w: 6.9, h: 4.8, barDir: "bar", chartColors: cols, varyColors: true,
      showTitle: true, title: "소거법 시나리오별 연환산 수익률 (%)", titleFontSize: 14, titleColor: HEX.ink, titleFontFace: "+mn-lt",
      showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 11, dataLabelColor: HEX.ink, dataLabelFontFace: "+mn-lt", dataLabelFormatCode: "0.0",
      catAxisLabelColor: HEX.ink, catAxisLabelFontSize: 11, catAxisLabelFontFace: "+mn-lt", catAxisOrientation: "maxMin", catAxisLabelPos: "low",
      valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 45,
      objectName: "ablation chart",
    });
    T(s, "기간 2024년 4월~2025년 12월 유효 진입, 기준 시나리오 534건 매매. 상장폐지 종목이 빠져 있어 절대 수익률은 낙관적 상한", { x: M, y: 6.35, w: 6.9, h: 0.5, fontSize: 10, color: C.accent4 });
    const rx = M + 7.3, rw = W - M - rx;
    const ls = [
      { t: "섞을수록 나빠졌습니다", d: "신호를 더할수록 성과가 떨어져 규칙 수를 줄였습니다", c: HEX.red },
      { t: "품질 점수는 걸림돌", d: "다섯 번 모두 빼는 편이 나아서 진입 조건에서 뺐습니다", c: HEX.amber },
      { t: "수급 효과는 사실 유동성이었습니다", d: "거래가 적은 종목을 걸러내자 수급 효과도 사라졌습니다", c: HEX.slate },
      { t: "그래서 방향을 바꿨습니다", d: "종목 선정 기준은 논문에서 가져오고, 백테스트는 비용과 오류 점검에만 씁니다", c: HEX.green },
    ];
    ls.forEach((l, i) => {
      const y = 1.55 + i * 1.22;
      card(s, rx, y, rw, 1.08, i === 3 ? HEX.navy : "F3F6FB", "lesson " + i);
      s.addShape(pres.shapes.OVAL, { x: rx + 0.22, y: y + 0.18, w: 0.22, h: 0.22, fill: { color: l.c }, line: { color: l.c, width: 0 }, objectName: "lesson dot " + i });
      T(s, l.t, { x: rx + 0.6, y: y + 0.1, w: rw - 0.8, h: 0.4, fontSize: 15, bold: true, color: i === 3 ? C.accent2 : C.text2 });
      T(s, l.d, { x: rx + 0.6, y: y + 0.5, w: rw - 0.8, h: 0.5, fontSize: 12, color: i === 3 ? "FFFFFF" : HEX.ink });
    });
    s.addNotes("출처: siya-trader backtest/ablation_result.csv, CLAUDE.md §16. 결과를 보고 규칙을 고치면 데이터 스누핑이 되므로, 이 결과는 '유해 신호 배제'에만 사용했다.");
  }

  // ================= 8. Trader validation (chart) =================
  {
    const s = content("제품", "VALIDATION", "선정 종목은 시장 평균보다 2.5배 싸고 수익성은 2.4배 높습니다");
    const chartOpt = (title, color) => ({
      x: 0, y: 0, w: 0, h: 0, barDir: "col", chartColors: [color, "CBD5E1"],
      showTitle: true, title, titleFontSize: 14, titleColor: HEX.ink, titleFontFace: "+mn-lt",
      showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 14, dataLabelFormatCode: "0.0", dataLabelColor: HEX.ink, dataLabelFontFace: "+mn-lt",
      catAxisLabelColor: HEX.slate, catAxisLabelFontSize: 12, catAxisLabelFontFace: "+mn-lt",
      valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 60,
    });
    s.addChart(pres.charts.BAR, [{ name: "EV/EBIT", labels: ["선정 20종목", "유니버스"], values: [7.23, 18.68] }],
      Object.assign(chartOpt("EV/EBIT 중앙값 (배)", HEX.blue), { x: M, y: 1.5, w: 4.0, h: 3.5, varyColors: true, objectName: "chart evebit" }));
    s.addChart(pres.charts.BAR, [{ name: "GP/A", labels: ["선정 20종목", "유니버스"], values: [42.8, 18.1] }],
      Object.assign(chartOpt("총이익/자산 중앙값 (%)", HEX.green), { x: M + 4.3, y: 1.5, w: 4.0, h: 3.5, varyColors: true, objectName: "chart gpa" }));
    T(s, "낮을수록 저평가", { x: M, y: 5.05, w: 4.0, h: 0.3, fontSize: 11, color: C.accent4, align: "center" });
    T(s, "높을수록 우량", { x: M + 4.3, y: 5.05, w: 4.0, h: 0.3, fontSize: 11, color: C.accent4, align: "center" });
    const rx = M + 8.75, rw = W - M - rx;
    card(s, rx, 1.6, rw, 3.6, HEX.navy, "status panel");
    T(s, "검증 단계", { x: rx + 0.3, y: 1.8, w: rw - 0.6, h: 0.4, fontSize: 16, bold: true, color: C.accent2 });
    const st = [["완료", "문헌 기반 팩터 정의 · 검산 3종"], ["완료", "과거 6개 시점 재현 · 팩터 안정성 확인"], ["진행", "페이퍼 트레이딩 (2026.8.26~, 1억 원)"], ["예정", "모의투자, 이어서 소액 실계좌"]];
    st.forEach((r, i) => {
      const y = 2.35 + i * 0.68;
      const col = r[0] === "완료" ? HEX.green : r[0] === "진행" ? HEX.amber : "94A3B8";
      card(s, rx + 0.3, y + 0.03, 0.72, 0.36, col, "badge " + i);
      T(s, r[0], { x: rx + 0.3, y: y + 0.03, w: 0.72, h: 0.36, fontSize: 11, bold: true, color: C.text2, align: "center", valign: "middle" });
      T(s, r[1], { x: rx + 1.15, y, w: rw - 1.4, h: 0.6, fontSize: 12, color: C.background1 });
    });
    const notes = [
      "과거 6개 분기 시점에서 다시 뽑아도 EV/EBIT 7.0~8.4배, 총이익/자산 33~42%로 비슷하게 나왔습니다",
      "회전율 분석으로 리밸런싱을 연 1회로 바꿔 연간 거래비용을 1.37%에서 약 0.55%로 낮췄습니다",
      "페이퍼 수익률은 아직 성과로 내세우지 않습니다. 결과를 보고 규칙을 고치면 과최적화가 되기 때문입니다",
    ];
    s.addText(notes.map((p, i) => ({ text: p, options: { bullet: true, breakLine: i < notes.length - 1, paraSpaceAfter: 6 } })),
      { isTextBox: true, x: M, y: 5.45, w: W - 2 * M, h: 1.4, fontSize: 14, color: C.text1, margin: 0, valign: "top" });
    s.addNotes("2026-08-27 선정 기준. 유니버스 = 배제 게이트 통과 전체 종목.");
  }

  // ================= 9. Siya Live =================
  {
    const s = content("제품", "PRODUCT 3 · 시야 LIVE", "장중 지표와 주요 종목을 한 화면에 모아 보여줍니다");
    // dashboard mock
    const mx = M, my = 1.6, mw = 6.6, mh = 4.95;
    card(s, mx, my, mw, mh, "0F172A", "live frame");
    const tiles = [["코스피", "+2.15%", "34D399"], ["코스닥", "+3.69%", "34D399"], ["외국인", "−1,716억", "60A5FA"], ["기관", "+2,162억", "F87171"], ["원/달러", "1,320.6", "E2E8F0"], ["나스닥 선물", "+0.29%", "34D399"]];
    tiles.forEach((t, i) => {
      const x = mx + 0.2 + (i % 3) * 2.08, y = my + 0.2 + Math.floor(i / 3) * 1.05;
      s.addShape(pres.shapes.RECTANGLE, { x, y, w: 1.96, h: 0.92, fill: { color: "1E293B" }, line: { color: "1E293B", width: 0 }, objectName: "tile " + i });
      T(s, t[0], { x: x + 0.12, y: y + 0.08, w: 1.7, h: 0.3, fontSize: 10, color: "94A3B8" });
      T(s, t[1], { x: x + 0.12, y: y + 0.38, w: 1.75, h: 0.45, fontSize: 18, bold: true, color: t[2] });
    });
    s.addShape(pres.shapes.RECTANGLE, { x: mx + 0.2, y: my + 2.35, w: 3.1, h: 2.4, fill: { color: "1E293B" }, line: { color: "1E293B", width: 0 }, objectName: "strong" });
    T(s, "강한 테마", { x: mx + 0.32, y: my + 2.45, w: 2.8, h: 0.3, fontSize: 11, bold: true, color: "F87171" });
    ["게임/엔터  +4.10%", "화장품/K뷰티  +3.75%", "바이오/제약  +3.62%"].forEach((t, i) => T(s, t, { x: mx + 0.32, y: my + 2.85 + i * 0.5, w: 2.9, h: 0.4, fontSize: 12, color: "E2E8F0" }));
    s.addShape(pres.shapes.RECTANGLE, { x: mx + 3.4, y: my + 2.35, w: 3.0, h: 2.4, fill: { color: "1E293B" }, line: { color: "1E293B", width: 0 }, objectName: "weak" });
    T(s, "약한 테마", { x: mx + 3.52, y: my + 2.45, w: 2.8, h: 0.3, fontSize: 11, bold: true, color: "60A5FA" });
    ["정유/에너지  −1.98%", "보험  −1.23%", "금융/은행  +0.18%"].forEach((t, i) => T(s, t, { x: mx + 3.52, y: my + 2.85 + i * 0.5, w: 2.8, h: 0.4, fontSize: 12, color: "E2E8F0" }));
    T(s, "화면 예시 (수치는 설명용)", { x: mx, y: my + mh + 0.05, w: mw, h: 0.3, fontSize: 10, color: C.accent4 });
    // right: stages
    const rx = M + 7.0, rw = W - M - rx;
    const stages = [
      { t: "1단계 · 시야 대시보드", d: "필수 지표 10개와 주요 종목 30개를 시야 화면에 실시간 표시. 내부 이용, 월 약 2만 원부터", c: HEX.blue, Ic: lu.LuMonitor },
      { t: "2단계 · 유튜브 송출", d: "시세 재배포 라이선스 확보 후 공개 송출. 광고·후원 수익과 시야 유입 채널", c: HEX.amber, Ic: lu.LuYoutube },
    ];
    for (let i = 0; i < 2; i++) {
      const y = 1.6 + i * 2.15;
      card(s, rx, y, rw, 1.95, "F3F6FB", "stage " + i);
      await circleIcon(s, rx + 0.3, y + 0.3, 0.7, stages[i].c, stages[i].Ic, stages[i].t);
      T(s, stages[i].t, { x: rx + 1.2, y: y + 0.3, w: rw - 1.45, h: 0.45, fontSize: 17, bold: true, color: C.text2 });
      T(s, stages[i].d, { x: rx + 1.2, y: y + 0.8, w: rw - 1.45, h: 1.05, fontSize: 13, color: C.text1 });
    }
    T(s, "강세·약세를 업종 대신 시야 31개 테마로 계산하는 점이 다릅니다", { x: rx, y: 5.95, w: rw, h: 0.6, fontSize: 13, bold: true, color: C.accent1 });
  }

  // ================= 10. Market =================
  pres.addSection({ title: "시장" });
  {
    const s = content("시장", "MARKET", "로보어드바이저에만 1조 원 넘게 들어와 있습니다");
    const big = [
      ["1,456만 명", "국내 상장주식 소유자", "2025년 말 · 전년 대비 +33만 명"],
      ["37.5만 명", "로보어드바이저 계약자", "2025년 말 · 1년 새 +4.9만 명"],
      ["1조 1,742억 원", "로보어드바이저 가입 금액", "2025년 말 · 1년 새 약 +2,500억 원"],
    ];
    big.forEach((b, i) => {
      const x = M + i * 4.13;
      card(s, x, 1.6, 3.85, 2.35, i === 0 ? HEX.navy : "F3F6FB", "market " + i);
      T(s, b[0], { x: x + 0.3, y: 1.85, w: 3.3, h: 0.8, fontSize: 30, bold: true, color: i === 0 ? C.accent2 : C.accent1 });
      T(s, b[1], { x: x + 0.3, y: 2.7, w: 3.3, h: 0.4, fontSize: 15, bold: true, color: i === 0 ? C.background1 : C.text2 });
      T(s, b[2], { x: x + 0.3, y: 3.15, w: 3.3, h: 0.5, fontSize: 12, color: i === 0 ? C.accent5 : C.accent4 });
    });
    T(s, "개인이 이미 돈을 내고 쓰는 투자정보 서비스 가격대", { x: M, y: 4.25, w: 8, h: 0.4, fontSize: 16, bold: true, color: C.text2 });
    const rows = [
      [{ text: "서비스 유형", options: { bold: true, color: "FFFFFF", fill: { color: HEX.navy } } }, { text: "예시", options: { bold: true, color: "FFFFFF", fill: { color: HEX.navy } } }, { text: "공개 요금", options: { bold: true, color: "FFFFFF", fill: { color: HEX.navy } } }],
      ["테마·시황 정보 구독", "인포스탁", "월 38,500원 · 연 369,600원"],
      ["재무·지표 스크리너", "더 스크리너", "월 4만 원대"],
      ["퀀트 백테스트·자동매매", "퀀터스", "연 118,000원부터"],
      ["일반 투자 앱 유료 기능", "다수", "월 5,000~20,000원 수준"],
    ];
    s.addTable(rows, { x: M, y: 4.7, w: W - 2 * M, colW: [3.6, 3.4, W - 2 * M - 7.0], fontSize: 13, color: HEX.ink, border: { type: "solid", color: HEX.grid, pt: 0.75 }, rowH: 0.38, valign: "middle", margin: [0, 0.12, 0, 0.12], objectName: "price table" });
    s.addNotes("출처: 한국예탁결제원(2026-03-18 보도), 헤럴드경제 2026-01-26(코스콤 RA 테스트베드 자료), 각 서비스 공개 요금 페이지. 퀀터스 요금은 2025년 블로그 인용.");
  }

  // ================= 11. Competition =================
  {
    const s = content("시장", "COMPETITION", "분석·자동매매·근거 공개를 함께 하는 서비스는 찾기 어렵습니다");
    const H = (t) => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.navy }, align: "center" } });
    const Y = { text: "●", options: { color: HEX.blue, align: "center", fontSize: 16 } };
    const P = { text: "◐", options: { color: HEX.slate, align: "center", fontSize: 16 } };
    const N = { text: "—", options: { color: "CBD5E1", align: "center" } };
    const SY = { text: "●", options: { color: HEX.green, align: "center", fontSize: 16, fill: { color: "E7F8F1" } } };
    const SP = { text: "◐", options: { color: HEX.green, align: "center", fontSize: 16, fill: { color: "E7F8F1" } } };
    const rows = [
      [{ text: "기능", options: { bold: true, color: "FFFFFF", fill: { color: HEX.navy } } }, H("증권사 HTS·MTS"), H("정보 구독형"), H("퀀트 플랫폼"), { text: "시야", options: { bold: true, color: "FFFFFF", fill: { color: HEX.green }, align: "center" } }],
      ["실시간 시세·주문", Y, P, P, SP],
      ["재무·수급·테마 통합 분석", P, Y, P, SY],
      ["팩터 근거와 검증 과정 공개", N, N, P, SY],
      ["규칙 기반 자동매매", P, N, Y, SP],
      ["AI 종목 해설", P, P, N, SY],
      ["장중 테마 강도 대시보드", P, P, N, SP],
    ];
    s.addTable(rows, { x: M, y: 1.6, w: 8.3, colW: [2.9, 1.35, 1.35, 1.35, 1.35], fontSize: 13, color: HEX.ink, border: { type: "solid", color: HEX.grid, pt: 0.75 }, rowH: 0.56, valign: "middle", margin: [0, 0.12, 0, 0.12], objectName: "competition table" });
    T(s, "●  제공   ◐  일부·계획   —  미제공      공개 정보 기준 개략 비교", { x: M, y: 5.65, w: 8.3, h: 0.35, fontSize: 11, color: C.accent4 });
    const rx = M + 8.75, rw = W - M - rx;
    card(s, rx, 1.6, rw, 4.4, HEX.navy, "edge panel");
    T(s, "시야의 위치", { x: rx + 0.3, y: 1.85, w: rw - 0.6, h: 0.4, fontSize: 18, bold: true, color: C.accent2 });
    const e = ["정보 구독 서비스보다 재무 데이터를 깊게 다루고, 검산 과정이 있습니다", "퀀트 플랫폼보다 시작이 쉽습니다. 테마와 AI 해설로 들어올 수 있습니다", "종목을 고르는 규칙과 근거를 모두 보여줍니다"];
    s.addText(e.map((p, i) => ({ text: p, options: { bullet: true, breakLine: i < e.length - 1, paraSpaceAfter: 10 } })),
      { isTextBox: true, x: rx + 0.3, y: 2.4, w: rw - 0.6, h: 3.4, fontSize: 14, color: "FFFFFF", margin: 0, valign: "top" });
  }

  // ================= 12. Roadmap =================
  pres.addSection({ title: "발전 모델" });
  {
    const s = content("발전 모델", "ROADMAP", "앞 단계가 검증돼야 다음 단계로 넘어갑니다");
    const phases = [
      { p: "PHASE 1", t: "검증", now: true, items: ["시야 분석 플랫폼 운영", "시야트레이더 페이퍼 트레이딩", "실시간 대시보드 내부 도입"], c: HEX.blue },
      { p: "PHASE 2", t: "구독화", items: ["시야 Pro 유료 구독", "시야 AI·실시간 화면 고도화", "유사투자자문업 신고 등 규제 정비"], c: HEX.blue },
      { p: "PHASE 3", t: "실행 확장", items: ["자기자본 소액 실계좌 운용", "트랙레코드 축적·공개", "코스콤 RA 테스트베드 참여 검토"], c: HEX.green },
      { p: "PHASE 4", t: "플랫폼화", items: ["시야 Live 유튜브 송출", "증권사·핀테크 대상 시그널·데이터 API", "투자일임 제휴 또는 등록 검토"], c: HEX.amber },
    ];
    const pw = 2.85, pg = 0.2, y = 1.75;
    s.addShape(pres.shapes.LINE, { x: M + 0.2, y: y + 0.32, w: W - 2 * M - 0.4, h: 0, line: { color: "CBD5E1", width: 2 }, objectName: "timeline" });
    for (let i = 0; i < 4; i++) {
      const x = M + i * (pw + pg), ph = phases[i];
      s.addShape(pres.shapes.OVAL, { x: x + 0.1, y: y + 0.12, w: 0.4, h: 0.4, fill: { color: ph.c }, line: { color: "FFFFFF", width: 2 }, objectName: "node " + i });
      if (ph.now) { card(s, x + 0.65, y + 0.12, 0.95, 0.4, HEX.amber, "now badge"); T(s, "현재", { x: x + 0.65, y: y + 0.12, w: 0.95, h: 0.4, fontSize: 11, bold: true, color: C.text2, align: "center", valign: "middle" }); }
      card(s, x, y + 0.8, pw, 3.9, ph.now ? HEX.navy : "F3F6FB", "phase " + i);
      T(s, ph.p, { x: x + 0.3, y: y + 1.05, w: pw - 0.6, h: 0.3, fontSize: 11, bold: true, color: ph.now ? C.accent2 : C.accent4, charSpacing: 2 });
      T(s, ph.t, { x: x + 0.3, y: y + 1.4, w: pw - 0.6, h: 0.55, fontSize: 24, bold: true, color: ph.now ? C.background1 : C.text2 });
      s.addText(ph.items.map((p, j) => ({ text: p, options: { bullet: true, breakLine: j < ph.items.length - 1, paraSpaceAfter: 8 } })),
        { isTextBox: true, x: x + 0.3, y: y + 2.1, w: pw - 0.5, h: 2.45, fontSize: 13, color: ph.now ? "FFFFFF" : HEX.ink, margin: 0, valign: "top" });
    }
    T(s, "단계별 일정은 투자 규모가 정해진 뒤에 잡겠습니다", { x: M, y: 6.55, w: W - 2 * M, h: 0.35, fontSize: 12, color: C.accent4 });
  }

  // ================= 13. Revenue model =================
  {
    const s = content("발전 모델", "BUSINESS MODEL", "첫 매출은 구독에서 내고, 운용·미디어·데이터 판매를 차례로 붙입니다");
    const streams = [
      { t: "B2C 구독", d: "시야 Pro: 테마·스크리너 심화, 시야 AI, 실시간 대시보드", ph: "PHASE 2", Ic: lu.LuUsers, c: HEX.blue },
      { t: "운용 성과", d: "자기자본으로 먼저 운용하고, 검증되면 제휴나 일임을 검토", ph: "PHASE 3", Ic: lu.LuTrendingUp, c: HEX.green },
      { t: "미디어", d: "시야 Live 유튜브 광고·후원, 시야 가입으로 연결", ph: "PHASE 4", Ic: lu.LuRadio, c: HEX.amber },
      { t: "B2B API", d: "다듬은 재무 데이터와 테마 신호를 증권사·핀테크에 판매", ph: "PHASE 4", Ic: lu.LuPlug, c: HEX.slate },
    ];
    for (let i = 0; i < 4; i++) {
      const y = 1.6 + i * 1.22, st = streams[i];
      card(s, M, y, 5.9, 1.05, "F3F6FB", "stream " + st.t);
      await circleIcon(s, M + 0.22, y + 0.18, 0.68, st.c, st.Ic, st.t);
      T(s, st.t, { x: M + 1.1, y: y + 0.12, w: 2.6, h: 0.4, fontSize: 16, bold: true, color: C.text2 });
      T(s, st.ph, { x: M + 4.5, y: y + 0.14, w: 1.2, h: 0.35, fontSize: 10, bold: true, color: C.accent4, align: "right" });
      T(s, st.d, { x: M + 1.1, y: y + 0.52, w: 4.6, h: 0.5, fontSize: 12, color: C.text1 });
    }
    // chart: illustrative revenue vs data cost
    const members = [1000, 5000, 10000];
    const price = 19900;
    const rev = members.map((m) => Math.round((m * price) / 10000)); // 만원
    const cost = members.map((m) => Math.round(227 + (m * 2000) / 10000)); // 만원
    s.addChart(pres.charts.BAR, [
      { name: "월 구독 매출", labels: ["유료 1천 명", "유료 5천 명", "유료 1만 명"], values: rev },
      { name: "국내 시세 라이선스 비용", labels: ["유료 1천 명", "유료 5천 명", "유료 1만 명"], values: cost },
    ], {
      x: M + 6.3, y: 1.6, w: W - M - (M + 6.3), h: 4.3, barDir: "col", barGrouping: "clustered", chartColors: [HEX.blue, "CBD5E1"],
      showTitle: true, title: "구독 매출과 시세 비용 시나리오 (월, 만 원)", titleFontSize: 14, titleColor: HEX.ink, titleFontFace: "+mn-lt",
      showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 11, dataLabelColor: HEX.ink, dataLabelFontFace: "+mn-lt", dataLabelFormatCode: "#,##0",
      catAxisLabelColor: HEX.slate, catAxisLabelFontSize: 12, catAxisLabelFontFace: "+mn-lt", valAxisHidden: true,
      valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: true, legendPos: "b", legendFontSize: 11, legendFontFace: "+mn-lt", legendColor: HEX.slate,
      objectName: "scenario chart",
    });
    T(s, "가정: 월 구독료 19,900원(시장 가격대 중간값), 시세 비용 = 코스콤 기본료 월 약 227만 원 + 회원당 월 2,000원(2014년 공개 요율 기준). 투자 판단용 예시이며 확정 수치가 아님", { x: M + 6.3, y: 6.0, w: W - M - (M + 6.3), h: 0.8, fontSize: 10, color: C.accent4 });
  }

  // ================= 14. Risks =================
  {
    const s = content("발전 모델", "RISKS", "주요 위험과 대응 방안");
    const risks = [
      { t: "규제", r: "유료 종목 정보는 유사투자자문업 신고, 고객 자산 자동매매는 투자일임업 등록 대상", m: "자기자본 운용·도구 제공부터 시작, 단계별 신고·등록과 법률 검토", Ic: lu.LuScale },
      { t: "데이터 라이선스", r: "실시간 시세를 외부에 공개하면 코스콤·CME 재배포 계약 필요", m: "내부 이용으로 시작, 공개·송출은 견적 확보 후 단계적으로 도입", Ic: lu.LuFileKey },
      { t: "전략 성과", r: "논문 속 팩터도 시간이 지나면 약해질 수 있고, 과최적화된 규칙은 실전에서 잘 통하지 않습니다", m: "규칙을 미리 고정하고, 결과를 보고 고치지 않습니다. 페이퍼, 모의투자, 소액 순으로 검증합니다", Ic: lu.LuActivity },
      { t: "운영 안정성", r: "자동 수집이 빠지거나 늦으면 분석과 매매가 같이 틀어집니다", m: "매일 수집 건수를 점검하고 장애는 재발 방지 규칙으로 남깁니다. 긴급 정지 버튼을 둡니다", Ic: lu.LuServerCog },
    ];
    for (let i = 0; i < 4; i++) {
      const col = i % 2, row = Math.floor(i / 2);
      const x = M + col * 6.18, y = 1.6 + row * 2.6, w = 5.88, rk = risks[i];
      card(s, x, y, w, 2.4, "F3F6FB", "risk " + rk.t);
      await circleIcon(s, x + 0.3, y + 0.3, 0.62, HEX.navy, rk.Ic, rk.t);
      T(s, rk.t, { x: x + 1.1, y: y + 0.38, w: w - 1.4, h: 0.45, fontSize: 17, bold: true, color: C.text2 });
      T(s, "위험", { x: x + 0.3, y: y + 1.05, w: 0.65, h: 0.55, fontSize: 12, bold: true, color: C.accent6 });
      T(s, rk.r, { x: x + 1.1, y: y + 1.05, w: w - 1.4, h: 0.6, fontSize: 12, color: C.text1 });
      T(s, "대응", { x: x + 0.3, y: y + 1.68, w: 0.65, h: 0.55, fontSize: 12, bold: true, color: C.accent3 });
      T(s, rk.m, { x: x + 1.1, y: y + 1.68, w: w - 1.4, h: 0.6, fontSize: 12, color: C.text1 });
    }
  }

  // ================= 15. Ask =================
  pres.addSection({ title: "제안" });
  {
    const s = content("제안", "THE ASK", "투자금은 데이터 계약, 규제 대응, 제품, 성장에 쓰겠습니다", "DARK");
    const uses = [
      { t: "데이터·라이선스", d: "코스콤·해외 시세 재배포 계약, 실시간 데이터 인프라", Ic: lu.LuDatabase },
      { t: "규제·법무", d: "유사투자자문업 신고, 투자일임 제휴·등록 검토, 법률 자문", Ic: lu.LuScale },
      { t: "제품·인프라", d: "시야 Pro·시야 Live 개발, 서울 리전 서버, 보안", Ic: lu.LuCpu },
      { t: "성장", d: "콘텐츠·유튜브 채널 운영, 초기 회원 확보 마케팅", Ic: lu.LuRocket },
    ];
    for (let i = 0; i < 4; i++) {
      const x = M + i * 3.08, w = 2.85, u = uses[i];
      card(s, x, 1.7, w, 3.2, "13284A", "use " + u.t);
      await circleIcon(s, x + 0.3, 2.0, 0.7, HEX.blue, u.Ic, u.t);
      T(s, u.t, { x: x + 0.3, y: 2.9, w: w - 0.6, h: 0.45, fontSize: 18, bold: true, color: C.background1 });
      T(s, u.d, { x: x + 0.3, y: 3.4, w: w - 0.6, h: 1.3, fontSize: 13, color: C.accent5 });
    }
    card(s, M, 5.25, W - 2 * M, 1.35, "13284A", "ask box");
    T(s, "이미 만든 것", { x: M + 0.35, y: 5.45, w: 2.0, h: 0.4, fontSize: 14, bold: true, color: C.accent2 });
    T(s, "라이브 분석 플랫폼 · 전 종목 데이터 파이프라인 · 검산된 팩터 선정 엔진 · 가동 중인 페이퍼 트레이딩", { x: M + 2.4, y: 5.45, w: W - 2 * M - 2.75, h: 0.4, fontSize: 14, color: C.background1 });
    T(s, "논의할 것", { x: M + 0.35, y: 5.95, w: 2.0, h: 0.4, fontSize: 14, bold: true, color: C.accent2 });
    T(s, "투자 규모·조건과 단계별 집행 계획은 별도 협의", { x: M + 2.4, y: 5.95, w: W - 2 * M - 2.75, h: 0.4, fontSize: 14, color: C.background1 });
  }

  // ================= 16. Closing =================
  {
    const s = pres.addSlide({ masterName: "COVER", sectionTitle: "제안" });
    s.addText("감사합니다", { placeholder: "title" });
    s.addText("시야와 시야트레이더에 대해 궁금한 점은 편하게 물어봐 주세요", { placeholder: "body" });
    T(s, "SIYA", { x: M, y: 1.3, w: W - 2 * M, h: 0.5, align: "center", fontSize: 16, bold: true, color: C.accent2, charSpacing: 6, objectName: "brand" });
    T(s, "ETS 주식회사  ·  stocksiya.com", { x: M, y: 6.6, w: 8, h: 0.4, fontSize: 14, bold: true, color: C.accent5, objectName: "contact" });
    await coverArt(s);
  }

  await pres.writeFile({ fileName: "Siya_사업개요서.pptx" });
  await applyTheme("Siya_사업개요서.pptx", THEME);
  console.log("done");
})().catch((e) => { console.error(e); process.exit(1); });
