-- 26일차: 내 영양제 등록 + 매일 체크
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.

create table if not exists public.supplements (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  timing text not null default '아침' check (timing in ('아침', '점심', '저녁', '자기 전')),
  memo text not null default '' check (char_length(memo) <= 100),
  active boolean not null default true,       -- 그만 먹으면 끔 (지난 체크 기록은 남김)
  created_at timestamptz not null default now()
);

create table if not exists public.supplement_checks (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  supplement_id bigint not null references public.supplements (id) on delete cascade,
  check_date date not null,
  created_at timestamptz not null default now(),
  unique (supplement_id, check_date)
);

create index if not exists supplements_user_idx on public.supplements (user_id);
create index if not exists supplement_checks_user_date_idx on public.supplement_checks (user_id, check_date);

alter table public.supplements enable row level security;
alter table public.supplement_checks enable row level security;

drop policy if exists "supplements: 본인" on public.supplements;
create policy "supplements: 본인" on public.supplements
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "supplement_checks: 본인" on public.supplement_checks;
create policy "supplement_checks: 본인" on public.supplement_checks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.supplements to authenticated;
grant select, insert, delete on public.supplement_checks to authenticated;
