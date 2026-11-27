-- TOĞYZQUMALAQ 3D — онлайн режимнің схемасы.
-- Принцип: клиенттер кестелерге ТІКЕЛЕЙ ЖАЗА АЛМАЙДЫ. Барлық өзгерту тек
-- `game` Edge Function арқылы (service_role) және қорғалған RPC ішінде
-- транзакциямен жүреді. RLS тек бөлме қатысушыларына оқуға рұқсат береді.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ rooms
create table if not exists public.rooms (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  host_id          uuid not null references auth.users(id) on delete cascade,
  guest_id         uuid references auth.users(id) on delete set null,
  seat0            uuid,
  seat1            uuid,
  host_name        text not null check (char_length(host_name) between 2 and 24),
  host_avatar      text not null default 'arman' check (char_length(host_avatar) <= 32),
  guest_name       text check (guest_name is null or char_length(guest_name) between 2 and 24),
  guest_avatar     text check (guest_avatar is null or char_length(guest_avatar) <= 32),
  host_ready       boolean not null default false,
  guest_ready      boolean not null default false,
  status           text not null default 'waiting' check (status in ('waiting', 'playing', 'finished', 'abandoned')),
  state            jsonb,
  version          integer not null default 0,
  time_control_ms  integer check (time_control_ms is null or time_control_ms between 60000 and 3600000),
  clocks           integer[],
  turn_started_at  timestamptz,
  rematch_host     boolean not null default false,
  rematch_guest    boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint two_distinct_players check (guest_id is null or guest_id <> host_id)
);

create index if not exists rooms_host_idx on public.rooms (host_id, created_at desc);
create index if not exists rooms_guest_idx on public.rooms (guest_id);

-- ------------------------------------------------------------------ moves (аудит + қайталанған move ID-ге тыйым)
create table if not exists public.room_moves (
  room_id     uuid not null references public.rooms(id) on delete cascade,
  move_id     uuid not null,
  seq         integer not null,
  player      smallint not null check (player in (0, 1)),
  pit         smallint not null check (pit between 0 and 8),
  created_by  uuid not null,
  created_at  timestamptz not null default now(),
  primary key (room_id, move_id),
  unique (room_id, seq)
);

