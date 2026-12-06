// Makroslar: buyurtma kiritishda bir bosishda bir nechta mahsulot yoki xizmat qo'shadigan tugmalar.
// Avval ro'yxat (tartibini o'zgartirish mumkin); bosilgan makros alohida sahifada tahrirlanadi:
// nomi, bo'limi, mahsulotlar (tartibi bilan) va rasmlar. O'zgarish hamma qurilmaga tarqaladi.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import type { Product } from '../lib/catalog';
import { fmtN } from '../lib/format';
import { moveItem } from '../lib/listMove';
import { deleteMacro, isSavedMacro, macroPhotoUrl, saveMacro, saveMacroOrder } from '../lib/macros';
import { loadMacros, type Macro } from '../lib/order/draft';
import type { Section } from '../lib/order/model';
import { pickPhotos } from '../lib/photos';
import { Button, Loading, Note, Sheet } from '../ui/components';
import { confirmAsk } from '../ui/confirm';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { useTheme } from '../ui/ThemeContext';
import { Input } from './order/parts';
import { MacroSlideshow } from './MacroSlideshow';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'mahsulot', label: 'Xarajatlar' },
  { key: 'tikish', label: 'Tikish' },
  { key: 'ustanovka', label: 'O‘rnatish' },
];
const sectionLabel = (s: Section) => SECTIONS.find((x) => x.key === s)?.label ?? '';
let tmp = 0;

function useTone() {
  const { t } = useTheme();
  return (s: Section) => ({ mahsulot: t.teal, tikish: t.amber, ustanovka: t.purple }[s]);
}

export function MacrosSheet({ visible, onClose, products }: { visible: boolean; onClose: () => void; products: Product[]; onSaved?: (msg: string) => void }) {
  const [macros, setMacros] = useState<Macro[] | null>(null);
  const [edit, setEdit] = useState<Macro | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const flushRef = useRef<(() => Promise<void>) | null>(null);
  const reload = () => loadMacros().then(setMacros);
  useEffect(() => { if (visible) { setMsg(null); setEdit(null); void reload(); } }, [visible]);

  // Tahrirlashdan chiqishda — saqlanmay qolgan o'zgarish bo'lsa, avval saqlanadi
  const back = async () => {
    if (!edit) { onClose(); return; }
    await flushRef.current?.();
    flushRef.current = null;
    setEdit(null); void reload();
  };
  return (
    <Sheet visible={visible} onClose={back} title={edit ? (isSavedMacro(edit.id) ? edit.name || 'Makros' : 'Yangi makros') : 'Makroslar'}>
      {!macros ? <Loading /> : edit ? (
        <MacroEditor key={edit.id} initial={edit} products={products} position={macros.length} flushRef={flushRef}
          onDone={(text) => { flushRef.current = null; setEdit(null); setMsg({ tone: 'ok', text }); void reload(); }} />
      ) : (
        <MacroList macros={macros} products={products} msg={msg}
          onOpen={(m) => { setMsg(null); setEdit(m); }}
          onNew={() => { setMsg(null); setEdit({ id: `new-${++tmp}`, name: '', section: 'mahsulot', product_ids: [], photos: [] }); }}
          onMove={async (i, dir) => {
            const next = moveItem(macros, i, dir);
            setMacros(next);
            const e = await saveMacroOrder(next.map((m) => m.id));
            if (e) { setMsg({ tone: 'error', text: e }); void reload(); }
          }} />
      )}
    </Sheet>
  );
}

