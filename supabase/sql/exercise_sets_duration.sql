-- 17일차: 세트에 "시간(초)"과 "워밍업 표시" 칸 추가
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- duration_sec: 시간으로 하는 운동(플랭크 등)의 세트 시간(초). 횟수 운동은 비워 둔다(null).
-- is_warmup   : 워밍업 세트 표시 (기본 false). 워밍업 세트는 앱에서 본 세트 수·볼륨 계산에서 뺀다.
-- 기존 세트 줄은 duration_sec 비움, is_warmup false 로 채워진다.

alter table public.exercise_sets add column if not exists duration_sec integer;
alter table public.exercise_sets add column if not exists is_warmup boolean not null default false;

-- 시간은 0초 이상, 하루(86400초) 이하만
alter table public.exercise_sets drop constraint if exists exercise_sets_duration_sec_check;
alter table public.exercise_sets
  add constraint exercise_sets_duration_sec_check check (duration_sec is null or (duration_sec >= 0 and duration_sec <= 86400));

-- 확인용: 실행 후 결과 창에 세트 수가 나온다 (워밍업 / 시간 기록 세트 수)
select
  count(*) as 전체_세트,
  count(*) filter (where is_warmup) as 워밍업_세트,
  count(duration_sec) as 시간_기록_세트
from public.exercise_sets;
