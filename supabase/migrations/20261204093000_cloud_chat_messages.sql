-- Cloud Public/Area/Whisper Chat Messages backed by Edge Function + Supabase Realtime

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  server_id text not null check (char_length(server_id) between 1 and 64),
  map_id text not null check (char_length(map_id) between 1 and 64),
  instance_id text not null default 'cloud-1' check (char_length(instance_id) between 1 and 64),
  channel text not null check (channel in ('world', 'area', 'whisper')),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_name text not null check (char_length(sender_name) between 1 and 32),
  recipient_id uuid references public.profiles (id) on delete cascade,
  recipient_name text,
  body text not null check (char_length(body) between 1 and 240),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_server_channel_created_idx
  on public.chat_messages (server_id, channel, created_at desc);

create index if not exists chat_messages_server_map_created_idx
  on public.chat_messages (server_id, map_id, created_at desc);

create index if not exists chat_messages_sender_created_idx
  on public.chat_messages (sender_id, created_at desc);

create index if not exists chat_messages_recipient_created_idx
  on public.chat_messages (recipient_id, created_at desc)
  where recipient_id is not null;

alter table public.chat_messages enable row level security;

revoke all on public.chat_messages from anon, authenticated;
grant select on public.chat_messages to authenticated;
grant all on public.chat_messages to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chat_messages' and policyname = 'chat_messages_service_role_all'
  ) then
    create policy chat_messages_service_role_all
      on public.chat_messages
      for all
      to service_role
      using (true)
      with check (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chat_messages' and policyname = 'chat_messages_select_authenticated'
  ) then
    create policy chat_messages_select_authenticated
      on public.chat_messages
      for select
      to authenticated
      using (
        (
          channel in ('world', 'area')
          or sender_id = (select auth.uid())
          or recipient_id = (select auth.uid())
        )
        and not exists (
          select 1 from public.player_relationships pr
          where pr.user_id = (select auth.uid())
            and pr.target_user_id = chat_messages.sender_id
            and pr.relation = 'blocked'
        )
      );
  end if;
end
$$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
     ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end
$$;
