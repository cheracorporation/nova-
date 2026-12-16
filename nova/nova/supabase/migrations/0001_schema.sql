-- NOVA core schema. Every permission is enforced here with Row Level Security,
-- so a crafted API request gets the same answer as the UI.

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  bio text not null default '' check (char_length(bio) <= 500),
  avatar_url text,
  status text not null default 'active' check (status in ('active','pending','suspended','banned')),
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index one_owner on profiles ((true)) where is_owner;

create table user_emails (
  id uuid primary key references profiles on delete cascade,
  email text not null
);

create table settings (
  id boolean primary key default true check (id),
  registration_open boolean not null default true,
  chat_enabled boolean not null default true,
  dm_enabled boolean not null default true,
  polls_enabled boolean not null default true,
  attachments_enabled boolean not null default true
);
insert into settings default values;

create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '',
  rules text not null default '',
  category text not null default 'General',
  privacy text not null default 'public' check (privacy in ('public','private','invite')),
  logo_url text,
  allow_multiple_thoughts boolean not null default true,
  allow_attachments boolean not null default true,
  allow_member_polls boolean not null default false,
  created_by uuid default auth.uid() references profiles on delete set null,
  created_at timestamptz not null default now()
);

create table memberships (
  group_id uuid not null references groups on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  status text not null default 'active' check (status in ('active','pending','invited')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table topics (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  guidelines text not null default '',
  publish_at timestamptz not null default now(),
  deadline timestamptz,
  created_by uuid default auth.uid() references profiles on delete set null,
  created_at timestamptz not null default now()
);

create table thoughts (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references topics on delete cascade,
  group_id uuid not null references groups on delete cascade,
  author_id uuid not null default auth.uid() references profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 10000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index on thoughts (topic_id, created_at);

create table comments (
  id uuid primary key default gen_random_uuid(),
  thought_id uuid not null references thoughts on delete cascade,
  parent_id uuid,
  author_id uuid not null default auth.uid() references profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  unique (id, thought_id),
  foreign key (parent_id, thought_id) references comments (id, thought_id) on delete cascade
);

create table reactions (
  thought_id uuid not null references thoughts on delete cascade,
  user_id uuid not null default auth.uid() references profiles on delete cascade,
  kind text not null check (kind in ('like','insightful','disagree')),
  primary key (thought_id, user_id)
);

create table saved_topics (
  user_id uuid not null default auth.uid() references profiles on delete cascade,
  topic_id uuid not null references topics on delete cascade,
  primary key (user_id, topic_id)
);

create table attachments (
  id uuid primary key default gen_random_uuid(),
  thought_id uuid not null references thoughts on delete cascade,
  path text not null unique,
  name text not null
);

create table polls (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups on delete cascade,
  question text not null check (char_length(question) between 1 and 300),
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);
create table poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references polls on delete cascade,
  label text not null,
  unique (id, poll_id)
);
create table poll_votes (
  poll_id uuid not null references polls on delete cascade,
  option_id uuid not null,
  user_id uuid not null default auth.uid() references profiles on delete cascade,
  primary key (poll_id, user_id),
  foreign key (option_id, poll_id) references poll_options (id, poll_id) on delete cascade
);

create table announcements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references groups on delete cascade,  -- null means platform-wide
  body text not null check (char_length(body) between 1 and 2000),
  author_id uuid default auth.uid() references profiles on delete set null,
  created_at timestamptz not null default now()
);

create table group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups on delete cascade,
  sender_id uuid not null default auth.uid() references profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on group_messages (group_id, created_at);

create table direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references profiles on delete cascade,
  recipient_id uuid not null references profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);
create index on direct_messages (recipient_id, created_at);
create index on direct_messages (sender_id, created_at);

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles on delete set null,
  reported_user uuid references profiles on delete set null,
  kind text not null check (kind in ('thought','comment','group_message','direct_message')),
  target_id uuid not null,
  group_id uuid references groups on delete cascade,
  snapshot text not null,
  reason text not null check (char_length(reason) between 1 and 500),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers
create function is_active() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and status = 'active') $$;

