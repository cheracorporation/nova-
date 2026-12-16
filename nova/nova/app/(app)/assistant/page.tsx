'use client';

import { useState } from 'react';

type Msg = { role: 'user' | 'model'; text: string };

export default function Assistant() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    const next: Msg[] = [...messages, { role: 'user', text }];
    setMessages(next); setDraft(''); setBusy(true); setError('');
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: next.slice(-11) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessages([...next, { role: 'model', text: data.text }]);
    } catch (err: any) {
      setMessages(messages); setDraft(text); // keep the question so it can be resent
      setError(err.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Nova Assistant</h1>
      <small>Questions are sent to Google’s Gemini service, which may use them to improve its products. Don’t share private information.</small>
      {messages.map((m, i) => (
        <div key={i} className={m.role === 'user' ? 'card pinned' : 'card'}>
          <small>{m.role === 'user' ? 'You' : 'Assistant'}</small>
          <p>{m.text}</p>
        </div>
      ))}
      {busy && <p className="muted">Thinking…</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <form onSubmit={send} className="stack">
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder="Ask about a topic or how to use NOVA" />
        <button disabled={busy}>Send</button>
      </form>
    </>
  );
}