-- ------------------------------------------------------------------ rate limit
create table if not exists public.join_attempts (
  id           bigserial primary key,
  user_id      uuid not null,
  kind         text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists join_attempts_idx on public.join_attempts (user_id, kind, attempted_at desc);

-- ------------------------------------------------------------------ RLS
alter table public.rooms enable row level security;
alter table public.room_moves enable row level security;
alter table public.join_attempts enable row level security;

-- Тек бөлменің екі қатысушысы оқи алады. INSERT/UPDATE/DELETE саясаттары
-- әдейі жоқ — клиент күйді еркін жаза алмайды.
drop policy if exists rooms_select_participants on public.rooms;
create policy rooms_select_participants on public.rooms
  for select to authenticated
  using ((select auth.uid()) = host_id or (select auth.uid()) = guest_id);

drop policy if exists moves_select_participants on public.room_moves;
create policy moves_select_participants on public.room_moves
  for select to authenticated
  using (exists (
    select 1 from public.rooms r
    where r.id = room_moves.room_id and ((select auth.uid()) = r.host_id or (select auth.uid()) = r.guest_id)
  ));
-- join_attempts: ешқандай клиенттік саясат жоқ.

revoke insert, update, delete on public.rooms, public.room_moves, public.join_attempts from anon, authenticated;
revoke select on public.join_attempts from anon, authenticated;
revoke select on public.rooms, public.room_moves from anon;
grant select on public.rooms, public.room_moves to authenticated;

-- ------------------------------------------------------------------ Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
end $$;

-- ------------------------------------------------------------------ RPC: rate limit
-- Тек service_role (Edge Function) шақыра алады.
create or replace function public.tq_rate_check(p_user uuid, p_kind text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  select count(*) into n from public.join_attempts
   where user_id = p_user and kind = p_kind and attempted_at > now() - make_interval(secs => p_window_seconds);
  insert into public.join_attempts (user_id, kind) values (p_user, p_kind);
  delete from public.join_attempts where attempted_at < now() - interval '1 day';
  return n < p_limit;
end $$;

-- ------------------------------------------------------------------ RPC: транзакциялық жаңарту
-- Edge Function ортақ ереже модулімен жүрісті тексергеннен кейін осы
-- функцияны шақырады. Мұнда:
--   * жол FOR UPDATE арқылы құлыпталады (бір мезеттегі жүрістер кезекке тұрады);
--   * expected version тексеріледі (ескірген version қабылданбайды);
--   * move_id бірегей (қайталанған move ID қабылданбайды);
--   * бәрі бір транзакцияда орындалады.
create or replace function public.tq_commit(
  p_room uuid,
  p_expected integer,
  p_patch jsonb,
  p_move_id uuid default null,
  p_player smallint default null,
  p_pit smallint default null,
  p_actor uuid default null
)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.rooms;
  next_seq integer;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then
    raise exception 'room_not_found' using errcode = 'P0002';
  end if;
  if r.version <> p_expected then
    raise exception 'stale_version' using errcode = 'P0001';
  end if;

  if p_move_id is not null then
    if exists (select 1 from public.room_moves where room_id = p_room and move_id = p_move_id) then
      raise exception 'duplicate_move' using errcode = 'P0001';
    end if;
    select coalesce(max(seq), 0) + 1 into next_seq from public.room_moves where room_id = p_room;
    insert into public.room_moves (room_id, move_id, seq, player, pit, created_by)
    values (p_room, p_move_id, next_seq, p_player, p_pit, p_actor);
  end if;

  update public.rooms set
    guest_id        = case when p_patch ? 'guest_id'        then (p_patch->>'guest_id')::uuid           else guest_id end,
    seat0           = case when p_patch ? 'seat0'           then (p_patch->>'seat0')::uuid              else seat0 end,
    seat1           = case when p_patch ? 'seat1'           then (p_patch->>'seat1')::uuid              else seat1 end,
    host_name       = case when p_patch ? 'host_name'       then p_patch->>'host_name'                  else host_name end,
    host_avatar     = case when p_patch ? 'host_avatar'     then p_patch->>'host_avatar'                else host_avatar end,
    guest_name      = case when p_patch ? 'guest_name'      then p_patch->>'guest_name'                 else guest_name end,
    guest_avatar    = case when p_patch ? 'guest_avatar'    then p_patch->>'guest_avatar'               else guest_avatar end,
    host_ready      = case when p_patch ? 'host_ready'      then (p_patch->>'host_ready')::boolean      else host_ready end,
    guest_ready     = case when p_patch ? 'guest_ready'     then (p_patch->>'guest_ready')::boolean     else guest_ready end,
    status          = case when p_patch ? 'status'          then p_patch->>'status'                     else status end,
    state           = case when p_patch ? 'state'           then p_patch->'state'                       else state end,
    clocks          = case when p_patch ? 'clocks'          then
                        (case when jsonb_typeof(p_patch->'clocks') = 'null' then null
                              else array(select jsonb_array_elements_text(p_patch->'clocks')::integer) end)
                      else clocks end,
    turn_started_at = case when p_patch ? 'turn_started_at' then (p_patch->>'turn_started_at')::timestamptz else turn_started_at end,
    rematch_host    = case when p_patch ? 'rematch_host'    then (p_patch->>'rematch_host')::boolean    else rematch_host end,
    rematch_guest   = case when p_patch ? 'rematch_guest'   then (p_patch->>'rematch_guest')::boolean   else rematch_guest end,
    version         = version + 1,
    updated_at      = now()
  where id = p_room
  returning * into r;
  return r;
end $$;

revoke all on function public.tq_commit(uuid, integer, jsonb, uuid, smallint, smallint, uuid) from public, anon, authenticated;
revoke all on function public.tq_rate_check(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.tq_commit(uuid, integer, jsonb, uuid, smallint, smallint, uuid) to service_role;
grant execute on function public.tq_rate_check(uuid, text, integer, integer) to service_role;

-- Ескі бөлмелерді тазалау (pg_cron қосылған болса, күн сайын шақыруға болады)
create or replace function public.tq_cleanup()
returns void language sql security definer set search_path = public as $$
  delete from public.rooms where updated_at < now() - interval '7 days';
$$;
revoke all on function public.tq_cleanup() from public, anon, authenticated;
