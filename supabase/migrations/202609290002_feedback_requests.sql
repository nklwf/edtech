begin;

create table public.feedback_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (request_type in ('subject', 'paper', 'feature', 'general', 'other')),
  subject text check (subject is null or subject in ('physics', 'chemistry', 'biology', 'mathematics', 'additional_mathematics', 'other')),
  paper text check (paper is null or paper in ('paper_1', 'paper_2', 'other')),
  details text check (details is null or length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'planned', 'done', 'dismissed')),
  created_at timestamptz not null default now(),
  check (subject is null or request_type in ('subject', 'paper')),
  check (paper is null or request_type = 'paper')
);

create index feedback_requests_status_created on public.feedback_requests(status, created_at desc);
create index feedback_requests_user_created on public.feedback_requests(user_id, created_at desc);

alter table public.feedback_requests enable row level security;
create policy feedback_requests_read_own on public.feedback_requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy feedback_requests_insert_own on public.feedback_requests
  for insert to authenticated with check (user_id = (select auth.uid()) and status = 'open');

-- Submissions go through the RPC below so clients cannot choose user_id or status.
revoke all on public.feedback_requests from anon, authenticated;
grant select on public.feedback_requests to authenticated;

create function public.submit_feedback_request(
  p_request_type text,
  p_subject text,
  p_paper text,
  p_details text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  feedback_id uuid;
  clean_details text := nullif(btrim(p_details), '');
begin
  if owner_id is null then
    raise exception 'Sign in before sending feedback' using errcode = '42501';
  end if;
  if p_request_type is null or p_request_type not in ('subject', 'paper', 'feature', 'general', 'other')
    or (p_subject is not null and p_subject not in ('physics', 'chemistry', 'biology', 'mathematics', 'additional_mathematics', 'other'))
    or (p_paper is not null and p_paper not in ('paper_1', 'paper_2', 'other'))
    or (p_subject is not null and p_request_type not in ('subject', 'paper'))
    or (p_paper is not null and p_request_type <> 'paper')
    or (clean_details is not null and length(clean_details) > 1000) then
    raise exception 'Invalid feedback request' using errcode = '22023';
  end if;

  if (select count(*) from public.feedback_requests where user_id = owner_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many feedback submissions. Please try again later.' using errcode = 'P0001';
  end if;

  insert into public.feedback_requests(user_id, request_type, subject, paper, details)
  values(owner_id, p_request_type, p_subject, p_paper, clean_details)
  returning id into feedback_id;
  return feedback_id;
end;
$$;

revoke all on function public.submit_feedback_request(text, text, text, text) from public, anon;
grant execute on function public.submit_feedback_request(text, text, text, text) to authenticated;

commit;
