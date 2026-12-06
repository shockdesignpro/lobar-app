// ============================================================
// Mijozlar bazasi: hisob-kitob va qidiruv (React'ga bog'liq emas — tests/clients.test.ts)
// ============================================================

export type Client = { id: string; name: string; phone: string | null; address: string | null; note: string | null; created_at: string };
export type OrderLite = {
  id: string; client_id?: string | null; total: number | null; created_at: string;
  payments: { amount: number }[];
};
export type ClientRow = Client & { orders: number; total: number; paid: number; debt: number; last: string | null };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Mijozlar va ularning buyurtmalari bo'yicha jami. Buyurtmasi yo'q (hammasi o'chirilgan) mijoz ko'rsatilmaydi. */
export function buildClients(clients: Client[], orders: OrderLite[]): ClientRow[] {
  const by = new Map<string, OrderLite[]>();
  for (const o of orders) if (o.client_id) by.set(o.client_id, [...(by.get(o.client_id) ?? []), o]);
  return clients
    .map((c) => {
      const list = by.get(c.id) ?? [];
      let total = 0, paid = 0, debt = 0;
      for (const o of list) {
        const t = o.total ?? 0, p = o.payments.reduce((n, x) => n + x.amount, 0);
        total += t; paid += p; debt += Math.max(0, t - p);
      }
      const last = list.map((o) => o.created_at).sort().pop() ?? null;
      return { ...c, orders: list.length, total: r2(total), paid: r2(paid), debt: r2(debt), last };
    })
    .filter((c) => c.orders > 0)
    .sort((a, b) => (b.last ?? '').localeCompare(a.last ?? ''));
}

const low = (s: string | null | undefined) => (s ?? '').toLocaleLowerCase('uz').replace(/[‘’ʻʼ`']/g, "'").trim();
/** +998 dan keyingi raqamlar */
export const localDigits = (phone: string | null | undefined) => (phone ?? '').replace(/\D/g, '').replace(/^998/, '');

/** Ro'yxatdagi qidiruv: ism, telefon (istalgan qismi) yoki manzil */
export function searchClients(rows: ClientRow[], q: string): ClientRow[] {
  const text = low(q);
  if (!text) return rows;
  const digits = q.replace(/\D/g, '').replace(/^998(?=\d{3})/, '');
  return rows.filter((c) => low(c.name).includes(text) || low(c.address).includes(text)
    || (digits.length >= 2 && localDigits(c.phone).includes(digits)));
}

/**
 * Yangi buyurtmada taklif: telefon (kamida 3 raqam) yoki ism (kamida 2 harf) bo'yicha.
 * Kiritilgan ma'lumot biror mijozga to'liq mos bo'lsa — taklif chiqmaydi.
 */
export function suggestClients(rows: ClientRow[], name: string, phone: string, limit = 4): ClientRow[] {
  const digits = localDigits(phone);
  const n = low(name);
  if (digits.length === 9 && rows.some((c) => localDigits(c.phone) === digits && low(c.name) === n)) return [];
  let list: ClientRow[] = [];
  if (digits.length >= 3) list = rows.filter((c) => localDigits(c.phone).startsWith(digits));
  else if (n.length >= 2) list = rows.filter((c) => low(c.name).split(/\s+/).some((w) => w.startsWith(n)) || low(c.name).startsWith(n));
  return list.slice(0, limit);
}

/** "+998901234567" → "+998 90 123 45 67" */
export function phoneText(phone: string | null): string {
  const d = localDigits(phone);
  if (d.length !== 9) return phone ?? '';
  return `+998 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7)}`;
}
