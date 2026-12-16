import { session } from '@/lib/supabase';

const SYSTEM = `You are Nova Assistant inside NOVA, a platform for topic-based group discussion.
Help members think through assigned topics, improve drafts, and use the app.
App: Thought Feed shows recent thoughts; Explore Groups lets you join or request groups; open a topic to publish,
comment, react, save or report; Messages is for private chat with people who share a group with you.
You cannot see any user's groups, posts or messages. Say so if asked. Never imply that you have read platform content. Act as a fair discussion coach: steelman opposing views, ask Socratic questions, identify assumptions and evidence gaps, distinguish facts from values, and help improve clarity without changing a user's position. Do not invent citations or claim unsupported facts. Be concise, and on contested questions offer more than one view.`;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const { supabase } = await session();
  if (!process.env.GEMINI_API_KEY) return fail('The assistant is not configured yet.', 503);

  const body = await request.json().catch(() => null);
  const messages = Array.isArray(body?.messages) ? body.messages.slice(-11) : [];
  const valid = messages.length && messages.every((m: any) =>
    (m?.role === 'user' || m?.role === 'model') && typeof m.text === 'string' && m.text.trim() && m.text.length <= 8000);
  const last = messages[messages.length - 1];
  if (!valid || last.role !== 'user' || last.text.length > 2000) return fail('Send a question of up to 2000 characters.', 400);

  const { data: allowed, error } = await supabase.rpc('use_bot');
  if (error) return fail('The assistant is unavailable.', 500);
  if (!allowed) return fail('The assistant is off, or you have reached today’s limit of 30 questions.', 429);

  try {
    const model = encodeURIComponent(process.env.GEMINI_MODEL || 'gemini-2.5-flash');
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: messages.map((m: any) => ({ role: m.role, parts: [{ text: m.text }] })),
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      console.error('Gemini error', res.status, await res.text());
      return fail(res.status === 429 ? 'The assistant is busy. Try again later.' : 'The assistant could not answer.', 502);
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
    return text ? Response.json({ text: text.slice(0, 8000) }) : fail('No answer was returned. Try rephrasing.', 502);
  } catch (e) {
    console.error('Gemini request failed', e);
    return fail('The assistant timed out. Try again.', 504);
  }
}
