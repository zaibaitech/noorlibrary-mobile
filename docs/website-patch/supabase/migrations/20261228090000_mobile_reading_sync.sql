-- Reading places, bookmarks, highlights and notes synced by the Noor Library app.
-- Only adds new objects. Depends on nothing but auth.users.

create sequence public.mobile_sync_rev;

create table public.mobile_reading_progress (
  user_id    uuid not null references auth.users (id) on delete cascade,
  book_id    text not null,
  edition    text not null check (edition in ('en', 'ar')),
  unit_id    text not null default '',
  chapter_id text not null default '',
  percent    real not null default 0 check (percent between 0 and 100),
  fraction   real check (fraction between 0 and 1),
  sample     boolean not null default false,
  updated_at timestamptz not null,
  rev        bigint not null default nextval('public.mobile_sync_rev'),
  primary key (user_id, book_id)
);
create index on public.mobile_reading_progress (user_id, rev);

create table public.mobile_annotations (
  user_id    uuid not null references auth.users (id) on delete cascade,
  book_id    text not null,
  edition    text not null check (edition in ('en', 'ar')),
  kind       text not null check (kind in ('bookmark', 'highlight')),
  unit_id    text not null,
  chapter_id text not null default '',
  label      text not null default '',
  color      text,
  note       text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  -- Set when the reader removed it. The row stays, so that other devices remove it too.
  deleted_at timestamptz,
  rev        bigint not null default nextval('public.mobile_sync_rev'),
  primary key (user_id, book_id, edition, kind, unit_id)
);
create index on public.mobile_annotations (user_id, rev);

-- A reader sees and changes their own rows only.
alter table public.mobile_reading_progress enable row level security;
alter table public.mobile_annotations enable row level security;
create policy "own rows" on public.mobile_reading_progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.mobile_annotations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.mobile_reading_progress, public.mobile_annotations from anon;
grant select, insert, update on public.mobile_reading_progress, public.mobile_annotations to authenticated;
grant usage on sequence public.mobile_sync_rev to authenticated;

-- Last write wins by updated_at. Both functions return the stored rows for everything that was sent, so the app
-- learns at once when another device's version won. The lock keeps `rev` in commit order for each reader; without
-- it a device could read past a row that is still being written and miss it for good.
create function public.mobile_put_progress(p_items jsonb)
returns setof public.mobile_reading_progress
language plpgsql security invoker set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  insert into public.mobile_reading_progress as t
    (user_id, book_id, edition, unit_id, chapter_id, percent, fraction, sample, updated_at)
  select distinct on (i."bookId")
    me, left(i."bookId", 200), i.edition, coalesce(left(i."unitId", 200), ''), coalesce(left(i."chapterId", 200), ''),
    coalesce(least(greatest(i.percent, 0), 100), 0), least(greatest(i.fraction, 0), 1), coalesce(i.sample, false),
    -- A clock that runs ahead must not win for ever.
    least(i."updatedAt", now() + interval '1 minute')
  from jsonb_to_recordset(p_items) as i
    ("bookId" text, edition text, "unitId" text, "chapterId" text, percent real, fraction real, sample boolean, "updatedAt" timestamptz)
  order by i."bookId", i."updatedAt" desc
  on conflict (user_id, book_id) do update set
    edition = excluded.edition, unit_id = excluded.unit_id, chapter_id = excluded.chapter_id, percent = excluded.percent,
    fraction = excluded.fraction, sample = excluded.sample, updated_at = excluded.updated_at, rev = nextval('public.mobile_sync_rev')
  where excluded.updated_at > t.updated_at;

  return query
    select t.* from public.mobile_reading_progress t
    where t.user_id = me and t.book_id in (select left(x ->> 'bookId', 200) from jsonb_array_elements(p_items) x);
end $$;

create function public.mobile_put_annotations(p_items jsonb)
returns setof public.mobile_annotations
language plpgsql security invoker set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  insert into public.mobile_annotations as t
    (user_id, book_id, edition, kind, unit_id, chapter_id, label, color, note, created_at, updated_at, deleted_at)
  select distinct on (i."bookId", i.edition, i.kind, i."unitId")
    me, left(i."bookId", 200), i.edition, i.kind, left(i."unitId", 200), coalesce(left(i."chapterId", 200), ''),
    coalesce(left(i.label, 400), ''), left(i.color, 20), left(i.note, 10000), coalesce(i."createdAt", i."updatedAt"),
    least(i."updatedAt", now() + interval '1 minute'), i."deletedAt"
  from jsonb_to_recordset(p_items) as i
    ("bookId" text, edition text, kind text, "unitId" text, "chapterId" text, label text, color text, note text,
     "createdAt" timestamptz, "updatedAt" timestamptz, "deletedAt" timestamptz)
  order by i."bookId", i.edition, i.kind, i."unitId", i."updatedAt" desc
  on conflict (user_id, book_id, edition, kind, unit_id) do update set
    chapter_id = excluded.chapter_id, label = excluded.label, color = excluded.color, note = excluded.note,
    created_at = excluded.created_at, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
    rev = nextval('public.mobile_sync_rev')
  where excluded.updated_at > t.updated_at;

  return query
    select t.* from public.mobile_annotations t
    where t.user_id = me and (t.book_id, t.edition, t.kind, t.unit_id) in
      (select left(x ->> 'bookId', 200), x ->> 'edition', x ->> 'kind', left(x ->> 'unitId', 200) from jsonb_array_elements(p_items) x);
end $$;

revoke execute on function public.mobile_put_progress(jsonb), public.mobile_put_annotations(jsonb) from public, anon;
grant execute on function public.mobile_put_progress(jsonb), public.mobile_put_annotations(jsonb) to authenticated;
