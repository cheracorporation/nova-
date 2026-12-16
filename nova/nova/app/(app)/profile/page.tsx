import { Action } from '@/components/ui';
import { session } from '@/lib/supabase';

export default async function Profile() {
  const { me } = await session();
  return (
    <>
      <h1>Profile</h1>
      <Action op="profile" back="/profile" className="stack">
        <input name="name" defaultValue={me.name} required maxLength={80} aria-label="Name" />
        <textarea name="bio" defaultValue={me.bio} maxLength={500} placeholder="About you" />
        <button>Save</button>
      </Action>
    </>
  );
}
