-- 프로필에 "물 섭취량 안내" 켜기/끄기 칸 추가
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- water_guide: true(켜짐, 기본) | false(꺼짐)
--   켜짐: 오늘 기록의 물 칸에 최소량·진행 막대를 보여 주고, 물 알림을 보낸다
--   꺼짐: 물 기록만 (심장·신장 질환 등으로 수분 제한을 안내받은 경우)
-- 기존 사용자 줄은 기본값 true 로 채워진다.

alter table public.profiles
  add column if not exists water_guide boolean not null default true;

-- 확인용: 실행 후 결과 창에 켜짐/꺼짐별 사용자 수가 나온다
select water_guide, count(*) from public.profiles group by water_guide;
