create table public.gift_codes (
  code text primary key,
  campaign text not null default 'general',
  rewards jsonb not null default '{}'::jsonb,
  max_total_uses integer not null check (max_total_uses > 0),
  used_count integer not null default 0 check (used_count >= 0 and used_count <= max_total_uses),
  min_level smallint not null default 1 check (min_level between 1 and 100),
  min_account_age_hours integer not null default 0 check (min_account_age_hours >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  disabled boolean not null default false,
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint gift_codes_code_normalized check (
    code = upper(btrim(code)) and code ~ '^[A-Z0-9_-]{4,32}$'
  ),
  constraint gift_codes_rewards_object check (jsonb_typeof(rewards) = 'object'),
  constraint gift_codes_valid_window check (
    expires_at is null or starts_at is null or expires_at > starts_at
  )
);

create index gift_codes_campaign_idx
  on public.gift_codes (campaign, created_at desc);

create table public.gift_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  code text not null references public.gift_codes (code) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'redeemed' check (status in ('redeemed', 'delivered', 'revoked')),
  mail_id uuid,
  idempotency_key uuid,
  created_at timestamptz not null default now(),
  constraint gift_code_redemptions_code_user_unique unique (code, user_id)
);

create unique index gift_code_redemptions_user_idem_unique
  on public.gift_code_redemptions (user_id, idempotency_key)
  where idempotency_key is not null;

create index gift_code_redemptions_user_idx
  on public.gift_code_redemptions (user_id, created_at desc);

create index gift_code_redemptions_code_idx
  on public.gift_code_redemptions (code, created_at desc);

create table public.gift_code_audit_logs (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  user_id uuid,
  outcome text not null check (
    outcome in (
      'redeemed',
      'idempotent_replay',
      'invalid_format',
      'not_found',
      'disabled',
      'not_started',
      'expired',
      'exhausted',
      'already_redeemed',
      'level_too_low',
      'account_too_young',
      'rate_limited',
      'invalid_reward',
      'error'
    )
  ),
  reason text not null default '',
  ip_or_key text not null default '',
  created_at timestamptz not null default now()
);

create index gift_code_audit_logs_code_idx
  on public.gift_code_audit_logs (code, created_at desc);

create index gift_code_audit_logs_user_idx
  on public.gift_code_audit_logs (user_id, created_at desc);

alter table public.gift_codes enable row level security;
alter table public.gift_code_redemptions enable row level security;
alter table public.gift_code_audit_logs enable row level security;

revoke all on public.gift_codes, public.gift_code_redemptions, public.gift_code_audit_logs
  from public, anon, authenticated;

grant select, insert, update, delete on public.gift_codes, public.gift_code_redemptions, public.gift_code_audit_logs
  to service_role;

