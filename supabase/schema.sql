-- SONG GIỚI: dán toàn bộ tệp này vào Supabase > SQL Editor rồi bấm Run.
-- Chạy lại nhiều lần cũng không sao.
--
-- Trình duyệt không được đọc bảng trực tiếp. Mọi thứ đi qua các hàm bên dưới,
-- và chúng chỉ trả thế giới của đối thủ khi đã tới lúc được xem.

create table if not exists public.songgioi_rooms (
  code        text primary key,
  seed        integer     not null,
  round       integer     not null default 1,
  phase       text        not null default 'lobby',
  elapsed_ms  bigint      not null default 0,
  last_tick   timestamptz not null default clock_timestamp(),
  running     boolean     not null default false,
  result      smallint,
  token1      uuid        not null,
  name1       text        not null,
  seen1       timestamptz not null default clock_timestamp(),
  here1       boolean     not null default true,
  build1      jsonb,
  posts1      jsonb,
  ready1      boolean     not null default false,
  token2      uuid,
  name2       text,
  seen2       timestamptz,
  here2       boolean     not null default false,
  build2      jsonb,
  posts2      jsonb,
  ready2      boolean     not null default false,
  updated_at  timestamptz not null default clock_timestamp()
);

alter table public.songgioi_rooms enable row level security;
revoke all on public.songgioi_rooms from anon, authenticated;

-- Một người được coi là đang có mặt nếu tab đang mở và vừa báo về trong 8 giây.
create or replace function public.sg_present(p_here boolean, p_seen timestamptz)
returns boolean language sql volatile set search_path = '' as $$
  select coalesce(p_here, false) and p_seen > clock_timestamp() - interval '8 seconds'
$$;

create or replace function public.sg_view(r public.songgioi_rooms, p_slot integer, p_full boolean)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v jsonb;
  foe_seen timestamptz := case when p_slot = 1 then r.seen2 else r.seen1 end;
  h1 boolean := public.sg_present(r.here1, r.seen1);
  h2 boolean := public.sg_present(r.here2, r.seen2);
begin
  v := jsonb_build_object(
    'code', r.code, 'seed', r.seed, 'round', r.round, 'phase', r.phase,
    'elapsed', r.elapsed_ms, 'running', r.running, 'slot', p_slot, 'result', r.result,
    'names', jsonb_build_array(r.name1, r.name2),
    'here', jsonb_build_array(h1, h2),
    'ready', jsonb_build_array(r.ready1, r.ready2),
    'away', case when (p_slot = 1 and h2) or (p_slot = 2 and h1) then 0
                 else coalesce(floor(extract(epoch from (clock_timestamp() - foe_seen)) * 1000), 0) end
  );
  if p_full then
    v := v || jsonb_build_object(
      'mine', jsonb_build_object(
        'build', case when p_slot = 1 then r.build1 else r.build2 end,
        'posts', case when p_slot = 1 then r.posts1 else r.posts2 end),
      'foe', jsonb_build_object(
        'build', case when r.phase in ('prep', 'battle', 'done')
                      then case when p_slot = 1 then r.build2 else r.build1 end end,
        'posts', case when r.phase in ('battle', 'done')
                      then case when p_slot = 1 then r.posts2 else r.posts1 end end));
  end if;
  return v;
end $$;

