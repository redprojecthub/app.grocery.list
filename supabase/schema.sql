-- =====================================================================
-- Basket grocery tracker — run once in Supabase: SQL Editor → New query
-- Safe to re-run (uses IF NOT EXISTS / ON CONFLICT / OR REPLACE).
-- =====================================================================

-- ---------- Items ----------
create table if not exists public.items (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  price       numeric(12,2) not null check (price >= 0),
  -- Public URLs of all photos, in display order (empty when no photos).
  image_urls  text[] not null default '{}',
  -- Main photo URL, or NULL when the item has no photo.
  image_url   text generated always as (image_urls[1]) stored,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists items_set_updated_at on public.items;
create trigger items_set_updated_at
  before update on public.items
  for each row execute function public.set_updated_at();

-- ---------- Saved grocery lists ----------
create table if not exists public.grocery_lists (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  total       numeric(14,2) not null default 0 check (total >= 0),
  created_at  timestamptz not null default now()
);

-- Line items snapshot the name/price at save time, so later price edits
-- don't change old lists. item_id is kept for reference only.
create table if not exists public.grocery_list_items (
  id          uuid primary key default gen_random_uuid(),
  list_id     uuid not null references public.grocery_lists(id) on delete cascade,
  item_id     uuid references public.items(id) on delete set null,
  name        text not null,
  price       numeric(12,2) not null check (price >= 0),
  quantity    numeric(10,2) not null check (quantity > 0),
  line_total  numeric(14,2) generated always as (round(price * quantity, 2)) stored,
  image_url   text
);

create index if not exists grocery_list_items_list_id_idx on public.grocery_list_items(list_id);
create index if not exists grocery_lists_created_at_idx on public.grocery_lists(created_at desc);

-- Saves a list and its lines in one transaction; the total is computed here.
-- entries: [{ "item_id": uuid, "quantity": number }, ...]
create or replace function public.save_grocery_list(p_name text, p_entries jsonb)
returns public.grocery_lists
language plpgsql as $$
declare
  v_list public.grocery_lists;
begin
  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'List name is required';
  end if;

  insert into public.grocery_lists (name) values (trim(p_name)) returning * into v_list;

  insert into public.grocery_list_items (list_id, item_id, name, price, quantity, image_url)
  select v_list.id, i.id, i.name, i.price, (e->>'quantity')::numeric, i.image_url
  from jsonb_array_elements(p_entries) e
  join public.items i on i.id = (e->>'item_id')::uuid
  where (e->>'quantity')::numeric > 0;

  if not found then
    raise exception 'Select at least one item with a quantity';
  end if;

  update public.grocery_lists
     set total = (select coalesce(sum(line_total), 0) from public.grocery_list_items where list_id = v_list.id)
   where id = v_list.id
  returning * into v_list;

  return v_list;
end $$;

-- ---------- Security ----------
-- The app talks to these tables only through the edge function (service role),
-- so enable RLS with no public policies: anon users can't read/write directly.
alter table public.items              enable row level security;
alter table public.grocery_lists      enable row level security;
alter table public.grocery_list_items enable row level security;
revoke execute on function public.save_grocery_list(text, jsonb) from public, anon, authenticated;
grant  execute on function public.save_grocery_list(text, jsonb) to service_role;

-- ---------- Photo storage ----------
-- Public bucket so image URLs stored on items stay valid (no expiry).
-- Uploads go through the edge function; max 5 MB, JPEG/PNG only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('grocery-photos', 'grocery-photos', true, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
