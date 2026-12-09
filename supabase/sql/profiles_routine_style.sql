-- 18일차: 루틴 스타일 (자동(성별) / 기본 / 여성)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.
-- 이 SQL 을 실행하기 전에도 앱은 멈추지 않는다 (칸이 없으면 '자동'으로 보고, 저장할 때 이 칸만 빼고 저장).
--
-- routine_style: null(자동: 성별이 '여'면 여성 루틴, 아니면 기본) | '기본' | '여성'

alter table public.profiles add column if not exists routine_style text;

-- 예전에 다른 값이 들어 있으면 자동(null)으로
alter table public.profiles drop constraint if exists profiles_routine_style_check;
update public.profiles set routine_style = null where routine_style is not null and routine_style not in ('기본', '여성');

alter table public.profiles
  add constraint profiles_routine_style_check check (routine_style is null or routine_style in ('기본', '여성'));

-- 확인용: 실행 후 결과 창에 스타일별 사용자 수가 나온다 (null = 자동)
select routine_style, count(*) from public.profiles group by routine_style;
