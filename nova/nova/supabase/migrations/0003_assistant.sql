-- AI assistant: feature switch and per-user daily limit. Run after 0002.
alter table settings add column bot_enabled boolean not null default true;
grant update (bot_enabled) on settings to authenticated;

create table bot_usage (
  user_id uuid not null references profiles on delete cascade,
  day date not null default current_date,
  used int not null default 1,
  primary key (user_id, day)
);
alter table bot_usage enable row level security;  -- no policies: only use_bot() touches it
revoke all on bot_usage from anon, authenticated;
grant all on bot_usage to service_role;

-- Counts one question and says whether it is allowed.
create function use_bot() returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_active() or not (select bot_enabled from settings) then return false; end if;
  insert into bot_usage (user_id) values (auth.uid())
    on conflict (user_id, day) do update set used = bot_usage.used + 1 where bot_usage.used < 30
    returning used into n;
  return n is not null;
end $$;
revoke execute on function use_bot() from public, anon;
grant execute on function use_bot() to authenticated;
