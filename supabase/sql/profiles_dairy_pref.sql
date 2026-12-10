-- 20일차 1부: 프로필에 "유제품" 칸 추가 (식단 추천에 사용)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- dairy_pref: '우유 빼기' | '모두 먹어요' | '유제품 모두 빼기' (기본값 '우유 빼기')
--   우유 빼기       : 곁들임 우유를 빼고, 우유가 들어간 식단은 무가당 두유로 바꿔 추천
--   모두 먹어요     : 우유는 하루 1번까지만
--   유제품 모두 빼기: 우유 + 요거트·치즈·유청 단백질도 뺀다
-- 기존 사용자 줄은 기본값 '우유 빼기'로 채워진다.

alter table public.profiles
  add column if not exists dairy_pref text not null default '우유 빼기';

-- 혹시 비어 있거나 이상한 값이 있으면 '우유 빼기'로
update public.profiles
  set dairy_pref = '우유 빼기'
  where dairy_pref is null or dairy_pref not in ('우유 빼기', '모두 먹어요', '유제품 모두 빼기');

-- 세 가지 값만 저장되게
alter table public.profiles
  drop constraint if exists profiles_dairy_pref_check;
alter table public.profiles
  add constraint profiles_dairy_pref_check check (dairy_pref in ('우유 빼기', '모두 먹어요', '유제품 모두 빼기'));

-- 확인용: 실행 후 결과 창에 유제품 설정별 사용자 수가 나온다
select dairy_pref, count(*) from public.profiles group by dairy_pref;
