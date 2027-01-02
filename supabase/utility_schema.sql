-- Store 1518 shared reset schedule. Account-free editing is deliberate; names
-- are self-reported display names. Nothing in this table authorizes other actions.
create table public.pog_reset_schedule (
  store_id text not null default '1518' check (store_id = '1518'),
  revision_key text not null check (revision_key ~ '^[A-Z0-9]{4}:[0-9]{1,20}:[0-9]{4}-(0[1-9]|1[0-2])$'),
  due_date date check (due_date between date '2000-01-01' and date '2100-12-31'),
  status text not null default 'not_started' check (status in ('not_started','in_progress','completed')),
  completed_by text check (completed_by is null or (char_length(completed_by) between 1 and 48 and completed_by = btrim(completed_by) and completed_by !~ '[[:cntrl:]]')),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (store_id, revision_key),
  check ((status = 'completed' and completed_by is not null and completed_at is not null) or (status <> 'completed' and completed_by is null and completed_at is null))
);
alter table public.pog_reset_schedule enable row level security;
revoke all on public.pog_reset_schedule from public, anon, authenticated;
grant select, insert (store_id,revision_key,due_date,status,completed_by), update (due_date,status,completed_by) on public.pog_reset_schedule to anon,authenticated;
create policy reset_read on public.pog_reset_schedule for select to anon,authenticated using (store_id = '1518');
create policy reset_insert on public.pog_reset_schedule for insert to anon,authenticated with check (store_id = '1518');
create policy reset_update on public.pog_reset_schedule for update to anon,authenticated using (store_id = '1518') with check (store_id = '1518');
create function public.pog_reset_stamp() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'completed' then
    if tg_op = 'INSERT' then new.completed_at := now();
    elsif old.status is distinct from new.status or old.completed_by is distinct from new.completed_by then new.completed_at := now();
    else new.completed_at := old.completed_at; end if;
  else
    new.completed_by := null; new.completed_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.pog_reset_stamp() from public,anon,authenticated;
create trigger pog_reset_stamp before insert or update on public.pog_reset_schedule for each row execute function public.pog_reset_stamp();
-- Column-scoped mutations with concurrency guard. No due-date edit can
-- overwrite a coworker's completion, and vice versa.
create function public.pog_reset_due(p_key text,p_due date,p_expected date) returns setof public.pog_reset_schedule
language plpgsql security invoker set search_path = '' as $$
begin
  return query insert into public.pog_reset_schedule as s (store_id,revision_key,due_date)
  values ('1518',p_key,p_due)
  on conflict (store_id,revision_key) do update set due_date=excluded.due_date
  where s.due_date is not distinct from p_expected returning s.*;
end $$;
create function public.pog_reset_status(p_key text,p_status text,p_name text,p_expected_status text,p_expected_name text) returns setof public.pog_reset_schedule
language plpgsql security invoker set search_path = '' as $$
begin
  return query insert into public.pog_reset_schedule as s (store_id,revision_key,status,completed_by)
  values ('1518',p_key,p_status,case when p_status='completed' then nullif(btrim(p_name),'') else null end)
  on conflict (store_id,revision_key) do update set status=excluded.status,completed_by=excluded.completed_by
  where s.status is not distinct from p_expected_status and s.completed_by is not distinct from p_expected_name returning s.*;
end $$;
revoke execute on function public.pog_reset_due(text,date,date),public.pog_reset_status(text,text,text,text,text) from public;
grant execute on function public.pog_reset_due(text,date,date),public.pog_reset_status(text,text,text,text,text) to anon,authenticated;
-- A request is not a GitHub credential. Only the existing verified placement
-- administrator may approve exact asset IDs and checksum for the scheduled worker.
create table public.pog_planner_promotions (
  next_asset_id bigint primary key check(next_asset_id > 0),
  current_asset_id bigint not null check(current_asset_id > 0 and current_asset_id <> next_asset_id),
  next_sha256 text not null check(next_sha256 ~ '^[0-9a-f]{64}$'),
  approved_at timestamptz not null default now()
);
alter table public.pog_planner_promotions enable row level security;
revoke all on public.pog_planner_promotions from public,anon,authenticated;
grant select on public.pog_planner_promotions to anon,authenticated;
grant insert (next_asset_id,current_asset_id,next_sha256) on public.pog_planner_promotions to authenticated;
create policy promotion_read on public.pog_planner_promotions for select to anon,authenticated using (true);
create policy promotion_admin_insert on public.pog_planner_promotions for insert to authenticated with check (
  exists (select 1 from public.pog_placement_admins)
);
