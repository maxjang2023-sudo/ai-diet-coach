-- 22일차: 프로필에 "지난 주사 주기" 칸 추가 (마지막 맞은 날을 바꿔도 지난 💉 날짜가 리포트에 남게)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
-- (먼저 profiles_injection.sql 을 실행해 둔 상태여야 한다)
--
-- injection_periods: 지난 주기 목록. 주기마다 시작일과 주기(일)
--   예: [{"start": "2026-12-07", "interval_days": 7}]
-- 지금 주기는 지금처럼 injection_base_date · injection_interval_days 에 있다.
-- 예전 기록(injection_base_date · injection_interval_days · daily_logs.injection_day)은 건드리지 않는다.

alter table public.profiles
  add column if not exists injection_periods jsonb not null default '[]'::jsonb;

-- 혹시 비어 있거나 목록이 아닌 값이 있으면 빈 목록으로
update public.profiles
  set injection_periods = '[]'::jsonb
  where injection_periods is null or jsonb_typeof(injection_periods) <> 'array';

-- 목록 모양만 저장되게
alter table public.profiles
  drop constraint if exists profiles_injection_periods_check;
alter table public.profiles
  add constraint profiles_injection_periods_check check (jsonb_typeof(injection_periods) = 'array');

-- 확인용: 실행 후 결과 창에 지난 주기 개수별 사용자 수가 나온다
select jsonb_array_length(injection_periods) as periods, count(*) from public.profiles group by 1 order by 1;
