-- 12일차: AI 코치 사용 기록 (하루 5회 제한에 사용)
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run.

create table if not exists public.ai_coach_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  coach_date date not null default ((now() at time zone 'Asia/Seoul')::date), -- 한국 날짜
  summary jsonb not null,      -- AI 에 보낸 오늘 요약 (숫자만)
  comment text not null,       -- AI 코멘트
  model text not null,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create index if not exists ai_coach_logs_user_date_idx
  on public.ai_coach_logs (user_id, coach_date);

alter table public.ai_coach_logs enable row level security;

-- 내 기록만 보기 / 추가하기. 수정·삭제 규칙은 일부러 만들지 않는다 (횟수 제한을 지우지 못하게).
drop policy if exists "ai_coach_logs: 본인 보기" on public.ai_coach_logs;
create policy "ai_coach_logs: 본인 보기" on public.ai_coach_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "ai_coach_logs: 본인 추가" on public.ai_coach_logs;
create policy "ai_coach_logs: 본인 추가" on public.ai_coach_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

grant select, insert on public.ai_coach_logs to authenticated;
