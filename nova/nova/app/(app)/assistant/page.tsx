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

  const starters = [
    ['Steelman both sides', 'Give me the strongest fair argument for and against this position: '],
    ['Socratic discussion', 'Act as a Socratic discussion partner. Ask me one challenging but fair question at a time about: '],
    ['Find weak assumptions', 'Review this argument. Identify hidden assumptions, weak evidence and possible counterarguments: '],
    ['Improve my thought', 'Help me make this thought clearer, more precise and respectful without changing my core point: '],
  ];

  return (
    <div className="assistant-page">
      <section className="assistant-hero"><p className="eyebrow">THINK DEEPER WITH NOVA</p><h1>Nova Assistant<span>.</span></h1><p className="muted">A discussion partner for clearer thinking, stronger arguments and more thoughtful conversations.</p></section>
      <div className="assistant-starters"><strong>Start with a direction</strong><div>{starters.map(([label, prompt]) => <button type="button" key={label} onClick={() => setDraft(prompt)}>{label} ↗</button>)}</div></div>
      <small>Questions are sent to Google’s Gemini service, which may use them to improve its products. The assistant cannot read NOVA posts, groups or messages. Paste only text you are comfortable sharing with Google; avoid private information.</small>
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
    </div>
  );
}
