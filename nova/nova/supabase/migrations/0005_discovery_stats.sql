-- Safe aggregate counts for community discovery.
-- Public groups expose their active member count; private group counts are
-- visible only to a member/admin. Invite-only groups follow normal visibility.
create or replace function group_discovery_stats()
returns table(group_id uuid, member_count bigint)
language sql stable security definer set search_path = public as $$
  select g.id,
    case when is_super() or g.privacy = 'public' or has_membership(g.id)
      then (select count(*) from memberships m where m.group_id = g.id and m.status = 'active')
      else null
    end as member_count
  from groups g
  where is_active() and (is_super() or g.privacy <> 'invite' or has_membership(g.id));
$$;
revoke all on function group_discovery_stats() from public, anon;
grant execute on function group_discovery_stats() to authenticated;
