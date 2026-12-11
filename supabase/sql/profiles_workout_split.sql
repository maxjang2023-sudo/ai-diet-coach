-- 33일차: 분할 · 나만의 분할 · 하루 운동 시간
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다 (예전 버전을 이미 실행했어도 다시 실행).
-- 이 SQL 을 실행하기 전에도 앱은 멈추지 않는다 (칸이 없으면 기본값으로 보고, 저장할 때 그 칸만 빼고 저장).
--
-- workout_split:        null(자동: 주 운동 횟수에 맞춰 추천) | '무분할' | '2분할' | '3분할' | '4분할' | '5분할' | '나만의 분할'
-- workout_custom_split: 나만의 분할 [{"blocks": ["등", "팔"]}, ...]  (기본 빈 목록)
-- workout_minutes:      하루 운동 시간(분). null = 제한 없음 | 30 | 45 | 60 | 90 | 120

alter table public.profiles add column if not exists workout_split text;
alter table public.profiles add column if not exists workout_custom_split jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists workout_minutes integer;

alter table public.profiles drop constraint if exists profiles_workout_split_check;
update public.profiles set workout_split = null
  where workout_split is not null and workout_split not in ('무분할', '2분할', '3분할', '4분할', '5분할', '나만의 분할');
alter table public.profiles
  add constraint profiles_workout_split_check
  check (workout_split is null or workout_split in ('무분할', '2분할', '3분할', '4분할', '5분할', '나만의 분할'));

alter table public.profiles drop constraint if exists profiles_workout_custom_split_check;
alter table public.profiles
  add constraint profiles_workout_custom_split_check
  check (jsonb_typeof(workout_custom_split) = 'array' and jsonb_array_length(workout_custom_split) <= 7);

alter table public.profiles drop constraint if exists profiles_workout_minutes_check;
update public.profiles set workout_minutes = null where workout_minutes is not null and workout_minutes not in (30, 45, 60, 90, 120);
alter table public.profiles
  add constraint profiles_workout_minutes_check
  check (workout_minutes is null or workout_minutes in (30, 45, 60, 90, 120));

-- 확인용: 실행 후 결과 창에 분할별 사용자 수가 나온다 (null = 자동)
select workout_split, count(*) from public.profiles group by workout_split;
