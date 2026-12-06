// Ishga tushirish: node --experimental-strip-types tests/listmove.test.ts
import { moveItem } from '../src/lib/listMove.ts';

let fails = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { fails++; console.log(`✗ ${name}\n   kutilgan: ${w}\n   chiqdi:   ${g}`); } else console.log(`✓ ${name}`);
};
const l = ['a', 'b', 'c', 'd'];
eq('tepaga', moveItem(l, 2, -1), ['a', 'c', 'b', 'd']);
eq('pastga', moveItem(l, 0, 1), ['b', 'a', 'c', 'd']);
eq('eng tepadagi tepaga — o‘zgarmaydi', moveItem(l, 0, -1), l);
eq('eng pastdagi pastga — o‘zgarmaydi', moveItem(l, 3, 1), l);
eq('asl ro‘yxat o‘zgarmaydi', (moveItem(l, 1, 1), l), ['a', 'b', 'c', 'd']);
if (fails) { console.log(`\n${fails} ta xato`); process.exit(1); }
console.log('\nHammasi to‘g‘ri');
