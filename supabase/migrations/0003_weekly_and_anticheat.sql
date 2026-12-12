-- 0003: ترتيب أسبوعي للمدن + أدوات الحماية من الغش
-- آمن للتكرار ولا يحذف أي بيانات. نفّذه كاملاً في Supabase → SQL Editor.

-- ---------- (0003) ترتيب أسبوعي + حماية من الغش ----------
alter table public.players    add column if not exists is_cheater boolean not null default false;  -- مستبعد من كل الترتيب والمجاميع
alter table public.hit_batches add column if not exists hits      int;
alter table public.hit_batches add column if not exists player_id uuid;

create table if not exists public.city_weekly (
  week_start date   not null,                          -- بداية الأسبوع (الاثنين 00:00 UTC)
  city_id    text   not null references public.cities(id) on delete cascade,
  hits       bigint not null default 0,
  primary key (week_start, city_id)
);
alter table public.city_weekly enable row level security;
drop policy if exists "read city weekly" on public.city_weekly;
create policy "read city weekly" on public.city_weekly for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.city_weekly from anon, authenticated;
grant select on public.city_weekly to anon, authenticated;

-- ---------- تسجيل دفعة ضربات (محدّثة) ----------
create or replace function public.record_hits(
  p_player    uuid,
  p_character text,
  p_hits      int,
  p_teeth     int,
  p_curses    int,
  p_batch     uuid,
  p_damage    jsonb default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_player public.players%rowtype;
  v_tokens numeric;
  v_last   timestamptz;
  c_burst  constant numeric := 600;  -- أقصى رصيد
  c_rate   constant numeric := 15;   -- ضربة في الثانية
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  if p_hits is null or p_teeth is null or p_curses is null or p_batch is null
     or p_hits not between 1 and 300
     or p_teeth not between 0 and least(p_hits * 3, 32)
     or p_curses not between 0 and p_hits / 10 then
    raise exception 'invalid_batch';
  end if;
  if not exists (select 1 from public.characters where id = p_character and is_active) then
    raise exception 'invalid_character';
  end if;

  select * into v_player from public.players where id = p_player and owner = v_uid for update;
  if not found then raise exception 'unknown_player'; end if;

  insert into public.hit_batches (owner, batch_id, hits, player_id) values (v_uid, p_batch, p_hits, p_player) on conflict do nothing;
  if not found then return; end if;  -- دفعة مكررة: تم احتسابها سابقاً

  insert into public.rate_limits (owner, tokens) values (v_uid, c_burst) on conflict (owner) do nothing;
  select tokens, updated_at into v_tokens, v_last from public.rate_limits where owner = v_uid for update;
  v_tokens := least(c_burst, v_tokens + extract(epoch from (clock_timestamp() - v_last)) * c_rate);
  if v_tokens < p_hits then raise exception 'rate_limited'; end if;
  update public.rate_limits set tokens = v_tokens - p_hits, updated_at = clock_timestamp() where owner = v_uid;

  update public.players
     set hits = hits + p_hits, teeth = teeth + p_teeth, curses = curses + p_curses, updated_at = now()
   where id = p_player;

  -- الغشّاش المستبعد (is_cheater): تبقى بياناته الشخصية فقط، ولا تدخل المدن ولا الأسبوع ولا إحصائيات الشخصيات
  if not v_player.is_cheater then
    insert into public.city_stats as s (city_id, hits, teeth, curses, players)
    values (v_player.city_id, p_hits, p_teeth, p_curses, 1)
    on conflict (city_id) do update set
      hits = s.hits + excluded.hits, teeth = s.teeth + excluded.teeth, curses = s.curses + excluded.curses,
      players = s.players + (case when v_player.hits = 0 then 1 else 0 end),
      updated_at = now();

    insert into public.character_stats as s (character_id, hits, teeth, curses)
    values (p_character, p_hits, p_teeth, p_curses)
    on conflict (character_id) do update set
      hits = s.hits + excluded.hits, teeth = s.teeth + excluded.teeth, curses = s.curses + excluded.curses;

    insert into public.city_weekly as w (week_start, city_id, hits)
    values (date_trunc('week', now())::date, v_player.city_id, p_hits)
    on conflict (week_start, city_id) do update set hits = w.hits + excluded.hits;
  end if;

  if p_damage is not null and jsonb_typeof(p_damage) = 'object' and octet_length(p_damage::text) <= 4096 then
    insert into public.damage_states (player_id, character_id, state) values (p_player, p_character, p_damage)
    on conflict (player_id, character_id) do update set state = excluded.state, updated_at = now();
  end if;

  delete from public.hit_batches where owner = v_uid and created_at < now() - interval '7 days';
  if random() < 0.02 then  -- تنظيف أسابيع قديمة (نحتفظ بـ 12 أسبوعاً)
    delete from public.city_weekly where week_start < date_trunc('week', now())::date - 84;
  end if;
end $$;

-- ---------- لوحة الإحصائيات (محدّثة) ----------
create or replace function public.get_dashboard(p_player uuid default null)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'totals', (
      select jsonb_build_object(
        'hits',    coalesce(sum(hits), 0),
        'teeth',   coalesce(sum(teeth), 0),
        'curses',  coalesce(sum(curses), 0),
        'players', coalesce(sum(players), 0))
      from public.city_stats),
    'cities', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'flag', c.flag, 'hits', coalesce(s.hits, 0))
             order by coalesce(s.hits, 0) desc, c.sort), '[]'::jsonb)
      from public.cities c left join public.city_stats s on s.city_id = c.id
      where c.is_active),
    'weekly', jsonb_build_object(
      'week_start', date_trunc('week', now())::date,
      'cities', (
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'flag', c.flag, 'hits', coalesce(w.hits, 0))
               order by coalesce(w.hits, 0) desc, c.sort), '[]'::jsonb)
        from public.cities c
        left join public.city_weekly w on w.city_id = c.id and w.week_start = date_trunc('week', now())::date
        where c.is_active)),
    'characters', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name,
             'hits', coalesce(s.hits, 0), 'teeth', coalesce(s.teeth, 0), 'curses', coalesce(s.curses, 0)) order by c.sort), '[]'::jsonb)
      from public.characters c left join public.character_stats s on s.character_id = c.id
      where c.is_active),
    'players', (
      select coalesce(jsonb_agg(row_to_json(t) order by t.hits desc), '[]'::jsonb)
      from (
        select p.id, p.name, p.city_id as city, p.hits, p.teeth
        from public.players p
        where p.hits > 0 and not p.is_hidden and not p.is_cheater
        order by p.hits desc, p.created_at
        limit 50) t),
    'me', (
      select jsonb_build_object('hits', p.hits, 'teeth', p.teeth, 'curses', p.curses,
             'rank', (select count(*) + 1 from public.players o where o.hits > p.hits and not o.is_hidden and not o.is_cheater))
      from public.players p
      where p.id = p_player and p.owner = (select auth.uid()))
  );
