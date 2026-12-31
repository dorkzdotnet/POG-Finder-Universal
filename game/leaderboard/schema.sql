-- POG Wars leaderboard: only the server's service role can access score data.
create schema pog_wars;
revoke all on schema pog_wars from public, anon, authenticated;
grant usage on schema pog_wars to service_role;
create table pog_wars.runs (
 id uuid primary key default gen_random_uuid(),
 player_hash text not null check (player_hash ~ '^[a-f0-9]{64}$'),
 initials text not null check (initials ~ '^[A-Z]{3}$'),
 balance_version text not null default 'balanced-v1',
 issued_at timestamptz not null default now(),
 submitted_at timestamptz,
 score bigint check (score > 0),
 level integer check (level between 1 and 200),
 active_seconds integer,
 hidden boolean not null default false
);
alter table pog_wars.runs enable row level security;
revoke all on pog_wars.runs from public, anon, authenticated;
grant select, insert, update on pog_wars.runs to service_role;
create index pog_runs_player_time on pog_wars.runs(player_hash,issued_at desc);
create index pog_runs_issued on pog_wars.runs(issued_at desc);
create index pog_runs_rank on pog_wars.runs(balance_version,submitted_at desc,score desc) where submitted_at is not null and not hidden;

create function public.pog_wars_server(
 p_action text, p_player text, p_initials text default null,
 p_run uuid default null, p_score bigint default null, p_level integer default null,
 p_seconds integer default null, p_period text default 'all'
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 r pog_wars.runs%rowtype;
 max_points bigint;
 cutoff timestamptz;
 rows jsonb;
begin
 if p_player is null or p_player !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','Invalid player'); end if;
 if p_action = 'start' then
  if p_initials is null or p_initials !~ '^[A-Z]{3}$' or p_initials = any(array['ASS','FUK','FCK','FUC','SHT','WTF','STF','CNT','DIK','DCK','CUM','COC','FAG','NIG','KKK','KYS','SEX','JIZ','JZZ']) then return jsonb_build_object('error','Choose different initials'); end if;
  perform pg_advisory_xact_lock(1518,1);
  if (select count(*) from pog_wars.runs where player_hash=p_player and issued_at>now()-interval '1 hour')>=30
     or (select count(*) from pog_wars.runs where issued_at>now()-interval '1 hour')>=500 then
   return jsonb_build_object('error','Too many game starts; try later');
  end if;
  insert into pog_wars.runs(player_hash,initials) values(p_player,p_initials) returning * into r;
  return jsonb_build_object('ticket',r.id);
 elsif p_action='submit' then
  select * into r from pog_wars.runs where id=p_run and player_hash=p_player and balance_version='balanced-v1' for update;
  if not found or r.hidden then return jsonb_build_object('error','Invalid run'); end if;
  if r.submitted_at is not null then
    if r.score=p_score and r.level=p_level and r.active_seconds=p_seconds then return jsonb_build_object('accepted',true); end if;
    return jsonb_build_object('error','Run already submitted');
  end if;
  if p_level is null or p_level not between 1 and 200 or p_score is null or p_score<=0 or p_seconds is null or p_seconds<1 or p_seconds>43200 then
    return jsonb_build_object('error','Invalid score details');
  end if;
  if r.issued_at<now()-interval '7 days' or p_seconds>extract(epoch from now()-r.issued_at)+5 or p_seconds<(p_level-1)*14 then
    return jsonb_build_object('error','Run timing invalid');
  end if;
  select sum(least(64,20+2*n+n/3)*((100+20*n+270)*5+250)+1500*n+case when n%5=0 then 750*n else 0 end)
    into max_points from generate_series(1,p_level) n;
  if p_score>max_points then return jsonb_build_object('error','Score outside game limits'); end if;
  update pog_wars.runs set score=p_score,level=p_level,active_seconds=p_seconds,submitted_at=now() where id=r.id;
  return jsonb_build_object('accepted',true);
 elsif p_action='list' then
  if p_period not in ('week','month','all') then return jsonb_build_object('error','Invalid period'); end if;
  cutoff=case p_period when 'week' then date_trunc('week',now() at time zone 'America/Vancouver') at time zone 'America/Vancouver'
    when 'month' then date_trunc('month',now() at time zone 'America/Vancouver') at time zone 'America/Vancouver'
    else '-infinity'::timestamptz end;
  select coalesce(jsonb_agg(jsonb_build_object('initials',q.initials,'score',q.score,'level',q.level,'me',q.player_hash=p_player) order by q.score desc,q.submitted_at,q.id),'[]'::jsonb) into rows
  from (select * from (select distinct on (player_hash) id,player_hash,initials,score,level,submitted_at from pog_wars.runs
      where balance_version='balanced-v1' and submitted_at>=cutoff and not hidden
      order by player_hash,score desc,submitted_at,id) best order by score desc,submitted_at,id limit 50) q;
  return jsonb_build_object('rows',rows);
 end if;
 return jsonb_build_object('error','Unknown action');
end;
$$;
revoke all on function public.pog_wars_server(text,text,text,uuid,bigint,integer,integer,text) from public,anon,authenticated;
grant execute on function public.pog_wars_server(text,text,text,uuid,bigint,integer,integer,text) to service_role;
-- Defense in depth, and restrict the project's automatically created RLS event-trigger helper.
create policy no_client_access on pog_wars.runs as restrictive for all to anon, authenticated using (false) with check (false);
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
