-- 21일차: 프로필에 "주사 주기" 칸 추가 (GLP-1 모드의 주사 예정일 알림에 사용)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- injection_base_date    : 마지막으로 주사를 맞은 날 (비어 있어도 됨)
-- injection_interval_days: 주기(일). 기본 7. 의료진과 정한 주기를 사용자가 직접 입력한다.
-- 예정일 = 마지막 맞은 날 + 주기 × 1, 2, 3, … (앱에서 계산. 예정일을 기록으로 저장하지 않는다)
-- 예전 daily_logs.injection_day 기록은 건드리지 않는다.

alter table public.profiles
  add column if not exists injection_base_date date;

alter table public.profiles
  add column if not exists injection_interval_days integer not null default 7;

-- 혹시 비어 있거나 범위를 벗어난 값이 있으면 7로
update public.profiles
  set injection_interval_days = 7
  where injection_interval_days is null or injection_interval_days not between 1 and 90;

-- 주기는 1~90일만 저장되게
alter table public.profiles
  drop constraint if exists profiles_injection_interval_days_check;
alter table public.profiles
  add constraint profiles_injection_interval_days_check check (injection_interval_days between 1 and 90);

-- 확인용: 실행 후 결과 창에 주기별 사용자 수가 나온다
select injection_interval_days, count(*) from public.profiles group by injection_interval_days;