create or replace function public.redeem_gift_code_atomic(
  p_user_id uuid,
  p_code text,
  p_idempotency_key uuid,
  p_ip_or_key text default '',
  p_character_slot smallint default 1,
  p_player_level smallint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_ip_or_key text := left(coalesce(p_ip_or_key, ''), 128);
  v_profile_created_at timestamptz;
  v_prior_redemption public.gift_code_redemptions%rowtype;
  v_prior_code public.gift_codes%rowtype;
  v_code_row public.gift_codes%rowtype;
  v_existing_redemption_id uuid;
  v_save_level integer;
  v_effective_level integer;
  v_account_age_hours double precision;
  v_mail_attachments jsonb;
  v_mail_title text;
  v_mail_body text;
  v_mail_id uuid;
  v_redemption_id uuid;
  v_remaining_uses integer;
begin
  if p_user_id is null then
    return jsonb_build_object(
      'ok', false,
      'statusCode', 401,
      'errorCode', 'UNAUTHORIZED',
      'message', 'Vui lòng đăng nhập để đổi mã quà tặng.'
    );
  end if;

  if p_idempotency_key is null then
    return jsonb_build_object(
      'ok', false,
      'statusCode', 400,
      'errorCode', 'GIFT_CODE_INVALID_INPUT',
      'message', 'Idempotency-Key phải là UUID hợp lệ.'
    );
  end if;

  if p_character_slot not between 1 and 3 then
    return jsonb_build_object(
      'ok', false,
      'statusCode', 400,
      'errorCode', 'GIFT_CODE_INVALID_INPUT',
      'message', 'Ô nhân vật không hợp lệ.'
    );
  end if;

  select created_at
    into v_profile_created_at
    from public.profiles
    where id = p_user_id
    for update;

  if not found then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'error', 'Không tìm thấy hồ sơ người chơi.', v_ip_or_key);
    return jsonb_build_object(
      'ok', false,
      'statusCode', 404,
      'errorCode', 'PROFILE_NOT_FOUND',
      'message', 'Không tìm thấy hồ sơ người chơi.'
    );
  end if;

  select *
    into v_prior_redemption
    from public.gift_code_redemptions
    where user_id = p_user_id and idempotency_key = p_idempotency_key;

  if found then
    if v_prior_redemption.code <> v_code then
      insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
        values (v_code, p_user_id, 'error', 'Idempotency-Key đã được dùng cho mã khác.', v_ip_or_key);
      return jsonb_build_object(
        'ok', false,
        'statusCode', 409,
        'errorCode', 'GIFT_CODE_IDEMPOTENCY_CONFLICT',
        'message', 'Idempotency-Key đã được sử dụng cho một mã quà tặng khác.'
      );
    end if;

    select *
      into v_prior_code
      from public.gift_codes
      where code = v_prior_redemption.code;

    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'idempotent_replay', 'Phản hồi lại giao dịch đổi mã theo Idempotency-Key.', v_ip_or_key);

    return jsonb_build_object(
      'ok', true,
      'statusCode', 200,
      'idempotentReplay', true,
      'code', v_prior_redemption.code,
      'campaign', coalesce(v_prior_code.campaign, 'general'),
      'redemptionId', v_prior_redemption.id,
      'mailId', v_prior_redemption.mail_id,
      'rewards', coalesce(v_prior_code.rewards, '{}'::jsonb),
      'remainingUses', greatest(0, coalesce(v_prior_code.max_total_uses - v_prior_code.used_count, 0)),
      'message', 'Đổi mã quà tặng thành công! Vui lòng kiểm tra Hòm Thư để nhận quà.'
    );
  end if;

  if v_code !~ '^[A-Z0-9_-]{4,32}$' then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'invalid_format', 'Định dạng mã quà tặng không hợp lệ.', v_ip_or_key);
    return jsonb_build_object(
      'ok', false,
      'statusCode', 400,
      'errorCode', 'GIFT_CODE_INVALID_FORMAT',
      'message', 'Mã quà tặng phải dài 4–32 ký tự (chỉ gồm A-Z, 0-9, _ hoặc -).'
    );
  end if;

  select *
    into v_code_row
    from public.gift_codes
    where code = v_code
    for update;

  if not found then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'not_found', 'Mã quà tặng không tồn tại.', v_ip_or_key);
    return jsonb_build_object(
      'ok', false,
      'statusCode', 404,
      'errorCode', 'GIFT_CODE_NOT_FOUND',
      'message', 'Mã quà tặng không tồn tại.'
    );
  end if;

  if v_code_row.disabled then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'disabled', 'Mã quà tặng đã bị vô hiệu hóa.', v_ip_or_key);
    return jsonb_build_object(
      'ok', false,
      'statusCode', 410,
      'errorCode', 'GIFT_CODE_DISABLED',
      'message', 'Mã quà tặng đã bị vô hiệu hóa.'
    );
  end if;

  if v_code_row.starts_at is not null and v_now < v_code_row.starts_at then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'not_started', 'Mã quà tặng chưa đến thời gian mở đổi.', v_ip_or_key);
    return jsonb_build_object(
      'ok', false,
      'statusCode', 400,
      'errorCode', 'GIFT_CODE_NOT_STARTED',
      'message', 'Mã quà tặng chưa đến thời gian mở đổi.'
    );
  end if;

  if v_code_row.expires_at is not null and v_now >= v_code_row.expires_at then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'expired', 'Mã quà tặng đã hết hạn sử dụng.', v_ip_or_key);
    return jsonb_build_object(
      'ok', false,
      'statusCode', 410,
      'errorCode', 'GIFT_CODE_EXPIRED',
      'message', 'Mã quà tặng đã hết hạn sử dụng.'
    );
  end if;

  select id
    into v_existing_redemption_id
    from public.gift_code_redemptions
    where code = v_code and user_id = p_user_id;

  if found then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'already_redeemed', 'Người chơi đã đổi mã quà tặng này trước đó.', v_ip_or_key);
    return jsonb_build_object(
      'ok', false,
      'statusCode', 409,
      'errorCode', 'GIFT_CODE_ALREADY_REDEEMED',
      'message', 'Bạn đã đổi mã quà tặng này rồi.'
    );
  end if;

  if v_code_row.used_count >= v_code_row.max_total_uses then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (v_code, p_user_id, 'exhausted', 'Mã quà tặng đã hết lượt sử dụng.', v_ip_or_key);
    return jsonb_build_object(
      'ok', false,
      'statusCode', 410,
      'errorCode', 'GIFT_CODE_EXHAUSTED',
      'message', 'Mã quà tặng đã hết lượt sử dụng.'
    );
  end if;

  select (save_json -> 'player' ->> 'level')::numeric::integer
    into v_save_level
    from public.player_saves
    where user_id = p_user_id and character_slot = p_character_slot;

  v_effective_level := greatest(1, coalesce(v_save_level, p_player_level, 1));
  if v_effective_level < v_code_row.min_level then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (
        v_code,
        p_user_id,
        'level_too_low',
        format('Cấp nhân vật %s chưa đạt yêu cầu cấp %s.', v_effective_level, v_code_row.min_level),
        v_ip_or_key
      );
    return jsonb_build_object(
      'ok', false,
      'statusCode', 403,
      'errorCode', 'GIFT_CODE_LEVEL_TOO_LOW',
      'message', format('Nhân vật cần đạt cấp %s để đổi mã này (hiện tại cấp %s).', v_code_row.min_level, v_effective_level)
    );
  end if;

  v_account_age_hours := extract(epoch from (v_now - v_profile_created_at)) / 3600.0;
  if v_code_row.min_account_age_hours > 0 and v_account_age_hours < v_code_row.min_account_age_hours then
    insert into public.gift_code_audit_logs (code, user_id, outcome, reason, ip_or_key)
      values (
        v_code,
        p_user_id,
        'account_too_young',
        format(
          'Tuổi tài khoản %sh chưa đạt tối thiểu %sh.',
          round(v_account_age_hours::numeric, 2),
          v_code_row.min_account_age_hours
        ),
        v_ip_or_key
      );
    return jsonb_build_object(
      'ok', false,
      'statusCode', 403,
      'errorCode', 'GIFT_CODE_ACCOUNT_TOO_YOUNG',
      'message', format('Tài khoản cần hoạt động tối thiểu %s giờ để đổi mã này.', v_code_row.min_account_age_hours)
    );
  end if;

  v_mail_attachments := jsonb_strip_nulls(jsonb_build_object(
    'gold', case
      when coalesce((v_code_row.rewards ->> 'gold')::numeric::integer, 0) > 0
      then (v_code_row.rewards ->> 'gold')::numeric::integer
      else null
    end,
    'items', case
      when jsonb_typeof(v_code_row.rewards -> 'items') = 'array'
        and jsonb_array_length(v_code_row.rewards -> 'items') > 0
      then v_code_row.rewards -> 'items'
      else null
    end
  ));

  v_mail_title := case
    when nullif(btrim(v_code_row.campaign), '') is null or lower(btrim(v_code_row.campaign)) = 'general'
    then 'Quà Gift Code: ' || v_code
    else btrim(v_code_row.campaign) || ' · ' || v_code
  end;
  v_mail_body := 'Phần thưởng từ mã quà tặng ' || v_code || '. Vật phẩm chưa nhận sẽ được giữ an toàn trong Hòm Thư.';

  update public.gift_codes
    set used_count = used_count + 1
    where code = v_code;

  v_remaining_uses := greatest(0, v_code_row.max_total_uses - (v_code_row.used_count + 1));

  insert into public.player_mailbox (
    user_id,
    source_kind,
    source_ref,
    title,
    body,
    attachments,
    expires_at
  ) values (
    p_user_id,
    'gift_code',
    v_code,
    v_mail_title,
    v_mail_body,
    v_mail_attachments,
    v_now + interval '30 days'
  )
  returning id into v_mail_id;

  insert into public.gift_code_redemptions (
    code,
    user_id,
    status,
    mail_id,
    idempotency_key
  ) values (
    v_code,
    p_user_id,
    'redeemed',
    v_mail_id,
    p_idempotency_key
  )
  returning id into v_redemption_id;

  insert into public.gift_code_audit_logs (
    code,
    user_id,
    outcome,
    reason,
    ip_or_key
  ) values (
    v_code,
    p_user_id,
    'redeemed',
    'Đổi mã thành công, đã gửi phần thưởng vào Hòm Thư.',
    v_ip_or_key
  );

  return jsonb_build_object(
    'ok', true,
    'statusCode', 200,
    'idempotentReplay', false,
    'code', v_code,
    'campaign', v_code_row.campaign,
    'redemptionId', v_redemption_id,
    'mailId', v_mail_id,
    'rewards', v_mail_attachments,
    'remainingUses', v_remaining_uses,
    'message', 'Đổi mã quà tặng thành công! Vui lòng kiểm tra Hòm Thư để nhận quà.'
  );
end;
$$;

revoke all on function public.redeem_gift_code_atomic(uuid, text, uuid, text, smallint, smallint)
  from public, anon, authenticated;
grant execute on function public.redeem_gift_code_atomic(uuid, text, uuid, text, smallint, smallint)
  to service_role;
