'use client';
import { useEffect, useRef } from 'react';
import { label } from '../lib/api';
import { Icon } from './icons';
export function Badge({ value }: { value: unknown }) { const text=label(value); return <span className={`badge badge-${String(value).toLowerCase()}`}>{text}</span>; }
export function ErrorBox({ message }: { message: string }) { return message ? <div className="notice error" role="alert"><strong>Something needs attention</strong><span>{message}</span></div> : null; }
export function Loading() { return <div className="loading" role="status"><span className="spinner"/>Loading your workspace…</div>; }
export function Empty({ title='Nothing here yet', children }: { title?: string; children?: React.ReactNode }) { return <div className="empty"><span className="empty-symbol"><Icon name="inbox" size={26}/></span><h3>{title}</h3><p>{children || 'Create your first record or adjust the filters to get started.'}</p></div>; }
export function Modal({ title, children, close }: { title: string; children: React.ReactNode; close: () => void }) { const ref=useRef<HTMLDialogElement>(null); useEffect(()=>{ref.current?.showModal();},[]); return <dialog ref={ref} className="modal" aria-label={title} onCancel={close}><div className="modal-head"><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={close}>×</button></div>{children}</dialog>; }
export function Pagination({ page, total, limit, setPage }: { page: number; total: number; limit: number; setPage: (page:number)=>void }) { return <div className="pagination"><span>{total ? `${(page-1)*limit+1}–${Math.min(page*limit,total)} of ${total}` : '0 records'}</span><div><button className="button secondary small" disabled={page<=1} onClick={()=>setPage(page-1)}>← Previous</button><span className="page-number">Page {page}</span><button className="button secondary small" disabled={page*limit>=total} onClick={()=>setPage(page+1)}>Next →</button></div></div>; }
