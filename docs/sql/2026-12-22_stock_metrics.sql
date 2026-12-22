-- 종합점수 원자료 (2026-12-22) — 모든 화면이 같은 값을 쓰게 한 곳에서 모은다. 점수 자체는 저장하지 않는다(핵심규칙 12).
--  · 품질·개선 = 최근 4분기(TTM). 불가 종목은 연간. 전년 비교는 1년 전 TTM(연간 종목은 전년 FY)
--  · 1년 전 PBR = 1년 전 주가(분할·병합 보정) × 현재 주식수 ÷ 그때 적용되던 자기자본(직전 FY) → 지금과 같은 식
--    (과거 valuation.pbr 은 2026-06 이전 산식이 달라 그대로 비교할 수 없음)
--  · 업종 평균 PER = 같은 stocks.sector 의 0 < PER ≤ 100 평균
create materialized view public.stock_metrics_mv as
with act as (
  select stock_code, stock_name, market, sector from stocks where is_active
), val as (
  select a.stock_code, v.trade_date val_date, v.per, v.pbr, v.bps, v.div_yield, v.dps, v.eps_basis
  from act a cross join lateral (
    select * from valuation x where x.stock_code = a.stock_code order by x.trade_date desc limit 1) v
), px as (
  select stock_code, trade_date, close, change_pct,
         lag(close) over w pc, row_number() over (partition by stock_code order by trade_date desc) rn
  from price_daily where trade_date >= (current_date - interval '1 year 25 days')::date
  window w as (partition by stock_code order by trade_date)
), last as (
  select stock_code, trade_date, close, change_pct from px where rn = 1
), base as (      -- 1년 전 종가: 최신일 1년 전 이하 중 가장 최근
  select distinct on (p.stock_code) p.stock_code, p.trade_date base_date, p.close base_close
  from px p join last l using (stock_code)
  where p.trade_date <= (l.trade_date - interval '1 year')::date and p.close > 0
  order by p.stock_code, p.trade_date desc
), adj as (       -- 등락률과 실제 가격 변화가 8%p 넘게 어긋난 날 = 분할·병합·권리락 → 그 비율만큼 옛 주가 보정
  select p.stock_code, exp(sum(ln((p.close::numeric / p.pc) / (1 + p.change_pct::numeric / 100)))) factor
  from px p join base b using (stock_code)
  where p.trade_date > b.base_date and p.pc > 0 and p.close > 0 and p.change_pct > -90
    and abs((p.close::numeric / p.pc - 1) * 100 - p.change_pct) > 8
  group by 1
), fin as (
  select stock_code, fiscal_year y, fiscal_quarter q,
         revenue::numeric rev, operating_income::numeric oi, net_income::numeric ni,
         coalesce(net_income_owners, net_income)::numeric nio,
         coalesce(equity_owners, total_equity)::numeric eq, total_assets::numeric ta,
         roe::numeric roe, roa::numeric roa, operating_margin::numeric om, debt_ratio::numeric dr
  from financials
), fy as (
  select *, row_number() over (partition by stock_code order by y desc) rn from fin where q = 'FY'
), t as (         -- TTM 게이트를 통과했고, 그 해 사업보고서(FY)가 아직 안 나온 종목만 TTM
  select e.stock_code, left(e.as_of, 4)::int y, right(e.as_of, 2) q
  from ttm_earnings e
  where e.basis = 'ttm' and e.as_of ~ '^\d{4}Q[123]$'
    and not exists (select 1 from fy where fy.stock_code = e.stock_code and fy.rn = 1 and fy.y >= left(e.as_of, 4)::int)
), ttm as (
  select t.stock_code, k.back,
         f.rev + c.rev - p.rev rev, f.oi + c.oi - p.oi oi, f.ni + c.ni - p.ni ni, f.nio + c.nio - p.nio nio, c.eq, c.ta
  from t cross join (values (0), (1)) k(back)
  join fin f on f.stock_code = t.stock_code and f.y = t.y - 1 - k.back and f.q = 'FY'
  join fin c on c.stock_code = t.stock_code and c.y = t.y - k.back     and c.q = t.q
  join fin p on p.stock_code = t.stock_code and p.y = t.y - 1 - k.back and p.q = t.q
), r as (
  select stock_code, back,
         case when eq > 0 then round(nio / eq * 100, 2) end roe,
         case when ta > 0 then round(ni / ta * 100, 2) end roa,
         case when rev > 0 then round(oi / rev * 100, 2) end om
  from ttm
), sec as (
  select a.sector, round(avg(v.per), 1) per from act a join val v using (stock_code)
  where a.sector is not null and v.per > 0 and v.per <= 100 group by 1
)
select a.stock_code, a.stock_name, a.market, a.sector,
       l.trade_date, l.close, l.change_pct,
       v.per, v.pbr, v.div_yield, v.dps, v.eps_basis, s.per sector_per,
       case when r0.stock_code is not null then 'ttm' when f0.stock_code is not null then 'annual' end fin_basis,
       case when r0.stock_code is not null then r0.roe when f0.eq > 0 then f0.roe end roe,
       case when r0.stock_code is not null then r0.roa else f0.roa end roa,
       case when r0.stock_code is not null then r0.om  else f0.om  end operating_margin,
       f0.dr debt_ratio,
       case when r0.stock_code is not null then r1.roe when f1.eq > 0 then f1.roe end prev_roe,
       case when r0.stock_code is not null then r1.om  else f1.om  end prev_operating_margin,
       case when v.pbr > 0 and v.bps > 0 and f0.eq > 0 and f1.eq > 0 and b.base_close > 0
            then round(b.base_close * coalesce(j.factor, 1) * (f0.eq / v.bps) / f1.eq, 2) end prev_pbr,
       now() refreshed_at