function MacroList({ macros, products, msg, onOpen, onNew, onMove }: {
  macros: Macro[]; products: Product[]; msg: { tone: 'ok' | 'error'; text: string } | null;
  onOpen: (m: Macro) => void; onNew: () => void; onMove: (i: number, dir: -1 | 1) => void;
}) {
  const { t } = useTheme();
  const tone = useTone();
  return (
    <>
      <Button label="Yangi makros" icon="plus" onPress={onNew} />
      <Text style={{ fontSize: 13, color: t.muted, lineHeight: 19 }}>
        Makros — tayyor to‘plam. Buyurtma kiritayotganda bo‘lim yonidagi tugma bosilsa, shu mahsulotlar miqdori bo‘sh holda qo‘shiladi. Tahrirlash uchun makrosni bosing.
      </Text>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      {macros.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 18 }}>
          <Icon name="zap" color={t.muted} size={26} />
          <Text style={{ fontSize: 14, fontWeight: '700', color: t.text }}>Hali makros yo‘q</Text>
          <Text style={{ fontSize: 12, color: t.muted }}>“Yangi makros” tugmasi bilan birinchisini qo‘shing.</Text>
        </View>
      ) : (
        <View style={{ borderRadius: 14, borderWidth: 1, borderColor: t.border, overflow: 'hidden' }}>
          {macros.map((m, i) => {
            const count = m.product_ids.filter((id) => products.some((p) => p.id === id)).length;
            return (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: t.divider, backgroundColor: t.card }}>
                <View style={{ width: 4, alignSelf: 'stretch', backgroundColor: tone(m.section) }} />
                <Pressable accessibilityRole="button" accessibilityLabel={`${m.name} — tahrirlash`} onPress={() => onOpen(m)}
                  style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 10, paddingVertical: 10, opacity: pressed ? 0.85 : 1 })}>
                  <View style={{ width: 44, height: 44, borderRadius: 10, overflow: 'hidden', backgroundColor: t.greyLight, alignItems: 'center', justifyContent: 'center' }}>
                    {m.photos[0] ? <Image source={{ uri: macroPhotoUrl(m.photos[0]) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                      : <Icon name="zap" color={tone(m.section)} size={20} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: t.text }} numberOfLines={1}>{m.name}</Text>
                    <Text style={{ fontSize: 12, color: t.muted }} numberOfLines={1}>{sectionLabel(m.section)} · {count} ta {m.section === 'mahsulot' ? 'mahsulot' : 'xizmat'}</Text>
                    {m.photos.length > 0 && <Text style={{ fontSize: 12, color: t.muted }} numberOfLines={1}>{m.photos.length} ta rasm</Text>}
                  </View>
                </Pressable>
                <MoveButtons i={i} n={macros.length} label={m.name} onMove={(dir) => onMove(i, dir)} />
              </View>
            );
          })}
        </View>
      )}
    </>
  );
}

