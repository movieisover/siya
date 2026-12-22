// 시야 뉴스 — 네이버 뉴스 검색(NAVER API HUB) 중계 (2026-12-23)
//
// 약관(2026-10 확인) 때문에 지키는 것: 결과를 저장·캐시하지 않고 부를 때마다 새로 조회, 순서를 바꾸거나 여러 결과를 합치지 않음,
// AI 입력으로 쓰지 않음, 화면에 네이버 검색 결과임을 표시. 유료 서비스로 바뀌면 공급처를 바꿔야 할 수 있어
// 화면은 { provider, items } 만 알게 했다 → 이 파일만 바꾸면 된다.
// 비밀값: NAVER_CLIENT_ID · NAVER_CLIENT_SECRET (Supabase → Edge Functions → Secrets)
import { createClient } from 'jsr:@supabase/supabase-js@2'

const URL_NEWS = 'https://naverapihub.apigw.ntruss.com/search/v1/news'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    // 로그인한 회원만 (공개 키만으로는 호출 불가 — 하루 25,000회 한도 보호)
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!)
    const { data: { user } } = await sb.auth.getUser(token)
    if (!user) return reply({ error: 'login_required' }, 401)

    const id = Deno.env.get('NAVER_CLIENT_ID')?.trim()
    const secret = Deno.env.get('NAVER_CLIENT_SECRET')?.trim()
    if (!id || !secret) return reply({ error: 'not_configured' }, 503)

    const body = await req.json().catch(() => ({}))
    const query = String(body.query ?? '').trim().slice(0, 60)
    if (!query) return reply({ error: 'query_required' }, 400)
    const int = (v: unknown, d: number, max: number) => Math.min(Math.max(Math.trunc(Number(v)) || d, 1), max)
    const qs = new URLSearchParams({
      query,
      display: String(int(body.display, 20, 50)),
      start: String(int(body.start, 1, 951)),
      sort: body.sort === 'sim' ? 'sim' : 'date',
    })
    const r = await fetch(`${URL_NEWS}?${qs}`, {
      headers: { 'X-NCP-APIGW-API-KEY-ID': id, 'X-NCP-APIGW-API-KEY': secret },
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) {
      console.error('naver', r.status, (await r.text()).slice(0, 300))
      return reply({ error: r.status === 429 ? 'limit' : 'upstream', status: r.status }, 502)
    }
    const d = await r.json()
    const items = (d.items ?? []).map((it: Record<string, string>) => ({
      title: it.title ?? '', link: it.link || it.originallink || '', original: it.originallink || it.link || '', published: it.pubDate ?? '',
    }))
    return reply({ provider: 'naver', total: d.total ?? items.length, items })
  } catch (e) {
    console.error('news', e instanceof Error ? e.message : e)
    return reply({ error: 'upstream' }, 502)
  }
})
