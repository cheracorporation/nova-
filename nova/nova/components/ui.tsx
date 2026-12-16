import { act } from '@/app/actions';

/** A form bound to one server action. */
export function Action({ op, back, hidden = {}, children, className }: {
  op: string; back: string; hidden?: Record<string, string>; children: React.ReactNode; className?: string;
}) {
  return (
    <form action={act} className={className}>
      <input type="hidden" name="do" value={op} />
      <input type="hidden" name="back" value={back} />
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
    </form>
  );
}

export function Report({ kind, id, back }: { kind: string; id: string; back: string }) {
  return (
    <details className="inline">
      <summary>Report</summary>
      <Action op="report" back={back} hidden={{ kind, id }} className="row">
        <input name="reason" placeholder="What is wrong?" required maxLength={500} />
        <button>Send report</button>
      </Action>
      <small>Administrators will see a copy of this message.</small>
    </details>
  );
}

export function Reports({ reports, back }: { reports: any[]; back: string }) {
  if (!reports?.length) return <p className="muted">No open reports.</p>;
  return <>{reports.map((r) => (
    <div key={r.id} className="card">
      <small>{r.kind.replace('_', ' ')} · reason: {r.reason}</small>
      <p>{r.snapshot}</p>
      <div className="row">
        <Action op="resolve" back={back} hidden={{ id: r.id, value: 'true' }}><button className="danger">Remove content</button></Action>
        <Action op="resolve" back={back} hidden={{ id: r.id, value: 'false' }}><button className="ghost">Dismiss</button></Action>
      </div>
    </div>
  ))}</>;
}
