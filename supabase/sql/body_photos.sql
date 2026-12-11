-- 24일차: 몸 사진 (앞·옆·뒤) 기록
-- 사진 파일은 Supabase Storage 의 비공개 저장소 body-photos 에, 본인 폴더(<user id>/날짜/...)에만 저장한다.
-- 본인만 보기·올리기·지우기 가능 (다른 사람은 주소를 알아도 못 연다).
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮다.

-- 1) 사진 목록 표
create table if not exists public.body_photos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  photo_date date not null,
  pose text not null check (pose in ('front', 'side', 'back')),
  path text not null unique,          -- 저장소 안 파일 위치: <user id>/<날짜>/<pose>-<시각>.jpg
  created_at timestamptz not null default now()
);

create index if not exists body_photos_user_date_idx on public.body_photos (user_id, photo_date);

alter table public.body_photos enable row level security;

drop policy if exists "body_photos: 본인 보기" on public.body_photos;
create policy "body_photos: 본인 보기" on public.body_photos
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "body_photos: 본인 추가" on public.body_photos;
create policy "body_photos: 본인 추가" on public.body_photos
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "body_photos: 본인 삭제" on public.body_photos;
create policy "body_photos: 본인 삭제" on public.body_photos
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, delete on public.body_photos to authenticated;

-- 2) 비공개 사진 저장소 (JPEG, 한 장 최대 5MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('body-photos', 'body-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];

-- 3) 저장소 규칙: 첫 번째 폴더 이름이 내 id 인 파일만
drop policy if exists "body-photos: 본인 보기" on storage.objects;
create policy "body-photos: 본인 보기" on storage.objects
  for select to authenticated
  using (bucket_id = 'body-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "body-photos: 본인 올리기" on storage.objects;
create policy "body-photos: 본인 올리기" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'body-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "body-photos: 본인 삭제" on storage.objects;
create policy "body-photos: 본인 삭제" on storage.objects
  for delete to authenticated
  using (bucket_id = 'body-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));