from act a
left join last l using (stock_code)
left join val v using (stock_code)
left join sec s on s.sector = a.sector
left join base b on b.stock_code = a.stock_code
left join adj j on j.stock_code = a.stock_code
-- 우선주 2종목(삼성전자우·현대차2우B)은 분기 재무가 없어 보통주 실적을 쓴다 (daily_update.PREFERRED_TO_COMMON 과 동일)
left join r r0 on r0.stock_code = (case a.stock_code when '005935' then '005930' when '005387' then '005380' else a.stock_code end) and r0.back = 0
left join r r1 on r1.stock_code = (case a.stock_code when '005935' then '005930' when '005387' then '005380' else a.stock_code end) and r1.back = 1
left join fy f0 on f0.stock_code = a.stock_code and f0.rn = 1
left join fy f1 on f1.stock_code = a.stock_code and f1.rn = 2 and f1.y = f0.y - 1;

create unique index stock_metrics_mv_pk on public.stock_metrics_mv (stock_code);
revoke all on public.stock_metrics_mv from anon, authenticated;

-- 화면용: 코드 목록(또는 전체)의 원자료를 JSON 배열 하나로 (1,000행 제한 회피)
create or replace function public.get_stock_metrics(p_codes text[] default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(m) - 'refreshed_at'), '[]'::jsonb)
  from stock_metrics_mv m where p_codes is null or m.stock_code = any (p_codes)
$$;
revoke all on function public.get_stock_metrics(text[]) from public, anon;
grant execute on function public.get_stock_metrics(text[]) to authenticated, service_role;

-- 수집기용: 일일 수집이 끝나면 갱신
create or replace function public.refresh_stock_metrics()
returns timestamptz language plpgsql security definer set search_path = public set statement_timeout = '180s' as $$
begin
  refresh materialized view concurrently stock_metrics_mv;
  return now();
end $$;
revoke all on function public.refresh_stock_metrics() from public, anon, authenticated;
grant execute on function public.refresh_stock_metrics() to service_role;
