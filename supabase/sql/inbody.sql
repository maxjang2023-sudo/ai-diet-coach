-- 25일차: 인바디 기록 + 결과지 사진 AI 읽기 횟수 기록
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.

-- 1) 인바디 기록 (숫자만. 결과지 사진은 저장하지 않는다)
create table if not exists public.inbody_records (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_date date not null,
  weight_kg numeric(5,1),
  skeletal_muscle_kg numeric(5,1),
  body_fat_kg numeric(5,1),
  body_fat_pct numeric(4,1),
  bmi numeric(4,1),
  bmr_kcal integer,
  visceral_fat_level integer,
  inbody_score integer,
  source text not null default 'manual' check (source in ('manual', 'photo')),
  memo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists inbody_records_user_date_idx on public.inbody_records (user_id, measured_date);

alter table public.inbody_records enable row level security;

drop policy if exists "inbody_records: 본인 보기" on public.inbody_records;
create policy "inbody_records: 본인 보기" on public.inbody_records
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "inbody_records: 본인 추가" on public.inbody_records;
create policy "inbody_records: 본인 추가" on public.inbody_records
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "inbody_records: 본인 수정" on public.inbody_records;
create policy "inbody_records: 본인 수정" on public.inbody_records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "inbody_records: 본인 삭제" on public.inbody_records;
create policy "inbody_records: 본인 삭제" on public.inbody_records
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.inbody_records to authenticated;

-- 2) 결과지 AI 읽기 기록 (하루 5회 제한에 사용. 사진은 저장하지 않고 읽은 숫자만)
create table if not exists public.ai_inbody_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  photo_date date not null default ((now() at time zone 'Asia/Seoul')::date),
  result jsonb not null,
  model text not null,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create index if not exists ai_inbody_logs_user_date_idx on public.ai_inbody_logs (user_id, photo_date);

alter table public.ai_inbody_logs enable row level security;

-- 보기·추가만 (횟수 제한을 지우지 못하게 수정·삭제 규칙은 만들지 않는다)
drop policy if exists "ai_inbody_logs: 본인 보기" on public.ai_inbody_logs;
create policy "ai_inbody_logs: 본인 보기" on public.ai_inbody_logs
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "ai_inbody_logs: 본인 추가" on public.ai_inbody_logs;
create policy "ai_inbody_logs: 본인 추가" on public.ai_inbody_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);

grant select, insert on public.ai_inbody_logs to authenticated;
