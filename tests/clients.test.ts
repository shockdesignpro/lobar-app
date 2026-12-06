// Ishga tushirish: node --experimental-strip-types tests/clients.test.ts
import * as C from '../src/lib/clientsModel.ts';

let fails = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { fails++; console.log(`✗ ${name}\n   kutilgan: ${w}\n   chiqdi:   ${g}`); } else console.log(`✓ ${name}`);
};

const cl = (id: string, name: string, phone: string | null, address = 'Toshkent'): C.Client =>
  ({ id, name, phone, address, note: null, created_at: '2026-01-01' });
const clients = [
  cl('a', 'Aziza Karimova', '+998901112233', 'Chilonzor 5'),
  cl('b', 'Bobur Aliyev', '+998935554433', 'Yunusobod'),
  cl('c', 'O‘tkir', null),
  cl('d', 'Eski mijoz', '+998977777777'),     // buyurtmasi yo'q (o'chirilgan)
];
const o = (id: string, client: string, total: number, paid: number[], at: string): C.OrderLite =>
  ({ id, client_id: client, total, created_at: at, payments: paid.map((amount) => ({ amount })) });
const orders = [
  o('1', 'a', 1_000_000, [400_000], '2026-11-01'),
  o('2', 'a', 500_000, [500_000], '2026-12-01'),
  o('3', 'b', 2_000_000, [2_000_000], '2026-10-01'),
  o('4', 'c', 300_000, [], '2026-12-05'),
  o('5', 'b', 700_000, [800_000], '2026-09-01'),    // ortiqcha to'langan: qarz manfiy bo'lmaydi
];

const rows = C.buildClients(clients, orders);
eq('buyurtmasiz mijoz ko‘rinmaydi, oxirgi buyurtma bo‘yicha tartib', rows.map((r) => r.id), ['c', 'a', 'b']);
const a = rows.find((r) => r.id === 'a')!;
eq('Aziza: 2 buyurtma, jami, to‘langan, qarz', [a.orders, a.total, a.paid, a.debt], [2, 1_500_000, 900_000, 600_000]);
eq('ortiqcha to‘lov qarzni kamaytirmaydi', rows.find((r) => r.id === 'b')!.debt, 0);

eq('qidiruv: ism', C.searchClients(rows, 'aziz').map((r) => r.id), ['a']);
eq('qidiruv: telefon qismi', C.searchClients(rows, '555 44').map((r) => r.id), ['b']);
eq('qidiruv: +998 bilan', C.searchClients(rows, '+998 90 111').map((r) => r.id), ['a']);
eq('qidiruv: manzil', C.searchClients(rows, 'yunus').map((r) => r.id), ['b']);
eq('qidiruv: o‘ / o\' farqi yo‘q', C.searchClients(rows, "o'tk").map((r) => r.id), ['c']);

eq('taklif: telefon boshi', C.suggestClients(rows, '', '+99890111').map((r) => r.id), ['a']);
eq('taklif: 2 ta raqam kam', C.suggestClients(rows, '', '+99890').map((r) => r.id), []);
eq('taklif: ism (familya boshi ham)', C.suggestClients(rows, 'ali', '+998').map((r) => r.id), ['b']);
eq('taklif: to‘liq mos — chiqmaydi', C.suggestClients(rows, 'Aziza Karimova', '+998901112233').map((r) => r.id), []);
eq('telefon ko‘rinishi', [C.phoneText('+998901112233'), C.phoneText(null), C.phoneText('123')], ['+998 90 111 22 33', '', '123']);

if (fails) { console.log(`\n${fails} ta xato`); process.exit(1); }
console.log('\nHammasi to‘g‘ri');
