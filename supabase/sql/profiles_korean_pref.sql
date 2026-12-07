-- 16일차 2부: 프로필에 "한식 비중" 칸 추가 (식단 추천 점수에 사용)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- korean_pref: '낮음' | '보통' | '높음' (기본값 '보통')
-- 기존 사용자 줄은 기본값 '보통'으로 채워진다.

alter table public.profiles
  add column if not exists korean_pref text not null default '보통';

-- 혹시 비어 있는 줄이 있으면 '보통'으로 (위 default 로 이미 채워지지만 한 번 더 확인)
update public.profiles
  set korean_pref = '보통'
  where korean_pref is null or korean_pref not in ('낮음', '보통', '높음');

-- 세 가지 값만 저장되게
alter table public.profiles
  drop constraint if exists profiles_korean_pref_check;
alter table public.profiles
  add constraint profiles_korean_pref_check check (korean_pref in ('낮음', '보통', '높음'));

-- 확인용: 실행 후 결과 창에 한식 비중별 사용자 수가 나온다
select korean_pref, count(*) from public.profiles group by korean_pref;
