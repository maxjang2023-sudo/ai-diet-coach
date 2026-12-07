-- 17일차 2부: 주 운동 횟수에 주 5회 · 주 6회 추가 (workout_days 2~6)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
-- (supabase/sql/profiles_workout.sql 을 먼저 실행한 뒤에 실행. 칸이 없으면 오류가 난다)
--
-- workout_days: 2 | 3 | 4 | 5 | 6   (기본 3)

alter table public.profiles drop constraint if exists profiles_workout_days_check;

-- 범위 밖 값은 기본 3
update public.profiles set workout_days = 3 where workout_days is null or workout_days not in (2, 3, 4, 5, 6);

alter table public.profiles
  add constraint profiles_workout_days_check check (workout_days in (2, 3, 4, 5, 6));

-- 확인용: 실행 후 결과 창에 주 횟수별 사용자 수가 나온다
select workout_days, count(*) from public.profiles group by workout_days order by workout_days;
