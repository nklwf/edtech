begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.sessions (
  id text primary key check (length(id) between 1 and 200),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_type text not null check (session_type in ('practice', 'mock')),
  completed_at timestamptz not null,
  session_config jsonb,
  mock_metadata jsonb,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (session_config is null or jsonb_typeof(session_config) = 'object'),
  check (mock_metadata is null or jsonb_typeof(mock_metadata) = 'object')
);
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  question_index integer not null check (question_index >= 0),
  question_id text not null check (length(question_id) > 0),
  selected_option text check (selected_option in ('A', 'B', 'C', 'D')),
  correct_option text not null check (correct_option in ('A', 'B', 'C', 'D')),
  is_correct boolean not null,
  chapter_id text not null check (length(chapter_id) > 0),
  chapter text not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  created_at timestamptz not null default now(),
  unique (session_id, question_index),
  foreign key (session_id, user_id) references public.sessions(id, user_id) on delete cascade,
  check (is_correct = coalesce(selected_option = correct_option, false))
);
create index sessions_user_history on public.sessions(user_id, completed_at desc, id);
create index attempts_user_created on public.attempts(user_id, created_at);
-- UNIQUE(session_id, question_index) already supplies the required ordered-session index.

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.attempts enable row level security;
create policy profiles_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy sessions_read on public.sessions for select to authenticated using (user_id = (select auth.uid()));
create policy sessions_insert on public.sessions for insert to authenticated with check (user_id = (select auth.uid()));
create policy attempts_read on public.attempts for select to authenticated using (user_id = (select auth.uid()));
create policy attempts_insert on public.attempts for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid())
  )
);

create function public.touch_profile() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger profiles_updated before update on public.profiles for each row execute function public.touch_profile();

-- No direct client writes to completed history: all writes must be atomic through this RPC.
revoke all on public.profiles, public.sessions, public.attempts from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.sessions, public.attempts to authenticated;

create function public.complete_session(p_user_id uuid, p_session jsonb, p_answers jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  session_key text := p_session->>'id';
  kind text := p_session->>'session_type';
  finished timestamptz := (p_session->>'completed_at')::timestamptz;
  cfg jsonb := p_session->'session_config';
  meta jsonb := nullif(p_session->'mock_metadata', 'null'::jsonb);
  prior public.sessions%rowtype;
  prior_answers jsonb;
  answer_count integer;
begin
  if owner_id is null or p_user_id is distinct from owner_id then
    raise exception 'Session owner does not match authenticated user' using errcode = '42501';
  end if;
  if jsonb_typeof(p_session) is distinct from 'object' or jsonb_typeof(p_answers) is distinct from 'array' then
    raise exception 'Invalid completion payload' using errcode = '22023';
  end if;
  answer_count := jsonb_array_length(p_answers);
  if answer_count < 1 or answer_count > 249 or finished is null or not isfinite(finished)
    or kind is null or kind not in ('practice', 'mock')
    or jsonb_typeof(cfg) is distinct from 'object'
    or (cfg->>'delivered_count')::integer is distinct from answer_count
    or cfg->>'subject' is distinct from 'physics' or cfg->>'paper' is distinct from '1'
    or cfg->>'chapter' is null or cfg->>'difficulty' is null
    or cfg->>'difficulty' not in ('mixed','easy','medium','hard') then
    raise exception 'Invalid session metadata or answer count' using errcode = '22023';
  end if;
  if kind = 'mock' and (answer_count <> 40 or jsonb_typeof(meta) is distinct from 'object'
    or meta->>'mode' is null or meta->>'mode' not in ('timed', 'untimed')
    or meta->>'started_at' is null) then
    raise exception 'A completed mock requires 40 occurrences and mock metadata' using errcode = '22023';
  end if;
  if kind = 'practice' and meta is not null then raise exception 'Unexpected mock metadata' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_answers) a where jsonb_typeof(a) <> 'object') then
    raise exception 'Invalid answer' using errcode = '22023';
  end if;

  -- Serialise the same ID, including simultaneous retries. Hash collisions only cause extra waiting.
  perform pg_advisory_xact_lock(hashtextextended(session_key, 0));
  select * into prior from public.sessions where id = session_key;
  if found then
    if prior.user_id <> owner_id then raise exception 'Session ID unavailable' using errcode = '42501'; end if;
    select jsonb_agg(jsonb_build_object(
      'question_id', question_id, 'selected_option', selected_option, 'correct_option', correct_option,
      'is_correct', is_correct, 'chapter_id', chapter_id, 'chapter', chapter, 'difficulty', difficulty
    ) order by question_index) into prior_answers from public.attempts where session_id = session_key;
    if prior.session_type = kind and prior.completed_at = finished
      and prior.session_config = cfg and prior.mock_metadata is not distinct from meta
      and prior_answers = p_answers then return session_key; end if;
    raise exception 'Conflicting content for completed session ID' using errcode = '23505';
  end if;

  insert into public.sessions(id, user_id, session_type, completed_at, session_config, mock_metadata)
    values(session_key, owner_id, kind, finished, cfg, meta);
  insert into public.attempts(session_id, user_id, question_index, question_id, selected_option,
    correct_option, is_correct, chapter_id, chapter, difficulty)
    select session_key, owner_id, (ordinality - 1)::integer, a->>'question_id', a->>'selected_option',
      a->>'correct_option', (a->>'is_correct')::boolean, a->>'chapter_id', a->>'chapter', a->>'difficulty'
    from jsonb_array_elements(p_answers) with ordinality as items(a, ordinality);
  return session_key;
end;
$$;
revoke all on function public.complete_session(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.complete_session(uuid, jsonb, jsonb) to authenticated;
commit;
