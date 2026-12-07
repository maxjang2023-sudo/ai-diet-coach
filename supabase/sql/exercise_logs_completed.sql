-- 17일차: 운동 기록에 "완료" 칸 추가 (유산소·하이록스·기타의 완료 표시)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- completed: 완료했는지 (기본 true)
--   - 기존 기록은 모두 true 로 채워진다 (지금까지는 저장 = 완료로 셌으므로)
--   - 루틴으로 미리 만든 기록은 앱이 false 로 저장하고, 운동 목록·수정 화면에서 완료 체크하면 true
--   - 근력 운동은 이 칸이 아니라 세트의 완료 체크(exercise_sets.completed)로 센다

alter table public.exercise_logs add column if not exists completed boolean not null default true;

-- 혹시 비어 있는 줄이 있으면 true 로 (위 default 로 이미 채워지지만 한 번 더 확인)
update public.exercise_logs set completed = true where completed is null;

-- 확인용: 실행 후 결과 창에 완료/미완료 기록 수가 나온다
select completed, count(*) from public.exercise_logs group by completed;
