// Ishga tushirish: node --experimental-strip-types tests/purchases.test.ts
import * as P from '../src/lib/purchaseModel.ts';

let fails = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { fails++; console.log(`✗ ${name}\n   kutilgan: ${w}\n   chiqdi:   ${g}`); } else console.log(`✓ ${name}`);
};

const item = (id: string, order: string, no: number, name: string, qty: number, bought = 0, extra: Partial<P.NeedItem> = {}): P.NeedItem => ({
  item_id: id, order_id: order, order_no: no, client: `Mijoz ${no}`, ready_date: null, product_id: `p-${name}`, name, unit: 'm',
  qty, bought, room: 'Mehmonxona', color: 'Oq', kind: 'deraza', ...extra,
});

const needs: P.NeedItem[] = [
  item('a', 'o1', 1, 'Tyul', 6.2, 0, { ready_date: '2026-12-10' }),
  item('b', 'o2', 2, 'Tyul', 8.1, 0, { ready_date: '2026-12-08' }),
  item('c', 'o2', 2, 'Kolso', 40, 40, { unit: 'dona' }),
  item('d', 'o3', 3, 'Material', 10, 6),      // qisman olingan: 4 qoldi, 6 olindi
  item('e', 'o3', 3, 'Baget', 3.5, 0, { product_id: null }),
  item('f', 'o1', 1, 'Baget', 1.5, 0, { product_id: null }),
];
const manual: P.ManualItem[] = [
  { id: 'm1', name: 'Ip', qty: null, unit: null, note: 'oq', done_at: null },
  { id: 'm2', name: 'Igna', qty: 2, unit: 'dona', note: null, done_at: '2026-12-06T10:00:00Z' },
];

const l = P.buildLists(needs, manual);
eq('olinishi kerak — nomlar alifbo tartibida', l.pending.map((g) => g.name), ['Baget', 'Ip', 'Material', 'Tyul']);
const tyul = l.pending.find((g) => g.name === 'Tyul')!;
eq('Tyul jami (0.1 xatosiz)', tyul.amount, 14.3);
eq('Tyul: 2 ta buyurtma, eng yaqini', tyul.type === 'order' ? [tyul.orders, tyul.nearest] : null, [2, '2026-12-08']);
eq('product_id yo‘q — nomi+birligi bo‘yicha jamlanadi', l.pending.find((g) => g.name === 'Baget')!.amount, 5);
eq('qisman olingan: qolgani', l.pending.find((g) => g.name === 'Material')!.amount, 4);
eq('olindi ro‘yxati', l.done.map((g) => `${g.name}:${g.amount}`), ['Igna:2', 'Kolso:40', 'Material:6']);

// "Olindi" belgisi (navbatdagi o'zgarish ham darhol ko'rinadi)
const t1 = tyul.type === 'order' ? P.markItems(tyul.lines) : [];
eq('belgilash — to‘liq miqdor bilan', t1, [{ id: 'a', qty: 6.2 }, { id: 'b', qty: 8.1 }]);
let s = P.applyPurchaseOps(needs, manual, [{ kind: 'purchase_mark', items: t1, on: true }]);
let l2 = P.buildLists(s.needs, s.manual);
eq('Tyul olindi bo‘limiga tushdi', [l2.pending.some((g) => g.name === 'Tyul'), l2.done.find((g) => g.name === 'Tyul')?.amount], [false, 14.3]);
s = P.applyPurchaseOps(s.needs, s.manual, [{ kind: 'purchase_mark', items: [{ id: 'a', qty: 6.2 }], on: false }]);
l2 = P.buildLists(s.needs, s.manual);
eq('bitta buyurtmani qaytarish', [l2.pending.find((g) => g.name === 'Tyul')?.amount, l2.done.find((g) => g.name === 'Tyul')?.amount], [6.2, 8.1]);

// Miqdor keyin oshirilsa — faqat qo'shilgani qayta chiqadi
const grown = needs.map((i) => (i.item_id === 'c' ? { ...i, qty: 50 } : i));
eq('miqdor oshdi: qo‘shilgan qismi', P.buildLists(grown, []).pending.find((g) => g.name === 'Kolso')?.amount, 10);

// Qo'lda qo'shilganlar
s = P.applyPurchaseOps(needs, manual, [
  { kind: 'purchase_save', id: 'm3', name: 'Tugma', qty: 20, unit: 'dona', note: null },
  { kind: 'purchase_done', id: 'm1', done: true, at: '2026-12-06T11:00:00Z' },
  { kind: 'purchase_save', id: 'm2', name: 'Igna (katta)', qty: 3, unit: 'dona', note: null },
  { kind: 'purchase_del', ids: ['m2'] },
]);
eq('qo‘shish, olindi, tahrirlash, o‘chirish', s.manual.map((m) => `${m.name}:${m.done_at ? 'olindi' : 'kerak'}`), ['Ip:olindi', 'Tugma:kerak']);
eq('miqdor matni', [P.qtyText(14.3, 'm'), P.qtyText(2, ''), P.qtyText(null, 'm')], ['14,3 m', '2', '']);

if (fails) { console.log(`\n${fails} ta xato`); process.exit(1); }
console.log('\nHammasi to‘g‘ri');
