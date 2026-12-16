# NOVA

Topic-based community discussions with group chat and private messaging.
Next.js (Vercel) + Supabase (Postgres, Google sign-in, Realtime, Storage).

## Deploy

1. **Supabase**: create a project. In the SQL Editor run `supabase/migrations/0001_schema.sql`, `0002_storage_realtime.sql`, `0003_assistant.sql`, `0004_notifications.sql`, and `0005_discovery_stats.sql`. Run all five files once, in that order; the assistant schema is required by the platform controls even if you do not configure a Gemini API key.
2. **Google sign-in**: in Google Cloud Console create an OAuth client (Web). Set its redirect URI to the callback URL shown in Supabase under Authentication > Providers > Google, and paste the client ID and secret there. Turn **off** every other sign-in provider, including email.
3. **GitHub**: push this folder to a new repository. `.env` files are ignored; never commit keys.
4. **Vercel**: import the repository and add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `OWNER_EMAIL` from `.env.example`. `OWNER_EMAIL` must be the Google account you want to make Super Admin. Add `GEMINI_API_KEY` only when enabling the AI assistant; `GEMINI_MODEL` is optional.
5. In Supabase under Authentication > URL Configuration set the Site URL to your Vercel address and add `https://YOUR-APP.vercel.app/auth/callback` to Redirect URLs.
6. Sign in with your Gmail first. That account becomes the permanent Super Admin.

Local: `npm install`, copy `.env.example` to `.env.local`, `npm run dev`. Commit the generated `package-lock.json`.

## AI assistant

Run `supabase/migrations/0003_assistant.sql`, create a free API key at aistudio.google.com, and add `GEMINI_API_KEY` in Vercel (redeploy afterwards). The default model is `gemini-2.5-flash`; set `GEMINI_MODEL` to another supported Gemini model if needed. Each user gets 30 questions a day; Super Admin can switch it off. Chats are not saved by NOVA, but they are sent to Google, and on the free tier Google may use them to improve its products. The assistant cannot read groups or messages.

## Permission tests

`DATABASE_URL=... npm run test:db` against an **empty, throwaway** Postgres 16 database. Never point it at your Supabase project.

## Current product features\n\n- Community discovery with keyword search, category filters and member popularity sorting. Invite-only communities show an invitation-required state instead of a failed join action.\n- Member directory and public profiles. Public profiles show only groups and thoughts the signed-in viewer is permitted to see; private messages and private group activity are excluded.\n- Thought feed with Latest, Most discussed and Saved topics views, plus page navigation through the newest 100 matching thoughts.\n- Super Admin control room with platform statistics, community overview, report moderation, announcements, feature switches, searchable/status-filtered member management, pagination and audit trail.\n- In-app notifications for direct messages, group messages and comments, with unread counts and mark-as-read actions.\n\n## Roles

| | Super Admin | Group Admin | Member |
|---|---|---|---|
| Create/delete groups, appoint admins | yes | no | no |
| Suspend/ban, settings, audit log, export | yes | no | no |
| Topics, pins, approvals, removals in a group | all | own group | no |
| Post, comment, react, chat, report | yes | yes | yes |

## Privacy

Private messages are stored readable on the server, not end-to-end encrypted. The app gives no administrator a way to browse them; only a reported message is copied for review. Anyone with access to the Supabase dashboard can read the database.

## Known limits

- Scope is sections 1-3 of the brief (the text stopped mid-way through section 3). The feed's "Most discussed" and "Saved topics" views are assumptions.
- Notifications are in-app only (direct messages, group chat activity, and comments); browser push and email delivery are not configured. Invites reach only already-registered users and appear on Explore Groups.
- Group chat and private messages are text only. Direct messages are not end-to-end encrypted.
- The feed paginates through its newest 100 matching thoughts; the admin member directory paginates through matching accounts. Other group, topic, message and audit lists remain capped and do not yet have full pagination.
- Deleting a group or topic leaves its uploaded files in Storage.
- The export omits private messages and file contents.
- Suspended users lose database access at once, but a chat tab already open may need a reload to reflect it.
