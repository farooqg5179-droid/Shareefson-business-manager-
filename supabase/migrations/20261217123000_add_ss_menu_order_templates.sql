create table if not exists public.ss_menu_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  template_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ss_menu_templates_user_id_idx
  on public.ss_menu_templates(user_id);

alter table public.ss_menu_templates enable row level security;

grant select, insert, update, delete on public.ss_menu_templates to authenticated;

drop policy if exists "Users manage own menu templates" on public.ss_menu_templates;
create policy "Users manage own menu templates"
  on public.ss_menu_templates
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