/** Tepaga / pastga tugmalari */
function MoveButtons({ i, n, label, onMove, small }: { i: number; n: number; label: string; onMove: (dir: -1 | 1) => void; small?: boolean }) {
  const { t } = useTheme();
  const size = small ? 34 : 38;
  const btn = (dir: -1 | 1) => {
    const off = dir === -1 ? i === 0 : i === n - 1;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${dir === -1 ? 'tepaga' : 'pastga'}`} accessibilityState={{ disabled: off }}
        disabled={off} onPress={() => onMove(dir)}
        style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.25 : 1 }}>
        <View style={{ transform: [{ rotate: dir === -1 ? '-90deg' : '90deg' }] }}><Icon name="chevron" color={t.teal} size={18} strokeWidth={2.2} /></View>
      </Pressable>
    );
  };
  return <View style={{ flexDirection: 'row' }}>{btn(-1)}{btn(1)}</View>;
}

type Saved = { id: string | null; photos: string[]; key: string };
const keyOf = (m: Macro, ids: string[]) => JSON.stringify([m.name.trim(), m.section, ids, m.photos]);

function MacroEditor({ initial, products, position, flushRef, onDone }: {
  initial: Macro; products: Product[]; position: number; flushRef: { current: (() => Promise<void>) | null }; onDone: (msg: string) => void;
}) {
  const { t } = useTheme();
  const tone = useTone();
  const [m, setM] = useState<Macro>(initial);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error' | 'muted'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<number | null>(null);

  const pool = products.filter((p) => p.section === m.section);
  const attached = m.product_ids.map((id) => pool.find((p) => p.id === id)).filter((p): p is Product => !!p);
  const free = pool.filter((p) => !m.product_ids.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  const color = tone(m.section);
  const attachedIds = attached.map((p) => p.id);

  // ---- Avtomatik saqlash: o'zgarishdan 0,7 soniya keyin; saqlashlar ketma-ket (bir vaqtda bittasi) ----
  const saved = useRef<Saved>({ id: isSavedMacro(initial.id) ? initial.id : null, photos: initial.photos, key: keyOf(initial, initial.product_ids) });
  const latest = useRef({ m, ids: attachedIds });
  latest.current = { m, ids: attachedIds };
  const chain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const saveNow = useCallback(() => {
    chain.current = chain.current.then(async () => {
      const { m: cur, ids } = latest.current;
      const key = keyOf(cur, ids);
      if (!cur.name.trim() || key === saved.current.key) return;
      setStatus({ tone: 'muted', text: 'Saqlanmoqda…' });
      const r = await saveMacro({ ...cur, id: saved.current.id ?? cur.id, product_ids: ids }, saved.current.photos, position);
      if (r.error !== null) { setStatus({ tone: 'error', text: r.error }); return; }
      // Yuklangan rasmlar endi serverdagi manzil bilan (qayta yuklanmasin)
      const map = new Map(cur.photos.map((p, i) => [p, r.photos[i]]));
      const photos = cur.photos.map((p) => map.get(p) ?? p);
      saved.current = { id: r.id, photos: r.photos, key: keyOf({ ...cur, photos }, ids) };
      setM((x) => ({ ...x, photos: x.photos.map((p) => map.get(p) ?? p) }));
      setStatus({ tone: 'ok', text: 'Saqlandi' });
    });
    return chain.current;
  }, [position]);

  useEffect(() => {
    if (keyOf(m, attachedIds) === saved.current.key) return;
    if (!m.name.trim()) { setStatus({ tone: 'error', text: 'Makrosga nom bering — nomsiz saqlanmaydi' }); return; }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void saveNow(); }, 700);
    return () => { if (timer.current) clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m]);

  useEffect(() => {
    flushRef.current = async () => { if (timer.current) clearTimeout(timer.current); await saveNow(); };
  }, [flushRef, saveNow]);

  const setSection = (s: Section) => {
    // Boshqa bo'limga o'tganda, u bo'limga tegishli bo'lmagan mahsulotlar olib tashlanadi
    setM((x) => ({ ...x, section: s, product_ids: x.product_ids.filter((id) => products.find((p) => p.id === id)?.section === s) }));
  };
  const moveProduct = (id: string, dir: -1 | 1) => setM((x) => {
    const ids = x.product_ids.filter((pid) => pool.some((p) => p.id === pid));
    return { ...x, product_ids: moveItem(ids, ids.indexOf(id), dir) };
  });
  const addPhotos = (source: 'library' | 'camera') => {
    pickPhotos(source).then((list) => { if (list.length) setM((x) => ({ ...x, photos: [...x.photos, ...list] })); })
      .catch((e) => setStatus({ tone: 'error', text: e instanceof Error ? e.message : 'Rasm olinmadi' }));
  };
  const remove = async () => {
    if (!(await confirmAsk(`“${m.name || 'Nomsiz makros'}” o‘chirilsinmi?`, 'O‘chirish'))) return;
    if (timer.current) clearTimeout(timer.current);
    await chain.current;
    const id = saved.current.id;
    if (!id) { onDone('Makros o‘chirildi'); return; }
    setBusy(true);
    const e = await deleteMacro({ ...m, id });
    setBusy(false);
    if (e) setStatus({ tone: 'error', text: e }); else onDone(`“${m.name}” o‘chirildi`);
  };

  return (
    <>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: color }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Input accessibilityLabel="Makros nomi" placeholder="Makros nomi" value={m.name} maxLength={40} onChangeText={(v) => setM((x) => ({ ...x, name: v }))} />
        </View>
        <View style={{ width: 120 }}>
          <Select compact accessibilityLabel="Bo‘lim" value={m.section} options={SECTIONS.map((x) => ({ key: x.key, label: x.label }))} onChange={setSection} />
        </View>
      </View>

      <Text style={{ fontSize: 14, fontWeight: '800', color: t.text, marginTop: 4 }}>{m.section === 'mahsulot' ? 'Mahsulotlar' : 'Xizmatlar'}</Text>
      <View style={{ borderRadius: 10, backgroundColor: t.input, overflow: 'hidden' }}>
        {attached.length === 0 ? (
          <Text style={{ fontSize: 13, color: t.muted, padding: 12 }}>Hali qo‘shilmagan</Text>
        ) : attached.map((p, j) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10, minHeight: 48, borderTopWidth: j ? 1 : 0, borderTopColor: t.divider }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>{j + 1}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: t.text }} numberOfLines={1}>{p.name}</Text>
              <Text style={{ fontSize: 11, color: t.muted }}>{fmtN(p.price)} so‘m / {p.unit}</Text>
            </View>
            <MoveButtons small i={j} n={attached.length} label={p.name} onMove={(dir) => moveProduct(p.id, dir)} />
            <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}ni olib tashlash`}
              onPress={() => setM((x) => ({ ...x, product_ids: x.product_ids.filter((id) => id !== p.id) }))}
              style={{ width: 36, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="close" color={t.muted} size={16} />
            </Pressable>
          </View>
        ))}
      </View>
      {free.length > 0 ? (
        <Select accessibilityLabel="Qo‘shish" value="" placeholder={`+ ${m.section === 'mahsulot' ? 'Mahsulot' : 'Xizmat'} qo‘shish`}
          options={free.map((p) => ({ key: p.id, label: p.name }))} onChange={(id) => setM((x) => ({ ...x, product_ids: [...x.product_ids, id] }))} />
      ) : pool.length === 0 ? <Text style={{ fontSize: 12, color: t.muted }}>Katalogda bu bo‘limda mahsulot yo‘q.</Text> : null}

      <Text style={{ fontSize: 14, fontWeight: '800', color: t.text, marginTop: 4 }}>Rasmlar</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {m.photos.map((p, i) => (
          <View key={`${i}-${p.slice(-24)}`} style={{ width: '31.5%' }}>
            <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Rasm ${i + 1}`} onPress={() => setView(i)}
              style={{ aspectRatio: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: t.greyLight, borderWidth: 1, borderColor: t.border }}>
              <Image source={{ uri: macroPhotoUrl(p) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Rasmni olib tashlash" onPress={() => setM((x) => ({ ...x, photos: x.photos.filter((_, j) => j !== i) }))}
              style={{ position: 'absolute', top: 5, right: 5, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="close" color="#ffffff" size={14} strokeWidth={2.4} />
            </Pressable>
          </View>
        ))}
        <PickTile icon="image" label="Galereyadan rasm qo‘shish" onPress={() => addPhotos('library')} />
        <PickTile icon="camera" label="Kamerada rasm olish" onPress={() => addPhotos('camera')} />
      </View>

      {status && <Note tone={status.tone}>{status.text}</Note>}
      {(saved.current.id || isSavedMacro(initial.id)) && <Button kind="danger" icon="trash" label="Makrosni o‘chirish" onPress={remove} disabled={busy} />}
      <MacroSlideshow title={m.name} photos={m.photos} index={view} onClose={() => setView(null)} />
    </>
  );
}

/** Rasm qo'shish: faqat belgi (yozuvsiz), rasm kataklari bilan bir o'lchamda */
function PickTile({ icon, label, onPress }: { icon: 'image' | 'camera'; label: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ width: '31.5%', aspectRatio: 1, borderRadius: 10, borderWidth: 1, borderColor: t.teal, backgroundColor: t.tealLight,
        alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
      <Icon name={icon} color={t.teal} size={30} />
    </Pressable>
  );
}
