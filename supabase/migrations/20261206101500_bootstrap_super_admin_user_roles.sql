-- Bootstrap super_admin roles in public.user_roles for the verified PIXTEL Super Admin accounts
insert into public.user_roles (user_id, role, updated_at)
select p.id, 'super_admin', now()
from public.profiles p
where lower(p.username) in ('trunglegit', 'lukhachyaros', 'chu0n6', 'chu0n6-iot')
on conflict (user_id) do update
  set role = 'super_admin',
      updated_at = now();
