// ============================================================
// Xarid ro'yxati: hisob-kitob mantiqi (React'ga bog'liq emas — tests/purchases.test.ts).
//  * Buyurtmalardagi mahsulot qatorlari mahsulot bo'yicha jamlanadi.
//  * Har qator: qty — buyurtmadagi miqdor, bought — "olindi" deb belgilangan miqdor.
//    Qolgani (qty − bought) "Olinishi kerak"da, olingani "Olindi"da turadi.
//  * Qo'lda qo'shilganlar alohida guruh bo'lib, nomi bo'yicha aralash tartiblanadi.
// ============================================================

export type NeedItem = {
  item_id: string; order_id: string; order_no: number | null; client: string; ready_date: string | null;
  product_id: string | null; name: string; unit: string | null; qty: number; bought: number;
  room: string | null; color: string | null; kind: 'deraza' | 'eshik' | null;
};
export type ManualItem = { id: string; name: string; qty: number | null; unit: string | null; note: string | null; done_at: string | null };

/** Guruhdagi bitta buyurtma qatori: amount — shu ro'yxatdagi miqdor (qolgan yoki olingan) */
export type Line = NeedItem & { amount: number };
export type Group =
  | { type: 'order'; key: string; name: string; unit: string; amount: number; lines: Line[]; orders: number; nearest: string | null }
  | { type: 'manual'; key: string; name: string; unit: string; amount: number | null; item: ManualItem };

export type PurchaseOp =
  | { kind: 'purchase_mark'; items: { id: string; qty: number }[]; on: boolean }
  | { kind: 'purchase_save'; id: string; name: string; qty: number | null; unit: string | null; note: string | null }
  | { kind: 'purchase_done'; id: string; done: boolean; at: string }
  | { kind: 'purchase_del'; ids: string[] };

/** 0.1 + 0.2 kabi xatolarsiz (3 xonagacha) */
export const round3 = (n: number) => Math.round(n * 1000) / 1000;

const keyOf = (i: NeedItem) => i.product_id ?? `${i.name.trim().toLocaleLowerCase()}|${i.unit ?? ''}`;
const byName = (a: { name: string }, b: { name: string }) =>
  String(a.name || '').localeCompare(String(b.name || ''), 'uz', { sensitivity: 'base', numeric: true });

function collect(items: NeedItem[], amountOf: (i: NeedItem) => number, prefix: string): Group[] {
  const map = new Map<string, Line[]>();
  for (const i of items) {
    const amount = round3(amountOf(i));
    if (!(amount > 0)) continue;
    const k = keyOf(i);
    map.set(k, [...(map.get(k) ?? []), { ...i, amount }]);
  }
  return [...map.entries()].map(([k, lines]) => {
    const dates = lines.map((l) => l.ready_date).filter((d): d is string => !!d).sort();
    return {
      type: 'order' as const, key: `${prefix}${k}`, name: lines[0].name, unit: lines[0].unit ?? '',
      amount: round3(lines.reduce((n, l) => n + l.amount, 0)), lines,
      orders: new Set(lines.map((l) => l.order_id)).size, nearest: dates[0] ?? null,
    };
  });
}

/** Ekrandagi ikki ro'yxat: "Olinishi kerak" va "Olindi" */
export function buildLists(needs: NeedItem[], manual: ManualItem[]): { pending: Group[]; done: Group[] } {
  const man = (m: ManualItem): Group => ({ type: 'manual', key: `m:${m.id}`, name: m.name, unit: m.unit ?? '', amount: m.qty, item: m });
  const pending = [
    ...collect(needs, (i) => Math.max(i.qty - i.bought, 0), 'p:'),
    ...manual.filter((m) => !m.done_at).map(man),
  ].sort(byName);
  const done = [
    ...collect(needs, (i) => Math.min(i.bought, i.qty), 'd:'),
    ...manual.filter((m) => !!m.done_at).map(man),
  ].sort(byName);
  return { pending, done };
}

/** "Olindi" belgisi uchun: guruhdagi qatorlar to'liq miqdori bilan */
export const markItems = (lines: NeedItem[]) => lines.map((l) => ({ id: l.item_id, qty: l.qty }));

/** Navbatdagi (yoki hali server tasdiqlamagan) o'zgarishlarni ro'yxat ustiga qo'yadi */
export function applyPurchaseOps(needs: NeedItem[], manual: ManualItem[], ops: readonly { kind: string }[]) {
  let n = needs, m = manual;
  for (const raw of ops) {
    const op = raw as PurchaseOp;
    switch (op.kind) {
      case 'purchase_mark': {
        const q = new Map(op.items.map((x) => [x.id, x.qty]));
        n = n.map((i) => (q.has(i.item_id) ? { ...i, bought: op.on ? q.get(i.item_id)! : 0 } : i));
        break;
      }
      case 'purchase_save': {
        const it = { id: op.id, name: op.name, qty: op.qty, unit: op.unit, note: op.note };
        m = m.some((x) => x.id === op.id) ? m.map((x) => (x.id === op.id ? { ...x, ...it } : x)) : [...m, { ...it, done_at: null }];
        break;
      }
      case 'purchase_done':
        m = m.map((x) => (x.id === op.id ? { ...x, done_at: op.done ? op.at : null } : x));
        break;
      case 'purchase_del': {
        const ids = new Set(op.ids);
        m = m.filter((x) => !ids.has(x.id));
        break;
      }
    }
  }
  return { needs: n, manual: m };
}

/** "24 m", "3 dona", "2,5 m" — birliksiz bo'lsa faqat son */
export function qtyText(n: number | null, unit: string): string {
  if (n == null) return '';
  const s = String(round3(n)).replace('.', ',');
  return unit ? `${s} ${unit}` : s;
}
