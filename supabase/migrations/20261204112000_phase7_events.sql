create table public.live_events (
  id text primary key,
  title text not null,
  subtitle text not null default '',
  banner_color text not null default '#ff66c4',
  currency_id text not null default 'chroma_petals',
  currency_name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  enabled boolean not null default false,
  definition_json jsonb not null,
  shop_stock_counts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint live_events_id_format check (id ~ '^[a-z0-9][a-z0-9_-]{2,63}$'),
  constraint live_events_window_valid check (ends_at > starts_at),
  constraint live_events_definition_object check (jsonb_typeof(definition_json) = 'object'),
  constraint live_events_stock_object check (jsonb_typeof(shop_stock_counts) = 'object')
);

create index live_events_active_window_idx
  on public.live_events (enabled, starts_at, ends_at);

create table public.player_event_progress (
  event_id text not null references public.live_events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  action_counts jsonb not null default '{}'::jsonb,
  points integer not null default 0 check (points >= 0),
  currency_balance integer not null default 0 check (currency_balance >= 0),
  claimed_task_ids text[] not null default '{}',
  claimed_milestone_ids text[] not null default '{}',
  shop_purchase_counts jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id),
  constraint player_event_progress_actions_object check (jsonb_typeof(action_counts) = 'object'),
  constraint player_event_progress_shop_object check (jsonb_typeof(shop_purchase_counts) = 'object')
);

create index player_event_progress_user_idx
  on public.player_event_progress (user_id, updated_at desc);

create table public.event_idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  operation text not null,
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index event_idempotency_keys_created_idx
  on public.event_idempotency_keys (created_at);

