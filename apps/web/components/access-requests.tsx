'use client';
import { useEffect, useState } from 'react';
import { api, date } from '../lib/api';
import { Badge, Empty, ErrorBox, Loading, Modal } from './common';
import { Icon } from './icons';

type Request = { id: string; name: string; email: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; createdAt: string; expiresAt: string; decidedAt: string | null; decidedBy: string | null };
type Data = { pending: Request[]; decided: Request[] };

// Admin-only review of public Viewer sign-up requests. The first administrator who decides settles a request.
export function AccessRequests({ changed }: { changed: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [confirm, setConfirm] = useState<{ request: Request; approve: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; api<Data>('/signup-requests').then(d => { if (live) setData(d); }).catch(e => { if (live) setError(e.message); }); return () => { live = false; }; }, [refresh]);
  async function decide() {
    if (!confirm) return;
    const { request, approve } = confirm;
    setBusy(true); setError(''); setSuccess('');
    try {
      await api(`/signup-requests/${request.id}/${approve ? 'approve' : 'reject'}`, { method: 'POST', body: '{}' });
      setSuccess(approve ? `${request.name} can now sign in as a Viewer.` : `The request from ${request.name} was rejected.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); setConfirm(null); setRefresh(v => v + 1); changed(); }
  }
  return <>
    <div className="section-heading"><div><span className="eyebrow">WORKSPACE / OPERATIONS</span><h1>Access requests</h1><p>People who asked for a Viewer account from the sign-in page. Nothing is created until an administrator approves.</p></div><button className="button secondary" onClick={() => setRefresh(v => v + 1)}><Icon name="refresh" size={15}/>Refresh</button></div>
    <ErrorBox message={error}/>{success && <div className="notice success" role="status">{success}</div>}
    <section className="panel">
      <div className="panel-heading"><div><h2>Waiting for review</h2><p>The first administrator who decides settles the request. Requests expire after 30 days.</p></div>{data && <span className="pill">{data.pending.length} pending</span>}</div>
      {!data ? <Loading/> : !data.pending.length ? <Empty title="No pending requests">New requests from the sign-in page appear here.</Empty> :
        <div className="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Requested</th><th>Role</th><th>Actions</th></tr></thead><tbody>
          {data.pending.map(r => <tr key={r.id}><td><strong>{r.name}</strong></td><td>{r.email}</td><td>{date(r.createdAt)}</td><td><Badge value="VIEWER"/></td><td className="row-actions"><button className="button primary small" onClick={() => setConfirm({ request: r, approve: true })}>Approve</button><button className="text-button danger" onClick={() => setConfirm({ request: r, approve: false })}>Reject</button></td></tr>)}
        </tbody></table></div>}
    </section>
    {data && data.decided.length > 0 && <section className="panel">
      <div className="panel-heading"><div><h2>Recent decisions</h2><p>Who approved or rejected each request, and when.</p></div></div>
      <div className="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Decided by</th><th>Decided</th></tr></thead><tbody>
        {data.decided.map(r => <tr key={r.id}><td><strong>{r.name}</strong></td><td>{r.email}</td><td><Badge value={r.decidedBy === 'expired' ? 'EXPIRED' : r.status}/></td><td>{r.decidedBy === 'expired' ? '—' : r.decidedBy}</td><td>{date(r.decidedAt)}</td></tr>)}
      </tbody></table></div>
    </section>}
    {confirm && <Modal title={confirm.approve ? 'Approve this request?' : 'Reject this request?'} close={() => setConfirm(null)}>
      <p className="modal-description">{confirm.approve ? <>A <strong>Viewer</strong> account will be created for <strong>{confirm.request.name}</strong> ({confirm.request.email}). They can sign in right away with the password they chose.</> : <>No account will be created for <strong>{confirm.request.name}</strong> ({confirm.request.email}).</>} Your name and the time are recorded.</p>
      <div className="modal-actions"><button className="button secondary" onClick={() => setConfirm(null)}>Cancel</button><button className={`button ${confirm.approve ? 'primary' : 'destructive'}`} disabled={busy} onClick={decide}>{busy ? 'Saving…' : confirm.approve ? 'Approve' : 'Reject'}</button></div>
    </Modal>}
  </>;
}
