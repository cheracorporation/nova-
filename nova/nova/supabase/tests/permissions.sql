-- Permission tests. Each check raises on failure; reaching "ALL TESTS PASSED" means success.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create schema t;
grant usage on schema t to authenticated, anon;
-- expect a statement to be refused (error) or to affect no rows
create function t.denied(label text, q text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute q; get diagnostics n = row_count;
  exception when others then raise notice 'ok   %', label; return;
  end;
  if n > 0 then raise exception 'FAIL %: statement was allowed', label; end if;
  raise notice 'ok   %', label;
end $$;
create function t.check_(label text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL %', label; end if;
  raise notice 'ok   %', label;
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001','owner@example.com'),
  ('00000000-0000-0000-0000-000000000002','gadmin@example.com'),
  ('00000000-0000-0000-0000-000000000003','member@example.com'),
  ('00000000-0000-0000-0000-000000000004','outsider@example.com');
select claim_owner('00000000-0000-0000-0000-000000000001');
select claim_owner('00000000-0000-0000-0000-000000000004');
select t.check_('only the first claim becomes owner', (select count(*) = 1 and bool_and(id::text like '%1') from profiles where is_owner));

set role authenticated;
-- owner creates groups and appoints an admin
set test.uid = '00000000-0000-0000-0000-000000000001';
insert into groups (id, name, privacy, allow_multiple_thoughts) values
  ('10000000-0000-0000-0000-000000000001','Philosophy','private', false),
  ('10000000-0000-0000-0000-000000000002','Secret','invite', true);
select set_group_admin('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002', true);

-- member asks to join
set test.uid = '00000000-0000-0000-0000-000000000003';
select t.check_('private group join is pending', join_group('10000000-0000-0000-0000-000000000001') = 'pending');
select t.check_('invite-only group is hidden', (select count(*) = 0 from groups where name = 'Secret'));
select t.denied('cannot join invite-only', $$select join_group('10000000-0000-0000-0000-000000000002')$$);
select t.denied('member cannot create group', $$insert into groups (name) values ('x')$$);
select t.denied('member cannot self-approve', $$select review_request('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',true)$$);
select t.denied('member cannot write memberships', $$update memberships set role='admin'$$);
select t.denied('cannot make self owner', $$update profiles set is_owner = true where id = auth.uid()$$);
select t.denied('cannot call claim_owner', $$select claim_owner(auth.uid())$$);
select t.check_('cannot read other emails', (select count(*) = 1 from user_emails));

-- group admin approves and sets topics
set test.uid = '00000000-0000-0000-0000-000000000002';
select review_request('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',true);
insert into topics (id, group_id, title, publish_at) values
  ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Is happiness a choice?', now()),
  ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','Scheduled', now() + interval '1 day');
select t.denied('group admin cannot create topic elsewhere', $$insert into topics (group_id,title) values ('10000000-0000-0000-0000-000000000002','x')$$);
select t.denied('group admin cannot suspend users', $$select set_user_status('00000000-0000-0000-0000-000000000003','banned')$$);
select t.denied('group admin cannot appoint admins', $$select set_group_admin('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',true)$$);
select t.denied('group admin cannot delete group', $$delete from groups$$);
select t.denied('group admin cannot change settings', $$update settings set dm_enabled = false$$);
select t.check_('group admin sees no audit log', (select count(*) = 0 from audit_log));

-- member participates
set test.uid = '00000000-0000-0000-0000-000000000003';
select t.check_('private group discovery exposes only member count', (select member_count = 2 from group_discovery_stats() where group_id = '10000000-0000-0000-0000-000000000001'));
select t.check_('scheduled topic hidden from members', (select count(*) = 1 from topics));
insert into thoughts (id, topic_id, body) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','Both.');
select t.denied('one thought per topic enforced', $$insert into thoughts (topic_id, body) values ('20000000-0000-0000-0000-000000000001','Again')$$);
select t.denied('cannot post to future topic', $$insert into thoughts (topic_id, body) values ('20000000-0000-0000-0000-000000000002','Early')$$);
select t.denied('cannot post as someone else', $$insert into comments (thought_id, author_id, body) values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','x')$$);
select t.denied('member cannot pin', $$select pin_thought('30000000-0000-0000-0000-000000000001', true)$$);
select t.denied('polls off for members by default', $$select create_poll('10000000-0000-0000-0000-000000000001','q',array['a','b'])$$);
insert into group_messages (group_id, body) values ('10000000-0000-0000-0000-000000000001','hello');
insert into direct_messages (recipient_id, body) values ('00000000-0000-0000-0000-000000000002','private words');
select t.check_('sender cannot read other recipients notifications', (select count(*) = 0 from notifications));
insert into storage.objects (bucket_id, name) values ('attachments','10000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000003/a.png');
select t.denied('cannot upload into another group', $$insert into storage.objects (bucket_id,name) values ('attachments','10000000-0000-0000-0000-000000000002/00000000-0000-0000-0000-000000000003/a.png')$$);

-- outsider sees nothing
set test.uid = '00000000-0000-0000-0000-000000000004';
select t.check_('outsider sees no topics/thoughts/chat/files', (select count(*) from topics) = 0
  and (select count(*) from thoughts) = 0 and (select count(*) from group_messages) = 0 and (select count(*) from storage.objects) = 0);
select t.denied('outsider cannot comment', $$insert into comments (thought_id, body) values ('30000000-0000-0000-0000-000000000001','x')$$);
select t.denied('stranger cannot DM', $$insert into direct_messages (recipient_id, body) values ('00000000-0000-0000-0000-000000000003','spam')$$);
select t.denied('outsider cannot report unseen content', $$select report_content('thought','30000000-0000-0000-0000-000000000001','x')$$);

-- direct message privacy, and reporting
set test.uid = '00000000-0000-0000-0000-000000000001';
select t.check_('owner cannot read others'' DMs', (select count(*) = 0 from direct_messages));
set test.uid = '00000000-0000-0000-0000-000000000002';
select t.check_('recipient receives group and direct message notifications', (select count(*) = 2 from notifications));
select t.check_('notification rows belong only to recipient', (select count(*) = 0 from notifications where recipient_id <> auth.uid()));
select report_content('direct_message', (select id from direct_messages), 'rude');
select t.check_('group admin cannot see DM reports', (select count(*) = 0 from reports));
set test.uid = '00000000-0000-0000-0000-000000000001';
select t.check_('owner sees the reported message only', (select snapshot = 'private words' from reports));

-- A comment by another member should notify the thought author, not the commenter.
set test.uid = '00000000-0000-0000-0000-000000000002';
insert into comments (thought_id, body) values ('30000000-0000-0000-0000-000000000001','A useful point.');
set test.uid = '00000000-0000-0000-0000-000000000003';
select t.check_('thought author receives comment notification', (select count(*) = 1 and bool_and(kind = 'comment') from notifications));

-- suspension cuts access immediately
set test.uid = '00000000-0000-0000-0000-000000000001';
select set_user_status('00000000-0000-0000-0000-000000000003','suspended');
select t.denied('owner cannot be suspended', $$select set_user_status('00000000-0000-0000-0000-000000000001','banned')$$);
select t.check_('audit log records actions', (select count(*) > 5 from audit_log));
set test.uid = '00000000-0000-0000-0000-000000000003';
select t.check_('suspended user reads nothing', (select count(*) from groups) = 0 and (select count(*) from thoughts) = 0
  and (select count(*) from group_messages) = 0 and (select count(*) from direct_messages) = 0);
select t.denied('suspended user cannot post', $$insert into group_messages (group_id, body) values ('10000000-0000-0000-0000-000000000001','x')$$);

-- assistant daily limit and switch
set test.uid = '00000000-0000-0000-0000-000000000004';
select t.check_('outsider sees private group metadata but not its member count', (select count(*) = 1 and bool_and(member_count is null) from group_discovery_stats()));
select t.check_('outsider has no visible notifications', (select count(*) = 0 from notifications));
select t.check_('assistant allows 30 questions', (select bool_and(use_bot()) from generate_series(1,30)));
select t.check_('31st question is refused', not use_bot());
select t.denied('cannot reset own usage', $$delete from bot_usage$$);
set test.uid = '00000000-0000-0000-0000-000000000003';
select t.check_('suspended user cannot use assistant', not use_bot());
set test.uid = '00000000-0000-0000-0000-000000000001';
update settings set bot_enabled = false;
select t.check_('switch turns assistant off', not use_bot());

reset role;
set role anon;
select t.denied('anonymous cannot read groups', $$select * from public.groups$$);
reset role;
\echo ALL TESTS PASSED
