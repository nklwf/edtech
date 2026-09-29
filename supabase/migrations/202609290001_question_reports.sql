begin;

create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null check (length(question_id) between 1 and 200),
  session_id text check (session_id is null or length(session_id) between 1 and 200),
  context text not null check (context in ('practice', 'mock')),
  report_type text not null check (report_type in ('wrong_answer', 'wrong_taxonomy', 'wrong_explanation', 'question_or_image', 'typo_or_formatting', 'other')),
  details text check (details is null or length(details) <= 1000),
  question_context jsonb not null check (jsonb_typeof(question_context) = 'object'),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((status in ('open', 'reviewing') and reviewed_at is null) or status in ('resolved', 'dismissed'))
);

create index question_reports_status_created on public.question_reports(status, created_at desc);
create index question_reports_user_created on public.question_reports(user_id, created_at desc);
create unique index question_reports_one_open_kind
  on public.question_reports(user_id, question_id, report_type)
  where status in ('open', 'reviewing');

alter table public.question_reports enable row level security;
create policy question_reports_read_own on public.question_reports
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.question_reports from anon, authenticated;
grant select on public.question_reports to authenticated;

create function public.submit_question_report(
  p_question_id text,
  p_session_id text,
  p_context text,
  p_report_type text,
  p_details text,
  p_question_context jsonb
) returns table(report_id uuid, duplicate boolean)
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  existing_id uuid;
  clean_details text := nullif(btrim(p_details), '');
begin
  if owner_id is null then
    raise exception 'Sign in or start a session before reporting a question' using errcode = '42501';
  end if;
  if p_question_id is null or length(p_question_id) not between 1 and 200
    or (p_session_id is not null and length(p_session_id) not between 1 and 200)
    or p_context is null or p_context not in ('practice', 'mock')
    or p_report_type is null or p_report_type not in ('wrong_answer', 'wrong_taxonomy', 'wrong_explanation', 'question_or_image', 'typo_or_formatting', 'other')
    or (clean_details is not null and length(clean_details) > 1000)
    or jsonb_typeof(p_question_context) is distinct from 'object'
    or pg_column_size(p_question_context) > 32768 then
    raise exception 'Invalid question report' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || ':' || p_question_id || ':' || p_report_type, 0));
  select id into existing_id from public.question_reports
    where user_id = owner_id and question_id = p_question_id and report_type = p_report_type
      and status in ('open', 'reviewing')
    limit 1;
  if found then
    return query select existing_id, true;
    return;
  end if;

  if (select count(*) from public.question_reports where user_id = owner_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many reports submitted. Please try again later.' using errcode = 'P0001';
  end if;

  insert into public.question_reports(user_id, question_id, session_id, context, report_type, details, question_context)
  values(owner_id, p_question_id, p_session_id, p_context, p_report_type, clean_details, p_question_context)
  returning id into existing_id;
  return query select existing_id, false;
end;
$$;

revoke all on function public.submit_question_report(text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.submit_question_report(text, text, text, text, text, jsonb) to authenticated;

commit;
