// ============================================================
// Mijozlar bazasi: serverdan o'qish (internetsiz — oxirgi nusxa), tahrirlash
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { Linking } from 'react-native';
import { buildClients, localDigits, type Client, type ClientRow } from './clientsModel';
import { cacheGet, cacheSet, isNetworkError, setOnline } from './offline';
import { reloadOrders, useOrders } from './orders';
import { supabase } from './supabase';

const store: { list: Client[] | null; error: string; refs: number } = { list: null, error: '', refs: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
let channel: ReturnType<typeof supabase.channel> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

async function fetchClients(): Promise<Client[]> {
  const cols = 'id, name, phone, address, created_at';
  const q = (c: string) => supabase.from('clients').select(c).is('deleted_at', null);
  let r = await q(`${cols}, note`);
  // 0024 SQL hali Run qilinmagan bo'lsa — izohsiz
  if (r.error && /note/.test(r.error.message)) r = await q(cols);
  if (r.error) throw r.error;
  return ((r.data ?? []) as unknown as Client[]).map((c) => ({ ...c, note: c.note ?? null }));
}

let seq = 0;
export async function reloadClients() {
  const my = ++seq;
  try {
    const list = await fetchClients();
    if (my !== seq) return;
    store.list = list; store.error = '';
    void cacheSet('clients', list);
  } catch (e) {
    if (my !== seq) return;
    if (isNetworkError(e)) { setOnline(false); store.error = ''; }
    else store.error = (e as { message?: string }).message ?? 'Xato';
    if (!store.list) store.list = [];
  }
  emit();
}

/**
 * Mijozlar ro'yxati (buyurtmalari bo'yicha jami bilan).
 * FAQAT "hamma buyurtmalarni ko'rish" ruxsati borida chaqiriladi (useOrders(true) ishlatadi).
 */
export function useClients() {
  const [, force] = useState(0);
  const { items: orders } = useOrders(true);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    listeners.add(f);
    store.refs++;
    if (!store.list) cacheGet<Client[]>('clients').then((c) => { if (c && !store.list) { store.list = c; emit(); } });
    void reloadClients();
    if (!channel) {
      channel = supabase.channel('clients-list')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, () => {
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => { void reloadClients(); }, 300);
        })
        .subscribe();
    }
    return () => {
      listeners.delete(f);
      store.refs--;
      if (store.refs <= 0 && channel) { supabase.removeChannel(channel); channel = null; }
    };
  }, []);
  const list = store.list;
  const rows = useMemo<ClientRow[] | null>(() => (list && orders ? buildClients(list, orders) : null), [list, orders]);
  return { rows, orders, error: store.error };
}

export async function saveClient(c: { id: string; name: string; phone: string | null; address: string | null; note: string | null }): Promise<string | null> {
  try {
    const { error } = await supabase.rpc('update_client', { p: c });
    if (error) {
      if (isNetworkError(error)) return 'Internet yo‘q — mijozni tahrirlash internet bilan ishlaydi.';
      if (/update_client|schema cache/i.test(error.message)) return 'Mijozni tahrirlash uchun 0024 SQL hali Run qilinmagan.';
      return error.message;
    }
    await Promise.all([reloadClients(), reloadOrders()]);
    return null;
  } catch (e) {
    return isNetworkError(e) ? 'Internet yo‘q — mijozni tahrirlash internet bilan ishlaydi.' : (e as Error).message;
  }
}

export const callClient = (phone: string) => Linking.openURL(`tel:+998${localDigits(phone)}`).catch(() => {});
export const telegramClient = (phone: string) => Linking.openURL(`https://t.me/+998${localDigits(phone)}`).catch(() => {});
