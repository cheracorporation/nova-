import { GoogleButton } from '@/components/client';

export default function Login() {
  return (
    <div className="center">
      <h1 className="brand">NOVA</h1>
      <p className="muted">Communities built around questions worth discussing.</p>
      <GoogleButton />
      <small>Private messages are not end-to-end encrypted. Administrators can see a message only if it is reported.</small>
    </div>
  );
}
