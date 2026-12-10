-- 22일차: 프로필에 "내 헬스장 기구" 칸 추가
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- gym_missing_equipment: 헬스장에 "없는" 기구의 장비 코드 목록 (jsonb 배열, 기본 [] = 모두 있음)
--   예: ["trap_bar", "rower"]   코드는 data/gym-equipment.json 의 code
--   있는 기구가 아니라 없는 기구만 저장한다 → 나중에 운동 사전에 기구가 늘어나도 "있음"으로 시작한다
-- 기존 사용자 줄은 기본값 [] 로 채워진다.

alter table public.profiles
  add column if not exists gym_missing_equipment jsonb not null default '[]'::jsonb;

-- 배열만 저장되게 (예전 제한이 있으면 지우고 다시 만든다 → 여러 번 실행해도 됨)
alter table public.profiles drop constraint if exists profiles_gym_missing_equipment_check;
alter table public.profiles
  add constraint profiles_gym_missing_equipment_check check (jsonb_typeof(gym_missing_equipment) = 'array');

-- 확인용: 실행 후 결과 창에 "없는 기구 수"별 사용자 수가 나온다
select jsonb_array_length(gym_missing_equipment) as missing_count, count(*)
from public.profiles group by 1 order by 1;
