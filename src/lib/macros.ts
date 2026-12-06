// ============================================================
// Makroslar: saqlash, o'chirish, tartib va rasmlar (Storage: macro-photos — ochiq havola)
// ============================================================
import { dataToBytes, isNetworkError } from './offline';
import type { Macro } from './order/draft';
import { supabase } from './supabase';

const BUCKET = 'macro-photos';
export const macroPhotoUrl = (path: string) => (path.startsWith('data:') ? path : supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);

const errText = (e: unknown) => {
  if (isNetworkError(e)) return 'Internet yo‘q — makroslar internet bilan saqlanadi.';
  const m = (e as { message?: string })?.message ?? 'Xato';
  if (/photos|macro-photos|bucket/i.test(m)) return 'Makros rasmlari uchun 0025 SQL hali Run qilinmagan.';
  return m;
};
const uuid = () => {
  const g = globalThis.crypto as Crypto | undefined;
  if (g?.randomUUID) return g.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });
};
export const isSavedMacro = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/**
 * Makrosni saqlaydi. photos ichida "data:" bilan boshlanganlari — yangi rasmlar (yuklanadi),
 * qolganlari — avvalgi rasmlar manzili. Olib tashlangan eski rasmlar Storage'dan o'chiriladi.
 * Natija: saqlangan id va rasmlar manzili (yangi makros bo'lsa — id shu yerda yaratiladi).
 */
export async function saveMacro(m: Macro, before: string[], sortOrder: number): Promise<{ error: string } | { error: null; id: string; photos: string[] }> {
  try {
    const id = isSavedMacro(m.id) ? m.id : uuid();
    const paths: string[] = [];
    for (const p of m.photos) {
      if (!p.startsWith('data:')) { paths.push(p); continue; }
      const path = `${id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const mime = /^data:(image\/[a-z+.-]+);/i.exec(p)?.[1] ?? 'image/jpeg';
      const { error } = await supabase.storage.from(BUCKET).upload(path, dataToBytes(p), { contentType: mime, upsert: false });
      if (error) return { error: errText(error) };
      paths.push(path);
    }
    const row = { name: m.name.trim().slice(0, 40), section: m.section, product_ids: m.product_ids, photos: paths };
    const { error } = isSavedMacro(m.id)
      ? await supabase.from('macros').update(row).eq('id', id)
      : await supabase.from('macros').insert({ ...row, id, kind: 'custom', sort_order: sortOrder });
    if (error) return { error: errText(error) };
    const gone = before.filter((p) => !paths.includes(p));
    if (gone.length) void supabase.storage.from(BUCKET).remove(gone).catch(() => {});
    return { error: null, id, photos: paths };
  } catch (e) { return { error: errText(e) }; }
}

export async function deleteMacro(m: Macro): Promise<string | null> {
  try {
    const { error } = await supabase.from('macros').update({ deleted_at: new Date().toISOString() }).eq('id', m.id);
    return error ? errText(error) : null;
  } catch (e) { return errText(e); }
}

/** Makroslar tartibi: ro'yxatdagi o'rni bo'yicha sort_order */
export async function saveMacroOrder(ids: string[]): Promise<string | null> {
  try {
    for (const [i, id] of ids.entries()) {
      const { error } = await supabase.from('macros').update({ sort_order: i }).eq('id', id);
      if (error) return errText(error);
    }
    return null;
  } catch (e) { return errText(e); }
}
