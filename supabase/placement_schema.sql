-- Additive migration. Does not touch the leaderboard, official PDFs, or existing schemas.
create table public.pog_placement_admins (
 email text primary key check(email=lower(email) and length(email)<=254)
);
alter table public.pog_placement_admins enable row level security;
revoke all on public.pog_placement_admins from public, anon, authenticated;
grant select on public.pog_placement_admins to authenticated;
create policy placement_admin_self on public.pog_placement_admins for select to authenticated
 using (email=(select lower(auth.jwt()->>'email')) and (select auth.uid()) is not null);

create table public.pog_placement_requests (
 id uuid primary key default gen_random_uuid(),
 store_id text not null default '1518' check (store_id='1518'),
 upc text not null check (upc ~ '^[0-9]{8,14}$'),
 sku text check (sku is null or sku ~ '^[0-9]{7}$'),
 anchor_sku text not null check (anchor_sku ~ '^[0-9]{7}$'),
 anchor_upc text not null check (anchor_upc ~ '^[0-9]{7,14}$'),
 anchor_name text not null check (length(anchor_name) between 1 and 160),
 code text not null check (code ~ '^[A-Z0-9]{4}$'),
 kind text not null check (kind in ('inline','planner')),
 dbkey text not null check (length(dbkey) between 1 and 64),
 segment text not null check (segment ~ '^[0-9]{1,3} of [0-9]{1,3}$'),
 location text not null check (length(location) between 1 and 40),
 month text not null default '' check (length(month)<=40),
 aisle int check (aisle is null or aisle between 1 and 500),
 fixture text check (fixture is null or length(fixture)<=32),
 map_date text not null default '' check (map_date='' or map_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 status text not null default 'pending' check (status in ('pending','approved','rejected','retired')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index pog_placement_open_unique on public.pog_placement_requests(store_id,ltrim(upc,'0'),kind,code,segment,location,dbkey) where status in ('pending','approved');
create index pog_placement_status_store on public.pog_placement_requests(store_id,status);
create index pog_placement_created_at on public.pog_placement_requests(created_at);
alter table public.pog_placement_requests enable row level security;
revoke all on public.pog_placement_requests from public, anon, authenticated;
grant select on public.pog_placement_requests to anon, authenticated;
grant insert (store_id,upc,sku,anchor_sku,anchor_upc,anchor_name,code,kind,dbkey,segment,location,month,aisle,fixture,map_date) on public.pog_placement_requests to anon,authenticated;
grant update (sku,anchor_sku,anchor_upc,anchor_name,code,kind,dbkey,segment,location,month,aisle,fixture,map_date,status) on public.pog_placement_requests to authenticated;
create policy placement_public_approved on public.pog_placement_requests for select to anon, authenticated using (status='approved');
create policy placement_pending_insert on public.pog_placement_requests for insert to anon, authenticated with check (status='pending' and store_id='1518');
create policy placement_admin_read on public.pog_placement_requests for select to authenticated using (exists(select 1 from public.pog_placement_admins));
create policy placement_admin_update on public.pog_placement_requests for update to authenticated using (exists(select 1 from public.pog_placement_admins)) with check (exists(select 1 from public.pog_placement_admins));
-- Private trigger: limit aggregate anonymous submissions and retain an audit timestamp.
create schema if not exists pog_placement_private;
revoke all on schema pog_placement_private from public, anon, authenticated;
create function pog_placement_private.guard_request() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' then
  perform pg_catalog.pg_advisory_xact_lock(151801);
  if (select count(*) from public.pog_placement_requests where created_at>=now()-interval '1 day')>=150
     or (select count(*) from public.pog_placement_requests where status='pending')>=300 then
   raise exception 'Placement request limit reached. Ask Brennan to review the queue.';
  end if;
 else
  new.updated_at=now();
 end if;
 return new;
end
$$;
revoke all on function pog_placement_private.guard_request() from public,anon,authenticated;
create trigger guard_placement_request before insert or update on public.pog_placement_requests for each row execute function pog_placement_private.guard_request();
