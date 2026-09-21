begin;

alter table public.analyses
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.analyses
  alter column user_id set default auth.uid();

create index if not exists analyses_user_created_at_idx
  on public.analyses (user_id, created_at desc);

alter table public.analyses enable row level security;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'analyses'
  loop
    execute format(
      'drop policy if exists %I on public.analyses',
      existing_policy.policyname
    );
  end loop;
end
$$;

revoke all on table public.analyses from anon;
grant select, insert, delete on table public.analyses to authenticated;

create policy "Users read own analyses"
  on public.analyses
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users insert own analyses"
  on public.analyses
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users delete own analyses"
  on public.analyses
  for delete
  to authenticated
  using (auth.uid() = user_id);

commit;