create function is_super() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and status = 'active' and is_owner) $$;

create function is_member(g uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_super() or (is_active() and exists(
     select 1 from memberships where group_id = g and user_id = auth.uid() and status = 'active')) $$;

create function is_admin(g uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_super() or (is_active() and exists(
     select 1 from memberships where group_id = g and user_id = auth.uid() and status = 'active' and role = 'admin')) $$;

create function has_membership(g uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from memberships where group_id = g and user_id = auth.uid()) $$;

create function can_see_topic(t uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from topics where id = t and is_member(group_id) and (publish_at <= now() or is_admin(group_id))) $$;

create function can_post(t uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from topics where id = t and is_member(group_id) and publish_at <= now()
                 and (deadline is null or deadline > now())) $$;

create function can_see_thought(th uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from thoughts where id = th and can_see_topic(topic_id)) $$;

create function thought_group(th uuid) returns uuid language sql stable security definer set search_path = public as
$$ select group_id from thoughts where id = th $$;

create function can_dm(other uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_active()
   and (select dm_enabled from settings)
   and exists(select 1 from profiles where id = other and status = 'active')
   and (is_super()
     or exists(select 1 from memberships a join memberships b using (group_id)
               where a.user_id = auth.uid() and b.user_id = other and a.status = 'active' and b.status = 'active')
     or exists(select 1 from direct_messages where sender_id = other and recipient_id = auth.uid())) $$;

-- ---------------------------------------------------------------- triggers
create function on_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, avatar_url, status) values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1), 'Member'), 80),
    new.raw_user_meta_data->>'avatar_url',
    case when (select registration_open from settings) then 'active' else 'pending' end);
  insert into user_emails values (new.id, lower(coalesce(new.email,'')));
  return new;
end $$;
create trigger on_auth_user after insert on auth.users for each row execute function on_new_user();

create function before_thought() returns trigger language plpgsql security definer set search_path = public as $$
begin
  select group_id into new.group_id from topics where id = new.topic_id;
  new.pinned := false;
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext(new.topic_id::text || new.author_id::text));
  if not (select allow_multiple_thoughts from groups where id = new.group_id)
     and exists(select 1 from thoughts where topic_id = new.topic_id and author_id = new.author_id) then
    raise exception 'This group allows one thought per topic';
  end if;
  return new;
end $$;
create trigger before_thought before insert on thoughts for each row execute function before_thought();

create function touch_thought() returns trigger language plpgsql as $$
begin
  if new.body is distinct from old.body then new.updated_at := now(); end if;
  return new;
end $$;
create trigger touch_thought before update on thoughts for each row execute function touch_thought();

create function limit_rate() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  new.created_at := now();
  execute format('select count(*) from %I where sender_id = $1 and created_at > now() - interval ''1 minute''', tg_table_name)
    into n using new.sender_id;
  if n >= 30 then raise exception 'You are sending messages too quickly'; end if;
  return new;
end $$;
create trigger rate_group before insert on group_messages for each row execute function limit_rate();
create trigger rate_direct before insert on direct_messages for each row execute function limit_rate();

create function audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (actor_id, action, detail) values (
    auth.uid(), lower(tg_op) || ' ' || tg_table_name,
    case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end);
  return null;
end $$;
create trigger a_groups after insert or update or delete on groups for each row execute function audit();
create trigger a_members after insert or update or delete on memberships for each row execute function audit();
create trigger a_settings after update on settings for each row execute function audit();
create trigger a_status after update of status, is_owner on profiles for each row execute function audit();
create trigger a_topics after insert or delete on topics for each row execute function audit();
create trigger a_thoughts after delete on thoughts for each row execute function audit();

-- ---------------------------------------------------------------- actions (RPC)
create function join_group(g uuid) returns text language plpgsql security definer set search_path = public as $$
declare p text; s text; result text;
begin
  if not is_active() then raise exception 'Account not active'; end if;
  select privacy into p from groups where id = g;
  if p is null then raise exception 'Group not found'; end if;
  select status into s from memberships where group_id = g and user_id = auth.uid();
  if s = 'active' then return s; end if;
  if s = 'invited' or p = 'public' then result := 'active';
  elsif p = 'private' then result := 'pending';
  else raise exception 'This group is invite-only';
  end if;
  insert into memberships (group_id, user_id, status) values (g, auth.uid(), result)
    on conflict (group_id, user_id) do update set status = excluded.status;
  return result;
