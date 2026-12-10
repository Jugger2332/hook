-- Выполните один раз: Supabase → SQL Editor → New query → Run.

-- 1) колонка для баннера-картинки
alter table public.profiles add column if not exists banner_url text;

-- 2) публичный бакет для аватаров и баннеров (оригиналы без сжатия, до 8 МБ)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-media', 'profile-media', true, 8388608,
        array['image/png','image/jpeg','image/webp','image/gif','image/avif'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 3) права: смотреть может любой, менять файлы — только в своей папке <user_id>/
drop policy if exists "profile media read" on storage.objects;
create policy "profile media read" on storage.objects
  for select using (bucket_id = 'profile-media');

drop policy if exists "profile media insert own" on storage.objects;
create policy "profile media insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "profile media update own" on storage.objects;
create policy "profile media update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "profile media delete own" on storage.objects;
create policy "profile media delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);
