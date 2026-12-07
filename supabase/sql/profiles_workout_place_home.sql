-- 17일차 2부: 운동 장소에 '집(맨몸)', '집(덤벨)' 추가 (기존 '집'은 '집(덤벨)'로 바꿈)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
-- (supabase/sql/profiles_workout.sql 을 먼저 실행한 뒤에 실행. 칸이 없으면 오류가 난다)
--
-- workout_place: '헬스장' | '집(맨몸)' | '집(덤벨)'   (기본 '헬스장')

-- 예전 값 제한을 먼저 풀어야 새 값으로 바꿀 수 있다
alter table public.profiles drop constraint if exists profiles_workout_place_check;

-- 기존 '집' → '집(덤벨)' (지금까지의 집 루틴은 덤벨을 쓰는 구성), 그 밖의 이상한 값 → '헬스장'
update public.profiles set workout_place = '집(덤벨)' where workout_place = '집';
update public.profiles set workout_place = '헬스장'
  where workout_place is null or workout_place not in ('헬스장', '집(맨몸)', '집(덤벨)');

-- 세 가지 값만 저장되게
alter table public.profiles
  add constraint profiles_workout_place_check check (workout_place in ('헬스장', '집(맨몸)', '집(덤벨)'));

-- 확인용: 실행 후 결과 창에 장소별 사용자 수가 나온다
select workout_place, count(*) from public.profiles group by workout_place;
