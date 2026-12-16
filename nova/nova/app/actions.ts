'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { session } from '@/lib/supabase';

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const on = (f: FormData, k: string) => f.get(k) === 'on';
/** datetime-local has no zone; the UI labels these fields as IST. */
const ist = (v: string) => {
  if (!v) return null;
  const date = new Date(`${v}:00+05:30`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};
const validPrivacy = (v: string) => ['public', 'private', 'invite'].includes(v);
const required = (f: FormData, key: string, label: string, max: number) => {
  const value = s(f, key);
  if (!value || value.length > max) back(f, `${label} is required (maximum ${max} characters)`);
  return value;
};

function back(f: FormData, error?: string): never {
  let to = s(f, 'back');
  if (!/^\/(?![/\\])/.test(to)) to = '/'; // same-site paths only
  revalidatePath('/', 'layout');
  redirect(error ? `${to}?error=${encodeURIComponent(error)}` : to);
}

/** RLS silently skips rows you may not change, so an empty result is a refusal. */
function check(f: FormData, res: { error: any; data?: any }, mustTouch = false) {
  if (res.error) back(f, res.error.message);
  if (mustTouch && !res.data?.length) back(f, 'Not allowed');
}

export async function act(f: FormData) {
  const { supabase: db, me } = await session();
  const id = s(f, 'id');
  const group = s(f, 'group');
  switch (s(f, 'do')) {
    case 'profile':
      const name = required(f, 'name', 'Display name', 80);
      const bio = s(f, 'bio');
      const avatar = s(f, 'avatar_url');
      if (bio.length > 500) back(f, 'Bio must be 500 characters or fewer');
      if (avatar.length > 500 || (avatar && !/^https:\/\//i.test(avatar))) back(f, 'Avatar must be a valid HTTPS image URL');
      check(f, await db.from('profiles').update({ name, bio, avatar_url: avatar || null }).eq('id', me.id).select(), true);
      break;

    // Groups
    case 'createGroup': {
      if (!me.is_owner) back(f, 'Only the NOVA Super Admin can create groups');
      const name = required(f, 'name', 'Group name', 80);
      const description = s(f, 'description');
      const category = s(f, 'category') || 'General';
      const privacy = s(f, 'privacy') || 'public';
      if (description.length > 500) back(f, 'Description must be 500 characters or fewer');
      if (category.length > 60) back(f, 'Category must be 60 characters or fewer');
      if (!validPrivacy(privacy)) back(f, 'Choose a valid group privacy setting');
      check(f, await db.from('groups').insert({ name, description, category, privacy }));
      break;
    }
    case 'editGroup': {
      const name = required(f, 'name', 'Group name', 80);
      const description = s(f, 'description');
      const rules = s(f, 'rules');
      const category = required(f, 'category', 'Category', 60);
      const privacy = s(f, 'privacy');
      if (description.length > 500 || rules.length > 3000) back(f, 'Description or rules are too long');
      if (!validPrivacy(privacy)) back(f, 'Choose a valid group privacy setting');
      check(f, await db.from('groups').update({
        name, description, rules, category, privacy,
        allow_multiple_thoughts: on(f, 'multiple'), allow_attachments: on(f, 'attach'),
        allow_member_polls: on(f, 'polls'),
      }).eq('id', group).select(), true);
      break;
    }
    case 'logo': {
      const file = f.get('file') as File;
      if (!file?.size) back(f, 'Choose an image');
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) back(f, 'Upload a PNG, JPEG or WebP image');
      if (file.size > 1024 * 1024) back(f, 'Group images must be 1 MB or smaller');
      const path = `${group}/${crypto.randomUUID()}`;
      check(f, await db.storage.from('logos').upload(path, file, { contentType: file.type }));
      const url = db.storage.from('logos').getPublicUrl(path).data.publicUrl;
      check(f, await db.from('groups').update({ logo_url: url }).eq('id', group).select(), true);
      break;
    }
    case 'deleteGroup':
      if (s(f, 'confirm') !== 'DELETE') back(f, 'Type DELETE to confirm');
      check(f, await db.from('groups').delete().eq('id', group).select(), true);
      redirect('/groups');
    case 'join': check(f, await db.rpc('join_group', { g: group })); break;
    case 'leave': check(f, await db.rpc('leave_group', { g: group })); break;
    case 'approve': check(f, await db.rpc('review_request', { g: group, u: id, approve: true })); break;
    case 'reject': check(f, await db.rpc('review_request', { g: group, u: id, approve: false })); break;
    case 'invite': check(f, await db.rpc('invite_member', { g: group, mail: s(f, 'email') })); break;
    case 'remove': check(f, await db.rpc('remove_member', { g: group, u: id })); break;
    case 'promote': check(f, await db.rpc('set_group_admin', { g: group, u: id, make: true })); break;
    case 'demote': check(f, await db.rpc('set_group_admin', { g: group, u: id, make: false })); break;

    // Topics and thoughts
    case 'createTopic': {
      const title = required(f, 'title', 'Topic title', 200);
      const description = s(f, 'description');
      const guidelines = s(f, 'guidelines');
      if (description.length > 2000 || guidelines.length > 3000) back(f, 'Topic description or guidelines are too long');
      const publishAt = ist(s(f, 'publish_at'));
      const deadline = ist(s(f, 'deadline'));
      if (s(f, 'publish_at') && !publishAt) back(f, 'Invalid publish date');
      if (s(f, 'deadline') && !deadline) back(f, 'Invalid deadline');
      if (publishAt && deadline && deadline <= publishAt) back(f, 'Deadline must be after the publish date');
      check(f, await db.from('topics').insert({
        group_id: group, title, description, guidelines,
        publish_at: publishAt ?? new Date().toISOString(), deadline,
      }));
      break;
    }
    case 'deleteTopic':
      check(f, await db.from('topics').delete().eq('id', id).select(), true);
      break;
    case 'save': check(f, await db.from('saved_topics').upsert({ user_id: me.id, topic_id: id }, { ignoreDuplicates: true })); break;
    case 'unsave': check(f, await db.from('saved_topics').delete().eq('topic_id', id).eq('user_id', me.id)); break;
    case 'post': {
      const files = (f.getAll('files') as File[]).filter((x) => x.size > 0);
      if (files.reduce((n, x) => n + x.size, 0) > 4 * 1024 * 1024) back(f, 'Attachments must total 4 MB or less');
      const body = required(f, 'body', 'Thought', 10000);
      const res = await db.from('thoughts').insert({ topic_id: id, body }).select('id, group_id').single();
      check(f, res);
      for (const file of files) {
        const path = `${res.data.group_id}/${me.id}/${crypto.randomUUID()}`;
        check(f, await db.storage.from('attachments').upload(path, file, { contentType: file.type }));
        check(f, await db.from('attachments').insert({ thought_id: res.data.id, path, name: file.name.slice(0, 120) }));
      }
      break;
    }
    case 'editThought': {
      const body = required(f, 'body', 'Thought', 10000);
      check(f, await db.from('thoughts').update({ body }).eq('id', id).select(), true);
      break;
    }
    case 'deleteThought': {
      const { data: files } = await db.from('attachments').select('path').eq('thought_id', id);
      if (files?.length) await db.storage.from('attachments').remove(files.map((x: any) => x.path));
      check(f, await db.from('thoughts').delete().eq('id', id).select(), true);
      break;
    }
    case 'pin': check(f, await db.rpc('pin_thought', { th: id, pin: s(f, 'value') === 'true' })); break;
    case 'comment': {
      const body = required(f, 'body', 'Comment', 4000);
      check(f, await db.from('comments').insert({ thought_id: id, parent_id: s(f, 'parent') || null, body }));
      break;
    }
    case 'deleteComment':
      check(f, await db.from('comments').delete().eq('id', id).select(), true);
      break;
    case 'react': {
      const kind = s(f, 'kind');
      if (!['like', 'insightful', 'disagree'].includes(kind)) back(f, 'Choose a valid reaction');
      const { data: mine } = await db.from('reactions').select('kind').eq('thought_id', id).eq('user_id', me.id).maybeSingle();
      if (mine) check(f, await db.from('reactions').delete().eq('thought_id', id).eq('user_id', me.id));
      if (mine?.kind !== kind) check(f, await db.from('reactions').insert({ thought_id: id, kind }));
      break;
    }

    // Polls and announcements
    case 'createPoll': {
      const question = required(f, 'question', 'Poll question', 300);
      const options = s(f, 'options').split('\n').map((x) => x.trim()).filter(Boolean);
      if (options.length < 2 || options.length > 10 || options.some((x) => x.length > 100)) back(f, 'Add 2 to 10 options, each 100 characters or fewer');
      check(f, await db.rpc('create_poll', { g: group, q: question, opts: options }));
      break;
    }
    case 'vote':
      check(f, await db.from('poll_votes').delete().eq('poll_id', id).eq('user_id', me.id));
      check(f, await db.from('poll_votes').insert({ poll_id: id, option_id: s(f, 'option') }));
      break;
    case 'deletePoll': check(f, await db.from('polls').delete().eq('id', id).select(), true); break;
    case 'announce':
      check(f, await db.from('announcements').insert({ group_id: group || null, body: s(f, 'body') }));
      break;
    case 'deleteAnnouncement': check(f, await db.from('announcements').delete().eq('id', id).select(), true); break;

    // Messaging
    case 'groupMessage': {
      const body = required(f, 'body', 'Message', 4000);
      check(f, await db.from('group_messages').insert({ group_id: group, body }));
      break;
    }
    case 'deleteGroupMessage': check(f, await db.from('group_messages').delete().eq('id', id).select(), true); break;
    case 'directMessage': {
      const body = required(f, 'body', 'Message', 4000);
      check(f, await db.from('direct_messages').insert({ recipient_id: id, body }));
      break;
    }
    case 'deleteDirectMessage': check(f, await db.from('direct_messages').delete().eq('id', id).select(), true); break;
    case 'markNotification':
      check(f, await db.from('notifications').update({ read_at: new Date().toISOString() })
        .eq('id', id).eq('recipient_id', me.id).select(), true);
      break;
    case 'markAllNotifications':
      check(f, await db.from('notifications').update({ read_at: new Date().toISOString() })
        .eq('recipient_id', me.id).is('read_at', null).select());
      break;

    // Moderation and platform
    case 'report': {
      const reason = required(f, 'reason', 'Report reason', 500);
      if (!['thought', 'comment', 'group_message', 'direct_message'].includes(s(f, 'kind'))) back(f, 'Invalid report type');
      check(f, await db.rpc('report_content', { k: s(f, 'kind'), target: id, why: reason }));
      break;
    }
    case 'resolve': check(f, await db.rpc('resolve_report', { r: id, remove: s(f, 'value') === 'true' })); break;
    case 'status': check(f, await db.rpc('set_user_status', { u: id, s: s(f, 'status') })); break;
    case 'settings':
      check(f, await db.from('settings').update({
        registration_open: on(f, 'registration_open'), chat_enabled: on(f, 'chat_enabled'), dm_enabled: on(f, 'dm_enabled'),
        polls_enabled: on(f, 'polls_enabled'), attachments_enabled: on(f, 'attachments_enabled'),
        bot_enabled: on(f, 'bot_enabled'),
      }).eq('id', true).select(), true);
      break;
    default: back(f, 'Unknown action');
  }
  back(f);
}