end $$;

create function leave_group(g uuid) returns void language sql security definer set search_path = public as
$$ delete from memberships where group_id = g and user_id = auth.uid() and is_active() $$;

create function review_request(g uuid, u uuid, approve boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(g) then raise exception 'Not allowed'; end if;
  if approve then update memberships set status = 'active' where group_id = g and user_id = u and status = 'pending';
  else delete from memberships where group_id = g and user_id = u and status = 'pending';
  end if;
end $$;

-- Silent when the email is unknown, so it cannot be used to discover who has an account.
create function invite_member(g uuid, mail text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if not is_admin(g) then raise exception 'Not allowed'; end if;
  select id into u from user_emails where email = lower(trim(mail)) limit 1;
  if u is null then return; end if;
  insert into memberships (group_id, user_id, status) values (g, u, 'invited')
    on conflict (group_id, user_id) do update set status = 'active' where memberships.status = 'pending';
end $$;

create function remove_member(g uuid, u uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(g) then raise exception 'Not allowed'; end if;
  if not is_super() and exists(select 1 from memberships m join profiles p on p.id = m.user_id
       where m.group_id = g and m.user_id = u and (m.role = 'admin' or p.is_owner)) then
    raise exception 'Only the Super Admin can remove an administrator';
  end if;
  delete from memberships where group_id = g and user_id = u;
end $$;

create function set_group_admin(g uuid, u uuid, make boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_super() then raise exception 'Super Admin only'; end if;
  insert into memberships (group_id, user_id, role) values (g, u, case when make then 'admin' else 'member' end)
    on conflict (group_id, user_id) do update set role = excluded.role, status = 'active';
end $$;

create function set_user_status(u uuid, s text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_super() then raise exception 'Super Admin only'; end if;
  if exists(select 1 from profiles where id = u and is_owner) then raise exception 'The owner cannot be changed'; end if;
  update profiles set status = s where id = u;
end $$;

create function pin_thought(th uuid, pin boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(thought_group(th)) then raise exception 'Not allowed'; end if;
  update thoughts set pinned = pin where id = th;
end $$;

create function create_poll(g uuid, q text, opts text[]) returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; clean text[];
begin
  if not is_member(g) or not (select polls_enabled from settings)
     or not (is_admin(g) or (select allow_member_polls from groups where id = g)) then
    raise exception 'Polls are not permitted here';
  end if;
  select array_agg(trim(o)) into clean from unnest(opts) o where trim(o) <> '';
  if coalesce(array_length(clean,1),0) not between 2 and 10 then raise exception 'Give 2 to 10 options'; end if;
  insert into polls (group_id, question, created_by) values (g, q, auth.uid()) returning id into pid;
  insert into poll_options (poll_id, label) select pid, o from unnest(clean) o;
  return pid;
end $$;

-- A report keeps a copy of the reported text. This is the only way an
-- administrator ever sees a direct message.
create function report_content(k text, target uuid, why text) returns void language plpgsql security definer set search_path = public as $$
declare g uuid; body_ text; who uuid;
begin
  if not is_active() then raise exception 'Account not active'; end if;
  if k = 'thought' then
    select group_id, body, author_id into g, body_, who from thoughts where id = target and can_see_topic(topic_id);
  elsif k = 'comment' then
    select thought_group(thought_id), body, author_id into g, body_, who from comments where id = target and can_see_thought(thought_id);
  elsif k = 'group_message' then
    select group_id, body, sender_id into g, body_, who from group_messages where id = target and is_member(group_id);
  elsif k = 'direct_message' then
    select body, sender_id into body_, who from direct_messages where id = target and recipient_id = auth.uid();
  end if;
  if body_ is null then raise exception 'Content not found'; end if;
  insert into reports (reporter_id, reported_user, kind, target_id, group_id, snapshot, reason)
    values (auth.uid(), who, k, target, g, body_, why);
end $$;

create function resolve_report(r uuid, remove boolean) returns void language plpgsql security definer set search_path = public as $$
declare x reports;
begin
  select * into x from reports where id = r;
  if x.id is null or not (is_super() or (x.group_id is not null and is_admin(x.group_id))) then
    raise exception 'Not allowed';
  end if;
  if remove then
    if x.kind = 'thought' then delete from thoughts where id = x.target_id;
    elsif x.kind = 'comment' then delete from comments where id = x.target_id;
    elsif x.kind = 'group_message' then delete from group_messages where id = x.target_id;
    else delete from direct_messages where id = x.target_id;
    end if;
  end if;
  update reports set status = case when remove then 'resolved' else 'dismissed' end where id = r;
  insert into audit_log (actor_id, action, detail) values (auth.uid(), 'resolve report', jsonb_build_object('report', r, 'removed', remove));
end $$;

create function platform_stats() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not is_super() then raise exception 'Super Admin only'; end if;
  return json_build_object(
    'users', (select count(*) from profiles), 'groups', (select count(*) from groups),
    'topics', (select count(*) from topics), 'thoughts', (select count(*) from thoughts),
    'comments', (select count(*) from comments), 'open_reports', (select count(*) from reports where status = 'open'));
end $$;

create function group_stats(g uuid) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin(g) then raise exception 'Not allowed'; end if;
  return json_build_object(
    'members', (select count(*) from memberships where group_id = g and status = 'active'),
    'topics', (select count(*) from topics where group_id = g),
    'thoughts', (select count(*) from thoughts where group_id = g),
    'thoughts_this_week', (select count(*) from thoughts where group_id = g and created_at > now() - interval '7 days'),
    'messages_this_week', (select count(*) from group_messages where group_id = g and created_at > now() - interval '7 days'));
end $$;

-- Called only by the server (service role) after Google verified OWNER_EMAIL.
create function claim_owner(u uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if exists(select 1 from profiles where is_owner and id <> u) then return; end if;
  update profiles set is_owner = true, status = 'active' where id = u;
end $$;

-- ---------------------------------------------------------------- privileges
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function claim_owner(uuid) from authenticated;
grant all on all tables in schema public to service_role;

grant select on all tables in schema public to authenticated;
grant update (name, bio, avatar_url) on profiles to authenticated;
grant update (registration_open, chat_enabled, dm_enabled, polls_enabled, attachments_enabled) on settings to authenticated;
grant insert, delete on groups to authenticated;
grant update (name, description, rules, category, privacy, logo_url, allow_multiple_thoughts, allow_attachments, allow_member_polls) on groups to authenticated;
grant insert, delete on topics to authenticated;
grant update (title, description, guidelines, publish_at, deadline) on topics to authenticated;
grant insert, delete on thoughts, comments, reactions, saved_topics, attachments, poll_votes, announcements, group_messages, direct_messages to authenticated;
grant delete on polls to authenticated;
grant update (body) on thoughts to authenticated;
grant update (kind) on reactions to authenticated;
grant update (read_at) on direct_messages to authenticated;

-- ---------------------------------------------------------------- row level security
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy r on profiles for select to authenticated using (id = auth.uid() or is_active());
create policy u on profiles for update to authenticated using (id = auth.uid() and is_active());
create policy r on user_emails for select to authenticated using (id = auth.uid() or is_super());
create policy r on settings for select to authenticated using (true);
create policy u on settings for update to authenticated using (is_super());

create policy r on groups for select to authenticated using (is_super() or (is_active() and (privacy <> 'invite' or has_membership(id))));
create policy i on groups for insert to authenticated with check (is_super());
create policy u on groups for update to authenticated using (is_admin(id));
create policy d on groups for delete to authenticated using (is_super());

create policy r on memberships for select to authenticated
  using (user_id = auth.uid() or is_admin(group_id) or (status = 'active' and is_member(group_id)));

create policy r on topics for select to authenticated using (is_member(group_id) and (publish_at <= now() or is_admin(group_id)));
create policy i on topics for insert to authenticated with check (is_admin(group_id) and created_by = auth.uid());
create policy u on topics for update to authenticated using (is_admin(group_id));
create policy d on topics for delete to authenticated using (is_admin(group_id));

create policy r on thoughts for select to authenticated using (can_see_topic(topic_id));
create policy i on thoughts for insert to authenticated with check (author_id = auth.uid() and can_post(topic_id));
create policy u on thoughts for update to authenticated using (author_id = auth.uid() and can_see_topic(topic_id));
create policy d on thoughts for delete to authenticated using ((author_id = auth.uid() and is_member(group_id)) or is_admin(group_id));

create policy r on comments for select to authenticated using (can_see_thought(thought_id));
create policy i on comments for insert to authenticated with check (author_id = auth.uid() and can_see_thought(thought_id));
create policy d on comments for delete to authenticated
  using ((author_id = auth.uid() and can_see_thought(thought_id)) or is_admin(thought_group(thought_id)));

create policy r on reactions for select to authenticated using (can_see_thought(thought_id));
create policy i on reactions for insert to authenticated with check (user_id = auth.uid() and can_see_thought(thought_id));
create policy u on reactions for update to authenticated using (user_id = auth.uid() and can_see_thought(thought_id));
create policy d on reactions for delete to authenticated using (user_id = auth.uid() and can_see_thought(thought_id));

create policy r on saved_topics for select to authenticated using (user_id = auth.uid() and is_active());
create policy i on saved_topics for insert to authenticated with check (user_id = auth.uid() and can_see_topic(topic_id));
create policy d on saved_topics for delete to authenticated using (user_id = auth.uid() and is_active());

create policy r on attachments for select to authenticated using (can_see_thought(thought_id));
create policy i on attachments for insert to authenticated with check (
  (select attachments_enabled from settings) and exists(
    select 1 from thoughts t join groups g on g.id = t.group_id
    where t.id = thought_id and t.author_id = auth.uid() and g.allow_attachments
      and is_member(g.id) and path like g.id::text || '/' || auth.uid()::text || '/%'));
create policy d on attachments for delete to authenticated using (
  is_admin(thought_group(thought_id)) or exists(select 1 from thoughts where id = thought_id and author_id = auth.uid() and is_member(group_id)));

create policy r on polls for select to authenticated using (is_member(group_id));
create policy d on polls for delete to authenticated using (is_admin(group_id) or (created_by = auth.uid() and is_member(group_id)));
create policy r on poll_options for select to authenticated using (exists(select 1 from polls p where p.id = poll_id));
create policy r on poll_votes for select to authenticated using (exists(select 1 from polls p where p.id = poll_id));
create policy i on poll_votes for insert to authenticated with check (user_id = auth.uid() and exists(select 1 from polls p where p.id = poll_id));
create policy d on poll_votes for delete to authenticated using (user_id = auth.uid() and exists(select 1 from polls p where p.id = poll_id));

create policy r on announcements for select to authenticated using (case when group_id is null then is_active() else is_member(group_id) end);
create policy i on announcements for insert to authenticated
  with check (author_id = auth.uid() and case when group_id is null then is_super() else is_admin(group_id) end);
create policy d on announcements for delete to authenticated using (case when group_id is null then is_super() else is_admin(group_id) end);

create policy r on group_messages for select to authenticated using (is_member(group_id));
create policy i on group_messages for insert to authenticated
  with check (sender_id = auth.uid() and is_member(group_id) and (select chat_enabled from settings));
create policy d on group_messages for delete to authenticated using ((sender_id = auth.uid() and is_member(group_id)) or is_admin(group_id));

create policy r on direct_messages for select to authenticated using (is_active() and auth.uid() in (sender_id, recipient_id));
create policy i on direct_messages for insert to authenticated with check (sender_id = auth.uid() and can_dm(recipient_id));
create policy u on direct_messages for update to authenticated using (is_active() and recipient_id = auth.uid());
create policy d on direct_messages for delete to authenticated using (is_active() and sender_id = auth.uid());

create policy r on reports for select to authenticated using (is_super() or (group_id is not null and is_admin(group_id)));
create policy r on audit_log for select to authenticated using (is_super());
