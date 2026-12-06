// ============================================================
// Xarid ro'yxati: serverdan o'qish, telefonda saqlash (internetsiz ko'rish),
// "olindi" belgilari va qo'lda qo'shilganlar (internet bo'lmasa navbatga qo'yiladi).
// ============================================================
import { useEffect, useState } from 'react';
import { cacheGet, cacheSet, isNetworkError, onOutboxChange, onSynced, pendingOps, perform, setOnline } from './offline';
import { applyPurchaseOps, type ManualItem, type NeedItem, type PurchaseOp } from './purchaseModel';
import { supabase } from './supabase';

type Data = { needs: NeedItem[]; manual: ManualItem[] };
const store: { server: Data | null; error: string; refs: number } = { server: null, error: '', refs: 0 };
let optimistic: PurchaseOp[] = [];
let view: Data | null = null;
const listeners = new Set<() => void>();
let channel: ReturnType<typeof supabase.channel> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

const isPurchaseOp = (o: { kind: string }) => o.kind.startsWith('purchase_');
function recompute() {
  view = store.server ? applyPurchaseOps(store.server.needs, store.server.manual, [...pendingOps().filter(isPurchaseOp), ...optimistic]) : null;
  listeners.forEach((f) => f());
}
onOutboxChange(recompute);
onSynced(() => { if (store.refs > 0) void reloadPurchases(); });

const num = (v: unknown) => Number(v ?? 0) || 0;
const NO_SQL = 'Xarid ro‘yxati uchun 0022 SQL hali Run qilinmagan (Supabase SQL Editor).';

async function fetchData(): Promise<Data> {
  const [n, m] = await Promise.all([
    supabase.rpc('purchase_needs'),
    supabase.from('purchase_list').select('id, name, qty, unit, note, done_at').is('deleted_at', null).order('created_at'),
  ]);
  const e = n.error ?? m.error;
  if (e) {
    if (/purchase_needs|purchase_list|schema cache|does not exist/i.test(e.message ?? '')) throw new Error(NO_SQL);
    throw e;
  }
  const needs = ((n.data ?? []) as NeedItem[]).map((i) => ({ ...i, qty: num(i.qty), bought: num(i.bought) }));
  const manual = ((m.data ?? []) as ManualItem[]).map((x) => ({ ...x, qty: x.qty == null ? null : num(x.qty) }));
  return { needs, manual };
}

let seq = 0;
export async function reloadPurchases() {
  const my = ++seq;
  try {
    const d = await fetchData();
    if (my !== seq) return;
    store.server = d; store.error = '';
    void cacheSet('purchases', d);
  } catch (e) {
    if (my !== seq) return;
    if (isNetworkError(e)) { setOnline(false); store.error = ''; }
    else store.error = e instanceof Error ? e.message : (e as { message?: string }).message ?? 'Xato';
    if (!store.server) store.server = { needs: [], manual: [] };
  }
  recompute();
}
const scheduleReload = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { void reloadPurchases(); }, 300); };

/** Xarid ro'yxati: istalgan qurilmadagi o'zgarish darhol ko'rinadi; internetsiz oxirgi nusxa */
export function usePurchases() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    listeners.add(f);
    store.refs++;
    if (!store.server) cacheGet<Data>('purchases').then((c) => { if (c && !store.server) { store.server = c; recompute(); } });
    void reloadPurchases();
    if (!channel) {
      channel = supabase.channel('purchases');
      for (const table of ['purchase_list', 'purchase_marks', 'order_items', 'order_steps', 'orders']) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, scheduleReload);
      }
      channel.subscribe();
    }
    return () => {
      listeners.delete(f);
      store.refs--;
      if (store.refs <= 0 && channel) { supabase.removeChannel(channel); channel = null; }
    };
  }, []);
  return { data: view, error: store.error, reload: reloadPurchases };
}

// ---- Amallar: bosilgan zahoti ekranda ko'rinadi; internet bo'lmasa navbatga ----
async function act(op: PurchaseOp, label: string): Promise<{ error: string | null; queued?: boolean }> {
  optimistic = [...optimistic, op];
  recompute();
  const drop = () => { optimistic = optimistic.filter((x) => x !== op); recompute(); };
  try {
    const r = await perform(op, label);
    if (r.queued) drop();
    else { await reloadPurchases(); drop(); }
    return { error: null, queued: r.queued };
  } catch (e) {
    drop();
    return { error: e instanceof Error ? e.message : 'Xato' };
  }
}

export const markBought = (items: { id: string; qty: number }[], on: boolean, label: string) =>
  act({ kind: 'purchase_mark', items, on }, `Xarid: ${label}`);
export const saveManual = (x: { id?: string; name: string; qty: number | null; unit: string | null; note: string | null }) =>
  act({ kind: 'purchase_save', id: x.id ?? randomId(), name: x.name.trim(), qty: x.qty, unit: x.unit, note: x.note?.trim() || null }, `Xarid: ${x.name.trim()}`);
export const setManualDone = (id: string, done: boolean, name: string) =>
  act({ kind: 'purchase_done', id, done, at: new Date().toISOString() }, `Xarid: ${name}`);
export const deleteManual = (ids: string[]) => act({ kind: 'purchase_del', ids }, 'Xarid: o‘chirish');

function randomId() {
  const g = globalThis.crypto as Crypto | undefined;
  if (g?.randomUUID) return g.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });
}