$$;

-- ---------- (0003) أدوات المشرف: تُنفَّذ من SQL Editor فقط ----------
-- حسابات ضرباتها أكثر من 18,000 في ساعة واحدة (متوسط +5 ضربات/ثانية طوال ساعة كاملة)
create or replace view public.suspicious_players as
select p.id as player_id, p.name, p.city_id, p.is_cheater,
       date_trunc('hour', b.created_at) as hour,
       sum(b.hits)                      as hits_in_hour,
       round(sum(b.hits) / 3600.0, 1)   as avg_hits_per_sec
from public.hit_batches b
join public.players p on p.id = b.player_id
group by p.id, p.name, p.city_id, p.is_cheater, date_trunc('hour', b.created_at)
having sum(b.hits) > 18000
order by hits_in_hour desc;
revoke all on public.suspicious_players from public, anon, authenticated;

-- استبعاد لاعب غشّاش: select public.admin_flag_cheater('<player_id>');
-- يخفيه من الترتيب، ويطرح ضرباته من المدينة (والأسبوع الحالي)، ولا تُحتسب ضرباته القادمة في المدن
create or replace function public.admin_flag_cheater(p_player uuid)
returns text
language plpgsql set search_path = ''
as $$
declare
  v public.players%rowtype;
  w bigint;
begin
  select * into v from public.players where id = p_player for update;
  if not found then return 'unknown_player'; end if;
  if v.is_cheater then return 'already_flagged'; end if;
  update public.players set is_cheater = true where id = p_player;
  update public.city_stats
     set hits = greatest(0, hits - v.hits), teeth = greatest(0, teeth - v.teeth),
         curses = greatest(0, curses - v.curses), players = greatest(0, players - 1)
   where city_id = v.city_id;
  select coalesce(sum(hits), 0) into w from public.hit_batches
   where player_id = p_player and created_at >= date_trunc('week', now());
  update public.city_weekly set hits = greatest(0, hits - w)
   where week_start = date_trunc('week', now())::date and city_id = v.city_id;
  return 'flagged';
end $$;
revoke all on function public.admin_flag_cheater(uuid) from public, anon, authenticated;