create table public.event_logs (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references public.live_events (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  log_kind text not null check (
    log_kind in (
      'action',
      'claim_task',
      'claim_milestone',
      'buy_shop',
      'rollback_claim',
      'rollback_buy',
      'admin_upsert',
      'admin_toggle'
    )
  ),
  ref_id text not null default '',
  delta integer not null default 0,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index event_logs_event_created_idx
  on public.event_logs (event_id, created_at desc);

create index event_logs_user_created_idx
  on public.event_logs (user_id, created_at desc);

alter table public.live_events enable row level security;
alter table public.player_event_progress enable row level security;
alter table public.event_idempotency_keys enable row level security;
alter table public.event_logs enable row level security;

revoke all on public.live_events, public.player_event_progress, public.event_idempotency_keys, public.event_logs
  from public, anon, authenticated;

create policy "Public can read enabled live events"
  on public.live_events for select
  to anon, authenticated
  using (enabled = true);

create policy "Players can read own event progress"
  on public.player_event_progress for select
  to authenticated
  using (auth.uid() = user_id);

grant select on public.live_events to anon, authenticated;
grant select on public.player_event_progress to authenticated;

grant select, insert, update, delete
  on public.live_events, public.player_event_progress, public.event_idempotency_keys, public.event_logs
  to service_role;

create or replace function public.record_event_action_atomic(
  p_user_id uuid,
  p_action_kind text,
  p_count integer,
  p_source_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  ev_row public.live_events%rowtype;
  prog_row public.player_event_progress%rowtype;
  prev_count integer;
  next_count integer;
  updated_events jsonb := '[]'::jsonb;
begin
  if p_action_kind not in ('kill_enemies', 'defeat_boss', 'mine_resources', 'trigger_reactions', 'complete_coop') then
    raise exception 'event_invalid_action_kind';
  end if;
  if p_count is null or p_count < 1 or p_count > 500 then
    raise exception 'event_invalid_action_count';
  end if;
  if jsonb_typeof(coalesce(p_source_meta, '{}'::jsonb)) <> 'object' then
    raise exception 'event_invalid_source_meta';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  for ev_row in
    select *
      from public.live_events
      where enabled = true
        and starts_at <= now()
        and ends_at >= now()
      order by id asc
  loop
    insert into public.player_event_progress (event_id, user_id)
      values (ev_row.id, p_user_id)
      on conflict (event_id, user_id) do nothing;

    select * into prog_row
      from public.player_event_progress
      where event_id = ev_row.id and user_id = p_user_id
      for update;

    prev_count := coalesce((prog_row.action_counts ->> p_action_kind)::integer, 0);
    next_count := prev_count + p_count;

    update public.player_event_progress
      set action_counts = jsonb_set(prog_row.action_counts, array[p_action_kind], to_jsonb(next_count), true),
          updated_at = now()
      where event_id = ev_row.id and user_id = p_user_id
      returning * into prog_row;

    insert into public.event_logs (event_id, user_id, log_kind, ref_id, delta, meta)
      values (ev_row.id, p_user_id, 'action', p_action_kind, p_count, coalesce(p_source_meta, '{}'::jsonb));

    updated_events := updated_events || jsonb_build_array(
      jsonb_build_object(
        'eventId', prog_row.event_id,
        'actionCounts', prog_row.action_counts,
        'points', prog_row.points,
        'currencyBalance', prog_row.currency_balance
      )
    );
  end loop;

  return updated_events;
end;
$$;

create or replace function public.claim_event_reward_atomic(
  p_user_id uuid,
  p_event_id text,
  p_claim_kind text,
  p_target_id text,
  p_idempotency_key uuid,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prior_req public.event_idempotency_keys%rowtype;
  ev_row public.live_events%rowtype;
  prog_row public.player_event_progress%rowtype;
  task_obj jsonb;
  ms_obj jsonb;
  v_action_kind text;
  v_target_count integer;
  v_current_count integer;
  v_points_required integer;
  v_pts integer := 0;
  v_cur integer := 0;
  v_gold integer := 0;
  v_items jsonb := '[]'::jsonb;
  response_json jsonb;
begin
  if p_claim_kind not in ('task', 'milestone') then
    raise exception 'event_invalid_claim_kind';
  end if;
  if coalesce(p_event_id, '') = '' or coalesce(p_target_id, '') = '' or coalesce(p_request_hash, '') = '' then
    raise exception 'event_invalid_params';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into prior_req
    from public.event_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if prior_req.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return prior_req.response || '{"replayed": true}'::jsonb;
  end if;

  select * into ev_row
    from public.live_events
    where id = p_event_id
    for share;
  if not found then
    raise exception 'event_not_found';
  end if;
  if not ev_row.enabled then
    raise exception 'event_disabled';
  end if;
  if now() < ev_row.starts_at or now() > ev_row.ends_at then
    raise exception 'event_outside_window';
  end if;

  insert into public.player_event_progress (event_id, user_id)
    values (p_event_id, p_user_id)
    on conflict (event_id, user_id) do nothing;

  select * into prog_row
    from public.player_event_progress
    where event_id = p_event_id and user_id = p_user_id
    for update;

  if p_claim_kind = 'task' then
    if p_target_id = any(prog_row.claimed_task_ids) then
      raise exception 'task_already_claimed';
    end if;

    select elem into task_obj
      from jsonb_array_elements(coalesce(ev_row.definition_json -> 'tasks', '[]'::jsonb)) as elem
      where elem ->> 'id' = p_target_id
      limit 1;
    if task_obj is null then
      raise exception 'task_not_found';
    end if;

    v_action_kind := task_obj ->> 'actionKind';
    v_target_count := coalesce((task_obj ->> 'targetCount')::integer, 0);
    v_current_count := coalesce((prog_row.action_counts ->> v_action_kind)::integer, 0);
    if v_current_count < v_target_count then
      raise exception 'task_not_completed';
    end if;

    v_pts := greatest(0, coalesce((task_obj ->> 'rewardPoints')::integer, 0));
    v_cur := greatest(0, coalesce((task_obj ->> 'rewardCurrency')::integer, 0));
    v_gold := greatest(0, coalesce((task_obj ->> 'rewardGold')::integer, 0));
    v_items := coalesce(task_obj -> 'rewardItems', '[]'::jsonb);

    update public.player_event_progress
      set points = prog_row.points + v_pts,
          currency_balance = prog_row.currency_balance + v_cur,
          claimed_task_ids = array_append(prog_row.claimed_task_ids, p_target_id),
          updated_at = now()
      where event_id = p_event_id and user_id = p_user_id
      returning * into prog_row;

    insert into public.event_logs (event_id, user_id, log_kind, ref_id, delta, meta)
      values (
        p_event_id,
        p_user_id,
        'claim_task',
        p_target_id,
        v_cur,
        jsonb_build_object('points', v_pts, 'gold', v_gold, 'items', v_items)
      );
  else
    if p_target_id = any(prog_row.claimed_milestone_ids) then
      raise exception 'milestone_already_claimed';
    end if;

    select elem into ms_obj
      from jsonb_array_elements(coalesce(ev_row.definition_json -> 'milestones', '[]'::jsonb)) as elem
      where elem ->> 'id' = p_target_id
      limit 1;
    if ms_obj is null then
      raise exception 'milestone_not_found';
    end if;

    v_points_required := coalesce((ms_obj ->> 'pointsRequired')::integer, 0);
    if prog_row.points < v_points_required then
      raise exception 'milestone_points_insufficient';
    end if;

    v_cur := greatest(0, coalesce((ms_obj -> 'rewards' ->> 'currency')::integer, 0));
    v_gold := greatest(0, coalesce((ms_obj -> 'rewards' ->> 'gold')::integer, 0));
    v_items := coalesce(ms_obj -> 'rewards' -> 'items', '[]'::jsonb);

    update public.player_event_progress
      set currency_balance = prog_row.currency_balance + v_cur,
          claimed_milestone_ids = array_append(prog_row.claimed_milestone_ids, p_target_id),
          updated_at = now()
      where event_id = p_event_id and user_id = p_user_id
      returning * into prog_row;

    insert into public.event_logs (event_id, user_id, log_kind, ref_id, delta, meta)
      values (
        p_event_id,
        p_user_id,
        'claim_milestone',
        p_target_id,
        v_cur,
        jsonb_build_object('pointsRequired', v_points_required, 'gold', v_gold, 'items', v_items)
      );
  end if;

  response_json := jsonb_build_object(
    'replayed', false,
    'deliveryRecorded', false,
    'delivery', null,
    'eventId', p_event_id,
    'claimKind', p_claim_kind,
    'targetId', p_target_id,
    'grantedPoints', v_pts,
    'grantedCurrency', v_cur,
    'grantedGold', v_gold,
    'grantedItems', v_items,
    'progress', jsonb_build_object(
      'eventId', prog_row.event_id,
      'userId', prog_row.user_id,
      'actionCounts', prog_row.action_counts,
      'points', prog_row.points,
      'currencyBalance', prog_row.currency_balance,
      'claimedTaskIds', to_jsonb(prog_row.claimed_task_ids),
      'claimedMilestoneIds', to_jsonb(prog_row.claimed_milestone_ids),
      'shopPurchaseCounts', prog_row.shop_purchase_counts,
      'updatedAt', prog_row.updated_at
    )
  );

  insert into public.event_idempotency_keys (
    user_id, idempotency_key, operation, request_hash, response
  ) values (
    p_user_id, p_idempotency_key, 'claim_' || p_claim_kind, p_request_hash, response_json
  );

  return response_json;
end;
$$;

create or replace function public.buy_event_shop_atomic(
  p_user_id uuid,
  p_event_id text,
  p_offer_id text,
  p_quantity integer,
  p_player_level integer,
  p_idempotency_key uuid,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prior_req public.event_idempotency_keys%rowtype;
  ev_row public.live_events%rowtype;
  prog_row public.player_event_progress%rowtype;
  offer_obj jsonb;
  v_item_id text;
  v_offer_qty integer;
  v_unit_cost integer;
  v_total_cost integer;
  v_user_limit integer;
  v_global_limit integer;
  v_min_level integer;
  v_user_bought integer;
  v_global_bought integer;
  v_next_stock jsonb;
  response_json jsonb;
begin
  if p_quantity is null or p_quantity < 1 or p_quantity > 99 then
    raise exception 'event_invalid_quantity';
  end if;
  if p_player_level is null or p_player_level < 1 or p_player_level > 100 then
    raise exception 'event_invalid_level';
  end if;
  if coalesce(p_event_id, '') = '' or coalesce(p_offer_id, '') = '' or coalesce(p_request_hash, '') = '' then
    raise exception 'event_invalid_params';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into prior_req
    from public.event_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if prior_req.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return prior_req.response || '{"replayed": true}'::jsonb;
  end if;

  select * into ev_row
    from public.live_events
    where id = p_event_id
    for update;
  if not found then
    raise exception 'event_not_found';
  end if;
  if not ev_row.enabled then
    raise exception 'event_disabled';
  end if;
  if now() < ev_row.starts_at or now() > ev_row.ends_at then
    raise exception 'event_outside_window';
  end if;

  select elem into offer_obj
    from jsonb_array_elements(coalesce(ev_row.definition_json -> 'shopItems', '[]'::jsonb)) as elem
    where elem ->> 'offerId' = p_offer_id
    limit 1;
  if offer_obj is null then
    raise exception 'offer_not_found';
  end if;

  v_min_level := coalesce((offer_obj ->> 'minLevel')::integer, 1);
  if p_player_level < v_min_level then
    raise exception 'offer_min_level';
  end if;

  v_item_id := offer_obj ->> 'itemId';
  v_offer_qty := greatest(1, coalesce((offer_obj ->> 'qty')::integer, 1));
  v_unit_cost := greatest(1, coalesce((offer_obj ->> 'cost')::integer, 1));
  v_user_limit := greatest(1, coalesce((offer_obj ->> 'purchaseLimitPerUser')::integer, 1));
  v_global_limit := (offer_obj ->> 'globalStockLimit')::integer;
  v_total_cost := v_unit_cost * p_quantity;

  insert into public.player_event_progress (event_id, user_id)
    values (p_event_id, p_user_id)
    on conflict (event_id, user_id) do nothing;

  select * into prog_row
    from public.player_event_progress
    where event_id = p_event_id and user_id = p_user_id
    for update;

  v_user_bought := coalesce((prog_row.shop_purchase_counts ->> p_offer_id)::integer, 0);
  if v_user_bought + p_quantity > v_user_limit then
    raise exception 'offer_user_limit_reached';
  end if;

  v_next_stock := ev_row.shop_stock_counts;
  if v_global_limit is not null then
    v_global_bought := coalesce((ev_row.shop_stock_counts ->> p_offer_id)::integer, 0);
    if v_global_bought + p_quantity > v_global_limit then
      raise exception 'offer_out_of_stock';
    end if;
    v_next_stock := jsonb_set(
      ev_row.shop_stock_counts,
      array[p_offer_id],
      to_jsonb(v_global_bought + p_quantity),
      true
    );
    update public.live_events
      set shop_stock_counts = v_next_stock,
          updated_at = now()
      where id = p_event_id
      returning * into ev_row;
  end if;

  if prog_row.currency_balance < v_total_cost then
    raise exception 'insufficient_event_currency';
  end if;

  update public.player_event_progress
    set currency_balance = prog_row.currency_balance - v_total_cost,
        shop_purchase_counts = jsonb_set(
          prog_row.shop_purchase_counts,
          array[p_offer_id],
          to_jsonb(v_user_bought + p_quantity),
          true
        ),
        updated_at = now()
    where event_id = p_event_id and user_id = p_user_id
    returning * into prog_row;

  insert into public.event_logs (event_id, user_id, log_kind, ref_id, delta, meta)
    values (
      p_event_id,
      p_user_id,
      'buy_shop',
      p_offer_id,
      -v_total_cost,
      jsonb_build_object('itemId', v_item_id, 'quantity', p_quantity, 'grantedQty', v_offer_qty * p_quantity)
    );

  response_json := jsonb_build_object(
    'replayed', false,
    'deliveryRecorded', false,
    'delivery', null,
    'eventId', p_event_id,
    'offerId', p_offer_id,
    'itemId', v_item_id,
    'quantityBought', p_quantity,
    'grantedQty', v_offer_qty * p_quantity,
    'costPaid', v_total_cost,
    'globalStockIncremented', (v_global_limit is not null),
    'shopStockCounts', ev_row.shop_stock_counts,
    'progress', jsonb_build_object(
      'eventId', prog_row.event_id,
      'userId', prog_row.user_id,
      'actionCounts', prog_row.action_counts,
      'points', prog_row.points,
      'currencyBalance', prog_row.currency_balance,
      'claimedTaskIds', to_jsonb(prog_row.claimed_task_ids),
      'claimedMilestoneIds', to_jsonb(prog_row.claimed_milestone_ids),
      'shopPurchaseCounts', prog_row.shop_purchase_counts,
      'updatedAt', prog_row.updated_at
    )
  );

  insert into public.event_idempotency_keys (
    user_id, idempotency_key, operation, request_hash, response
  ) values (
    p_user_id, p_idempotency_key, 'buy_shop', p_request_hash, response_json
  );

  return response_json;
end;
$$;

create or replace function public.finalize_event_delivery_atomic(
  p_user_id uuid,
  p_idempotency_key uuid,
  p_delivery jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_resp jsonb;
begin
  if jsonb_typeof(p_delivery) <> 'object' then
    raise exception 'event_invalid_delivery';
  end if;

  update public.event_idempotency_keys
    set response = response || jsonb_build_object('delivery', p_delivery, 'deliveryRecorded', true)
    where user_id = p_user_id and idempotency_key = p_idempotency_key
    returning response into updated_resp;

  if not found then
    raise exception 'idempotency_key_not_found';
  end if;
  return updated_resp;
end;
$$;

create or replace function public.rollback_event_claim_atomic(
  p_user_id uuid,
  p_event_id text,
  p_claim_kind text,
  p_target_id text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prior_req public.event_idempotency_keys%rowtype;
  prog_row public.player_event_progress%rowtype;
  v_pts integer := 0;
  v_cur integer := 0;
begin
  if p_claim_kind not in ('task', 'milestone') then
    raise exception 'event_invalid_claim_kind';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into prior_req
    from public.event_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key
    for update;
  if not found then
    return jsonb_build_object('rolledBack', false);
  end if;
  if coalesce((prior_req.response ->> 'deliveryRecorded')::boolean, false) then
    raise exception 'event_delivery_already_finalized';
  end if;

  select * into prog_row
    from public.player_event_progress
    where event_id = p_event_id and user_id = p_user_id
    for update;

  v_pts := greatest(0, coalesce((prior_req.response ->> 'grantedPoints')::integer, 0));
  v_cur := greatest(0, coalesce((prior_req.response ->> 'grantedCurrency')::integer, 0));

  if found then
    if p_claim_kind = 'task' then
      update public.player_event_progress
        set points = greatest(0, prog_row.points - v_pts),
            currency_balance = greatest(0, prog_row.currency_balance - v_cur),
            claimed_task_ids = array_remove(prog_row.claimed_task_ids, p_target_id),
            updated_at = now()
        where event_id = p_event_id and user_id = p_user_id;
    else
      update public.player_event_progress
        set currency_balance = greatest(0, prog_row.currency_balance - v_cur),
            claimed_milestone_ids = array_remove(prog_row.claimed_milestone_ids, p_target_id),
            updated_at = now()
        where event_id = p_event_id and user_id = p_user_id;
    end if;
  end if;

  delete from public.event_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key;

  insert into public.event_logs (event_id, user_id, log_kind, ref_id, delta, meta)
    values (
      p_event_id,
      p_user_id,
      'rollback_claim',
      p_target_id,
      -v_cur,
      jsonb_build_object('claimKind', p_claim_kind, 'revertedPoints', v_pts)
    );

  return jsonb_build_object('rolledBack', true);
end;
$$;

create or replace function public.rollback_event_shop_buy_atomic(
  p_user_id uuid,
  p_event_id text,
  p_offer_id text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prior_req public.event_idempotency_keys%rowtype;
  ev_row public.live_events%rowtype;
  prog_row public.player_event_progress%rowtype;
  v_cost integer := 0;
  v_qty integer := 1;
  v_global_inc boolean := false;
  v_user_bought integer := 0;
  v_global_bought integer := 0;
begin
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into prior_req
    from public.event_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key
    for update;
  if not found then
    return jsonb_build_object('rolledBack', false);
  end if;
  if coalesce((prior_req.response ->> 'deliveryRecorded')::boolean, false) then
    raise exception 'event_delivery_already_finalized';
  end if;

  v_cost := greatest(0, coalesce((prior_req.response ->> 'costPaid')::integer, 0));
  v_qty := greatest(1, coalesce((prior_req.response ->> 'quantityBought')::integer, 1));
  v_global_inc := coalesce((prior_req.response ->> 'globalStockIncremented')::boolean, false);

  select * into ev_row
    from public.live_events
    where id = p_event_id
    for update;

  if found and v_global_inc then
    v_global_bought := coalesce((ev_row.shop_stock_counts ->> p_offer_id)::integer, 0);
    update public.live_events
      set shop_stock_counts = jsonb_set(
            ev_row.shop_stock_counts,
            array[p_offer_id],
            to_jsonb(greatest(0, v_global_bought - v_qty)),
            true
          ),
          updated_at = now()
      where id = p_event_id;
  end if;

  select * into prog_row
    from public.player_event_progress
    where event_id = p_event_id and user_id = p_user_id
    for update;

  if found then
    v_user_bought := coalesce((prog_row.shop_purchase_counts ->> p_offer_id)::integer, 0);
    update public.player_event_progress
      set currency_balance = prog_row.currency_balance + v_cost,
          shop_purchase_counts = jsonb_set(
            prog_row.shop_purchase_counts,
            array[p_offer_id],
            to_jsonb(greatest(0, v_user_bought - v_qty)),
            true
          ),
          updated_at = now()
      where event_id = p_event_id and user_id = p_user_id;
  end if;

  delete from public.event_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key;

  insert into public.event_logs (event_id, user_id, log_kind, ref_id, delta, meta)
    values (
      p_event_id,
      p_user_id,
      'rollback_buy',
      p_offer_id,
      v_cost,
      jsonb_build_object('revertedQty', v_qty, 'globalStockReverted', v_global_inc)
    );

  return jsonb_build_object('rolledBack', true);
end;
$$;

create or replace function public.cleanup_expired_event_idempotency_keys()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.event_idempotency_keys
    where created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.record_event_action_atomic(uuid, text, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_event_action_atomic(uuid, text, integer, jsonb)
  to service_role;

revoke all on function public.claim_event_reward_atomic(uuid, text, text, text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.claim_event_reward_atomic(uuid, text, text, text, uuid, text)
  to service_role;

revoke all on function public.buy_event_shop_atomic(uuid, text, text, integer, integer, uuid, text)
  from public, anon, authenticated;
grant execute on function public.buy_event_shop_atomic(uuid, text, text, integer, integer, uuid, text)
  to service_role;

revoke all on function public.finalize_event_delivery_atomic(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.finalize_event_delivery_atomic(uuid, uuid, jsonb)
  to service_role;

revoke all on function public.rollback_event_claim_atomic(uuid, text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.rollback_event_claim_atomic(uuid, text, text, text, uuid)
  to service_role;

revoke all on function public.rollback_event_shop_buy_atomic(uuid, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.rollback_event_shop_buy_atomic(uuid, text, text, uuid)
  to service_role;

revoke all on function public.cleanup_expired_event_idempotency_keys()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_event_idempotency_keys()
  to service_role;
