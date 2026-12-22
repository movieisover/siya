// 시야 AI — Supabase Edge Function (Claude API 프록시)
// 웹 검색 도구 포함. 로그인한 회원만 호출할 수 있다 (2026-12-23 — 외부 호출로 크레딧이 새는 것 방지)

import { createClient } from 'jsr:@supabase/supabase-js@2'

const CLAUDE_API_URL = 'https://api.anthropic.com/v1/messages'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 로그인 확인: 공개 키(anon key)는 회원이 아니므로 통과하지 못한다
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!)
    const { data: { user } } = token ? await sb.auth.getUser(token) : { data: { user: null } }
    if (!user) return reply({ error: 'login_required' }, 401)

    const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY')
    if (!ANTHROPIC_API_KEY) return reply({ error: 'ANTHROPIC_API_KEY not configured' }, 500)

    const { system, messages } = await req.json()
    if (!messages || !Array.isArray(messages)) return reply({ error: 'messages is required' }, 400)

    const response = await fetch(CLAUDE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 2048,
        system: system || '',
        messages,
        tools: [{ type: 'web_search_20250305', name: 'web_search' }],
      }),
    })

    if (!response.ok) {
      const errText = await response.text()
      return reply({ error: `Claude API error (${response.status}): ${errText}` }, response.status)
    }
    return reply(await response.json())
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : String(error) }, 500)
  }
})