create or replace function public.sg_create(p_name text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ';
  c text;
  t uuid := gen_random_uuid();
  tries integer := 0;
begin
  delete from public.songgioi_rooms where updated_at < clock_timestamp() - interval '7 days';
  loop
    c := '';
    for i in 1..5 loop
      c := c || substr(abc, 1 + floor(random() * length(abc))::integer, 1);
    end loop;
    begin
      insert into public.songgioi_rooms (code, seed, token1, name1)
      values (c, floor(random() * 2147483647)::integer, t, coalesce(nullif(left(trim(p_name), 16), ''), 'Thần 1'));
      return jsonb_build_object('code', c, 'token', t, 'slot', 1);
    exception when unique_violation then
      tries := tries + 1;
      if tries > 20 then raise; end if;
    end;
  end loop;
end $$;

create or replace function public.sg_join(p_code text, p_name text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.songgioi_rooms;
  t uuid := gen_random_uuid();
begin
  select * into r from public.songgioi_rooms where code = upper(trim(p_code)) for update;
  if not found or r.phase = 'cancelled' then return jsonb_build_object('error', 'notfound'); end if;
  if r.token2 is not null then return jsonb_build_object('error', 'full'); end if;
  update public.songgioi_rooms
     set token2 = t, name2 = coalesce(nullif(left(trim(p_name), 16), ''), 'Thần 2'),
         seen2 = clock_timestamp(), here2 = true, updated_at = clock_timestamp()
   where code = r.code;
  return jsonb_build_object('code', r.code, 'token', t, 'slot', 2);
end $$;

-- Mỗi máy gọi hàm này khoảng 1,5 giây một lần. Đồng hồ chỉ chạy khi cả hai cùng có mặt.
create or replace function public.sg_beat(p_code text, p_token uuid, p_here boolean, p_full boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.songgioi_rooms;
  s integer;
  now_ timestamptz := clock_timestamp();
  both_ boolean;
begin
  select * into r from public.songgioi_rooms where code = p_code for update;
  if not found then return jsonb_build_object('error', 'notfound'); end if;
  s := case when r.token1 = p_token then 1 when r.token2 = p_token then 2 else 0 end;
  if s = 0 then return jsonb_build_object('error', 'notfound'); end if;

  if s = 1 then
    r.here1 := p_here; r.seen1 := now_;
  else
    r.here2 := p_here; r.seen2 := now_;
  end if;
  both_ := public.sg_present(r.here1, r.seen1) and public.sg_present(r.here2, r.seen2);

  if r.phase = 'lobby' and both_ then
    r.phase := 'build'; r.elapsed_ms := 0;
  elsif r.running and both_ and r.phase in ('build', 'prep', 'battle') then
    r.elapsed_ms := r.elapsed_ms + least(4000, floor(extract(epoch from (now_ - r.last_tick)) * 1000))::bigint;
  end if;
  r.running := both_;

  update public.songgioi_rooms
     set here1 = r.here1, seen1 = r.seen1, here2 = r.here2, seen2 = r.seen2,
         phase = r.phase, elapsed_ms = r.elapsed_ms, running = r.running, last_tick = now_, updated_at = now_
   where code = r.code;
  return public.sg_view(r, s, p_full);
end $$;

create or replace function public.sg_save(
  p_code text, p_token uuid, p_round integer, p_phase text, p_build jsonb, p_posts jsonb, p_ready boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.songgioi_rooms;
  s integer;
begin
  if length(coalesce(p_build::text, '')) > 30000 or length(coalesce(p_posts::text, '')) > 4000 then
    return jsonb_build_object('error', 'toobig');
  end if;
  select * into r from public.songgioi_rooms where code = p_code for update;
  if not found then return jsonb_build_object('error', 'notfound'); end if;
  s := case when r.token1 = p_token then 1 when r.token2 = p_token then 2 else 0 end;
  if s = 0 then return jsonb_build_object('error', 'notfound'); end if;

  if r.phase = p_phase and r.round = p_round and not (case when s = 1 then r.ready1 else r.ready2 end) then
    if s = 1 then
      if p_phase = 'build' then r.build1 := coalesce(p_build, r.build1); end if;
      if p_phase = 'prep' then r.posts1 := coalesce(p_posts, r.posts1); end if;
      r.ready1 := p_ready;
    else
      if p_phase = 'build' then r.build2 := coalesce(p_build, r.build2); end if;
      if p_phase = 'prep' then r.posts2 := coalesce(p_posts, r.posts2); end if;
      r.ready2 := p_ready;
    end if;
    if r.ready1 and r.ready2 and r.phase in ('build', 'prep', 'done') then
      if r.phase = 'done' then
        r.round := r.round + 1; r.seed := floor(random() * 2147483647)::integer; r.result := null;
        r.build1 := null; r.build2 := null; r.posts1 := null; r.posts2 := null;
      end if;
      r.phase := case r.phase when 'build' then 'prep' when 'prep' then 'battle' else 'build' end;
      r.ready1 := false; r.ready2 := false; r.elapsed_ms := 0; r.last_tick := clock_timestamp();
    end if;
    update public.songgioi_rooms
       set build1 = r.build1, build2 = r.build2, posts1 = r.posts1, posts2 = r.posts2,
           ready1 = r.ready1, ready2 = r.ready2, phase = r.phase, elapsed_ms = r.elapsed_ms, last_tick = r.last_tick,
           round = r.round, seed = r.seed, result = r.result, updated_at = clock_timestamp()
     where code = r.code;
  end if;
  return public.sg_view(r, s, true);
end $$;

create or replace function public.sg_finish(p_code text, p_token uuid, p_round integer, p_result integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.songgioi_rooms;
  s integer;
begin
  select * into r from public.songgioi_rooms where code = p_code for update;
  if not found then return jsonb_build_object('error', 'notfound'); end if;
  s := case when r.token1 = p_token then 1 when r.token2 = p_token then 2 else 0 end;
  if s = 0 then return jsonb_build_object('error', 'notfound'); end if;
  if r.phase = 'battle' and r.round = p_round then
    r.phase := 'done'; r.result := p_result; r.ready1 := false; r.ready2 := false;
    update public.songgioi_rooms
       set phase = r.phase, result = r.result, ready1 = false, ready2 = false, updated_at = clock_timestamp()
     where code = r.code;
  end if;
  return public.sg_view(r, s, true);
end $$;

-- Hủy ván: chỉ khi chưa có đối thủ, hoặc đối thủ đã vắng mặt từ 30 giây. Không ai thua.
create or replace function public.sg_cancel(p_code text, p_token uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.songgioi_rooms;
  s integer;
  v jsonb;
begin
  select * into r from public.songgioi_rooms where code = p_code for update;
  if not found then return jsonb_build_object('error', 'notfound'); end if;
  s := case when r.token1 = p_token then 1 when r.token2 = p_token then 2 else 0 end;
  if s = 0 then return jsonb_build_object('error', 'notfound'); end if;
  v := public.sg_view(r, s, false);
  if r.phase <> 'lobby' and (v->>'away')::numeric < 30000 then return jsonb_build_object('error', 'present'); end if;
  if r.phase <> 'done' then
    update public.songgioi_rooms set phase = 'cancelled', updated_at = clock_timestamp() where code = r.code;
    r.phase := 'cancelled';
  end if;
  return public.sg_view(r, s, false);
end $$;

revoke all on function public.sg_present(boolean, timestamptz) from public, anon, authenticated;
revoke all on function public.sg_view(public.songgioi_rooms, integer, boolean) from public, anon, authenticated;
revoke all on function public.sg_create(text) from public;
revoke all on function public.sg_join(text, text) from public;
revoke all on function public.sg_beat(text, uuid, boolean, boolean) from public;
revoke all on function public.sg_save(text, uuid, integer, text, jsonb, jsonb, boolean) from public;
revoke all on function public.sg_finish(text, uuid, integer, integer) from public;
revoke all on function public.sg_cancel(text, uuid) from public;
grant execute on function public.sg_create(text) to anon, authenticated;
grant execute on function public.sg_join(text, text) to anon, authenticated;
grant execute on function public.sg_beat(text, uuid, boolean, boolean) to anon, authenticated;
grant execute on function public.sg_save(text, uuid, integer, text, jsonb, jsonb, boolean) to anon, authenticated;
grant execute on function public.sg_finish(text, uuid, integer, integer) to anon, authenticated;
grant execute on function public.sg_cancel(text, uuid) to anon, authenticated;

-- Báo cho Supabase nạp lại danh sách hàm ngay.
notify pgrst, 'reload schema';
