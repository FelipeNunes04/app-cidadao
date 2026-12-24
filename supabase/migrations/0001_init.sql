-- App Cidadão: schema, row level security and photo storage.
-- Run once in the Supabase SQL editor (or `supabase db push`).

create table public.reports (
  id               uuid primary key,              -- generated on the device, so reports can be created offline
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category         text not null check (category in ('buraco', 'iluminacao', 'lixo', 'calcada', 'sinalizacao', 'outro')),
  description      text not null check (char_length(description) between 3 and 500),
  latitude         double precision not null check (latitude between -90 and 90),
  longitude        double precision not null check (longitude between -180 and 180),
  address_text     text check (char_length(address_text) <= 200),
  photo_path       text,
  status           text not null default 'aberto' check (status in ('aberto', 'protocolado', 'resolvido')),
  protocol_number  text check (char_length(protocol_number) <= 50),
  created_at       timestamptz not null,
  updated_at       timestamptz not null,           -- client clock of the last edit (last-write-wins)
  deleted_at       timestamptz,                    -- soft delete, so offline deletions sync
  server_updated_at timestamptz not null default now() -- server clock, used as the pull cursor
);

create index reports_user_cursor_idx on public.reports (user_id, server_updated_at);

-- Last-write-wins on the server: an update carrying an older updated_at is ignored,
-- and owner/creation time can never be changed by a client.
create or replace function public.reports_before_write() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then
      return null; -- skip this row: the stored version is newer
    end if;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

create trigger reports_before_write
before insert or update on public.reports
for each row execute function public.reports_before_write();

-- Row level security: each user only ever sees and writes their own reports.
alter table public.reports enable row level security;

create policy reports_select_own on public.reports
  for select to authenticated using ((select auth.uid()) = user_id);
create policy reports_insert_own on public.reports
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy reports_update_own on public.reports
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
-- No delete policy: deletion is a soft delete (update of deleted_at).

-- Private photo bucket: objects live under "<user id>/" and only the owner can touch them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy report_photos_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'report-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy report_photos_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'report-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy report_photos_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'report-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy report_photos_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'report-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
