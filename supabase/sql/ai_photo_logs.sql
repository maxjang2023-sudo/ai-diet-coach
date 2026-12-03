-- 15일차: 사진으로 음식 기록 - AI 사진 분석 기록 (하루 10회 제한에 사용)
-- 사진 자체는 어디에도 저장하지 않는다. AI 가 돌려준 결과(음식 이름·대략의 양)만 남긴다.
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run.

create table if not exists public.ai_photo_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  photo_date date not null default ((now() at time zone 'Asia/Seoul')::date), -- 한국 날짜
  items jsonb not null,        -- AI 결과 { foods: [{ name, amount_g, amount_text, confidence }], reason }
  model text not null,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create index if not exists ai_photo_logs_user_date_idx
  on public.ai_photo_logs (user_id, photo_date);

alter table public.ai_photo_logs enable row level security;

-- 내 기록만 보기 / 추가하기. 수정·삭제 규칙은 일부러 만들지 않는다 (횟수 제한을 지우지 못하게).
drop policy if exists "ai_photo_logs: 본인 보기" on public.ai_photo_logs;
create policy "ai_photo_logs: 본인 보기" on public.ai_photo_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "ai_photo_logs: 본인 추가" on public.ai_photo_logs;
create policy "ai_photo_logs: 본인 추가" on public.ai_photo_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

grant select, insert on public.ai_photo_logs to authenticated;
