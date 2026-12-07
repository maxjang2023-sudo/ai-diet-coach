-- 17일차: 프로필에 운동 추천 설정 3칸 추가 (운동 장소 · 레벨 · 주 운동 횟수)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- workout_place: '헬스장' | '집(맨몸)' | '집(덤벨)'   (기본 '헬스장', 예전 '집'은 '집(덤벨)')
-- workout_level: '초급' | '중급' | '상급'    (기본 '초급')
-- workout_days : 2 | 3 | 4 | 5 | 6          (기본 3)
-- 기존 사용자 줄은 기본값으로 채워진다.

alter table public.profiles add column if not exists workout_place text not null default '헬스장';
alter table public.profiles add column if not exists workout_level text not null default '초급';
alter table public.profiles add column if not exists workout_days integer not null default 3;

-- 혹시 이상한 값이 있으면 기본값으로
alter table public.profiles drop constraint if exists profiles_workout_place_check;
update public.profiles set workout_place = '집(덤벨)' where workout_place = '집';
update public.profiles set workout_place = '헬스장' where workout_place is null or workout_place not in ('헬스장', '집(맨몸)', '집(덤벨)');
update public.profiles set workout_level = '초급' where workout_level is null or workout_level not in ('초급', '중급', '상급');
update public.profiles set workout_days = 3 where workout_days is null or workout_days not in (2, 3, 4, 5, 6);

-- 정해진 값만 저장되게
alter table public.profiles add constraint profiles_workout_place_check check (workout_place in ('헬스장', '집(맨몸)', '집(덤벨)'));
alter table public.profiles drop constraint if exists profiles_workout_level_check;
alter table public.profiles add constraint profiles_workout_level_check check (workout_level in ('초급', '중급', '상급'));
alter table public.profiles drop constraint if exists profiles_workout_days_check;
alter table public.profiles add constraint profiles_workout_days_check check (workout_days in (2, 3, 4, 5, 6));

-- 확인용: 실행 후 결과 창에 설정별 사용자 수가 나온다
select workout_place, workout_level, workout_days, count(*) from public.profiles group by 1, 2, 3;
