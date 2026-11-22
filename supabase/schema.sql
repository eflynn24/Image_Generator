create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 3 and 4000),
  model text not null check (model = 'kandinsky-community/kandinsky-2-2-decoder'),
  status text not null check (status in ('running', 'succeeded', 'failed')),
  error_message text,
  image_path text,
  is_public boolean not null default false,
  share_token uuid not null default gen_random_uuid() unique,
  parent_generation_id uuid references public.generations(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.generations
  add column if not exists generation_settings jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';

create index if not exists generations_owner_created_idx
  on public.generations(owner_id, created_at desc);
create index if not exists generations_public_share_idx
  on public.generations(share_token)
  where is_public = true and status = 'succeeded';

alter table public.generations enable row level security;
grant select, update, delete on public.generations to authenticated;
revoke insert on public.generations from public, anon, authenticated;

drop policy if exists "Owners can read their generations" on public.generations;
drop policy if exists "Owners can create their generations" on public.generations;
drop policy if exists "Owners can update their generations" on public.generations;
drop policy if exists "Owners can delete their generations" on public.generations;

create policy "Owners can read their generations"
  on public.generations for select
  using (auth.uid() = owner_id);
create policy "Owners can update their generations"
  on public.generations for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
create policy "Owners can delete their generations"
  on public.generations for delete
  using (auth.uid() = owner_id);

drop function if exists public.create_generation(uuid, text, text, uuid);

create or replace function public.create_generation(
  p_id uuid,
  p_prompt text,
  p_model text,
  p_parent_generation_id uuid,
  p_settings jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Sign in before generating an image.';
  end if;
  if char_length(p_prompt) not between 3 and 4000 then
    raise exception 'Prompt must be between 3 and 4,000 characters.';
  end if;
  if p_model <> 'kandinsky-community/kandinsky-2-2-decoder' then
    raise exception 'Choose a supported image model.';
  end if;
  if p_parent_generation_id is not null and not exists (
    select 1
    from public.generations
    where id = p_parent_generation_id
      and owner_id = current_user_id
      and status = 'succeeded'
  ) then
    raise exception 'The selected source image could not be found in your gallery.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 0)
  );

  if (
    select count(*)
    from public.generations
    where owner_id = current_user_id
      and created_at >= now() - interval '24 hours'
  ) >= 20 then
    raise exception 'You have reached the limit of 20 generations per 24 hours.';
  end if;

  insert into public.generations (
    id,
    owner_id,
    prompt,
    model,
    status,
    parent_generation_id,
    generation_settings
  ) values (
    p_id,
    current_user_id,
    p_prompt,
    p_model,
    'running',
    p_parent_generation_id,
    coalesce(p_settings, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.create_generation(uuid, text, text, uuid, jsonb) from public, anon;
grant execute on function public.create_generation(uuid, text, text, uuid, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('generated-images', 'generated-images', false, 20971520, array['image/png'])
on conflict (id) do nothing;

drop policy if exists "Owners can read their generated images" on storage.objects;
drop policy if exists "Owners can upload generated images" on storage.objects;
drop policy if exists "Owners can delete their generated images" on storage.objects;

create policy "Owners can read their generated images"
  on storage.objects for select
  using (
    bucket_id = 'generated-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Owners can upload generated images"
  on storage.objects for insert
  with check (
    bucket_id = 'generated-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Owners can delete their generated images"
  on storage.objects for delete
  using (
    bucket_id = 'generated-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
