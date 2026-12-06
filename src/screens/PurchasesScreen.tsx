// Xarid ro'yxati: faol buyurtmalardagi mahsulotlar (mahsulot bo'yicha jamlangan) + qo'lda qo'shilganlar.
// "Olindi" belgisi qo'yilsa, pastdagi "Olindi" bo'limiga tushadi; qaytarib olish mumkin.
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { UNITS } from '../lib/catalog';
import { calcNumber } from '../lib/format';
import { buildLists, markItems, qtyText, type Group, type Line, type ManualItem } from '../lib/purchaseModel';
import { deleteManual, markBought, saveManual, setManualDone, usePurchases } from '../lib/purchases';
import { Button, Card, Field, Intro, Loading, Note, Sheet } from '../ui/components';
import { confirmAsk } from '../ui/confirm';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { useSnack } from '../ui/SnackContext';
import { useTheme } from '../ui/ThemeContext';
import { EmptyCard, SectionTitle } from './home/CompactOrder';

const dm = (iso: string | null) => (iso ? iso.split('-').slice(1).reverse().join('.') : '');
const orderNo = (n: number | null) => (n ? `№${String(n).padStart(4, '0')}` : '№—');

export function PurchasesScreen() {
  const { t } = useTheme();
  const snack = useSnack();
  const { data, error } = usePurchases();
  const lists = useMemo(() => (data ? buildLists(data.needs, data.manual) : null), [data]);
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<ManualItem | 'new' | null>(null);

  const done = (r: { error: string | null; queued?: boolean }, text: string, undo?: () => void) => {
    if (r.error) snack(r.error);
    else snack(r.queued ? `${text} (internet qaytganda yuboriladi)` : text, undo ? { label: 'Bekor qilish', run: undo } : undefined);
  };

  const check = async (g: Group, on: boolean) => {
    if (g.type === 'manual') {
      done(await setManualDone(g.item.id, on, g.name), on ? `${g.name} — olindi` : `${g.name} — qaytarildi`,
        () => { void setManualDone(g.item.id, !on, g.name); });
      return;
    }
    const items = markItems(g.lines);
    done(await markBought(items, on, g.name), on ? `${g.name} — olindi` : `${g.name} — qaytarildi`,
      () => { void markBought(items, !on, g.name); });
  };
  const checkLine = async (l: Line, on: boolean) => {
    const items = markItems([l]);
    done(await markBought(items, on, l.name), on ? `${l.name} (${orderNo(l.order_no)}) — olindi` : `${l.name} (${orderNo(l.order_no)}) — qaytarildi`);
  };
  const remove = async (m: ManualItem) => {
    if (!(await confirmAsk(`“${m.name}” ro‘yxatdan o‘chirilsinmi?`, 'O‘chirish'))) return;
    done(await deleteManual([m.id]), 'O‘chirildi');
  };
  const clearDone = async () => {
    const ids = (data?.manual ?? []).filter((m) => m.done_at).map((m) => m.id);
    if (!ids.length || !(await confirmAsk(`Qo‘lda qo‘shilgan ${ids.length} ta olingan narsa ro‘yxatdan o‘chirilsinmi?`, 'Tozalash'))) return;
    done(await deleteManual(ids), 'Tozalandi');
  };

  if (!lists) return <Loading />;
  const orderCount = new Set(lists.pending.flatMap((g) => (g.type === 'order' ? g.lines.map((l) => l.order_id) : []))).size;
  const manualDone = lists.done.some((g) => g.type === 'manual');

  const rows = (list: Group[], isDone: boolean) => (
    <Card padded={false}>
      {list.map((g, i) => (
        <GroupRow key={g.key} g={g} done={isDone} first={i === 0} open={open === g.key}
          onToggle={() => setOpen(open === g.key ? null : g.key)} onCheck={() => check(g, !isDone)}
          onLine={(l) => checkLine(l, !isDone)} onEdit={(m) => setEdit(m)} onDelete={remove} />
      ))}
    </Card>
  );

  return (
    <>
      <Intro overline="XARID" title="Xarid ro‘yxati" sub="Faol buyurtmalardagi mahsulotlar o‘zi yig‘iladi. Boshqa kerakli narsani qo‘lda qo‘shing." />
      {error ? <Note tone="error">{error}</Note> : null}

      <View style={{ borderRadius: 15, backgroundColor: t.tealLight, padding: 18, gap: 4 }}>
        <Text style={{ fontSize: 13, color: t.teal, fontWeight: '600' }}>Olinishi kerak</Text>
        <Text style={{ fontSize: 28, fontWeight: '800', color: t.teal }}>{lists.pending.length} xil</Text>
        <Text style={{ fontSize: 13, color: t.text }}>
          {orderCount ? `${orderCount} ta buyurtma uchun` : 'Buyurtmalardan olinadigan narsa yo‘q'}{lists.done.length ? ` · olindi: ${lists.done.length}` : ''}
        </Text>
      </View>

      <Button label="Qo‘lda qo‘shish" icon="plus" onPress={() => setEdit('new')} />

      <SectionTitle title="Olinishi kerak" />
      {lists.pending.length ? rows(lists.pending, false)
        : <EmptyCard title="Hammasi olingan" text="Yangi buyurtma kiritilsa, uning mahsulotlari shu yerda chiqadi." />}

      {lists.done.length ? (<>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
          <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '800', color: t.text }}>Olindi</Text>
          {manualDone && (
            <Pressable accessibilityRole="button" onPress={clearDone} style={{ paddingVertical: 6, paddingLeft: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: t.teal }}>Tozalash</Text>
            </Pressable>
          )}
        </View>
        {rows(lists.done, true)}
        <Note>Buyurtmaning hamma mahsulotlari olinsa, unda “Sotib olindi” bosqichi o‘zi belgilanadi va u ro‘yxatdan chiqadi.</Note>
      </>) : null}

      {edit && (
        <ManualSheet item={edit === 'new' ? null : edit} onClose={() => setEdit(null)}
          onSave={async (x) => { setEdit(null); done(await saveManual(x), edit === 'new' ? 'Qo‘shildi' : 'Saqlandi'); }} />
      )}
    </>
  );
}

function CheckBox({ on, onPress, label, size = 26 }: { on: boolean; onPress: () => void; label: string; size?: number }) {
  const { t } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: t.teal, backgroundColor: on ? t.teal : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on && <Icon name="check" color={t.card} size={size - 10} strokeWidth={3} />}
      </View>
    </Pressable>
  );
}

function GroupRow({ g, done, first, open, onToggle, onCheck, onLine, onEdit, onDelete }: {
  g: Group; done: boolean; first: boolean; open: boolean; onToggle: () => void; onCheck: () => void;
  onLine: (l: Line) => void; onEdit: (m: ManualItem) => void; onDelete: (m: ManualItem) => void;
}) {
  const { t } = useTheme();
  const sub = g.type === 'order'
    ? `${g.orders} ta buyurtma${!done && g.nearest ? ` · ${g.orders > 1 ? 'eng yaqini' : 'topshirish'} ${dm(g.nearest)}` : ''}`
    : `Qo‘lda qo‘shilgan${g.item.note ? ` · ${g.item.note}` : ''}`;
  const strike = done ? { textDecorationLine: 'line-through' as const } : null;
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: t.divider }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: 6, paddingVertical: 4 }}>
        <CheckBox on={done} onPress={onCheck} label={done ? `${g.name}: qaytarish` : `${g.name}: olindi`} />
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle}
          style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[{ fontSize: 15, fontWeight: '700', color: done ? t.muted : t.text }, strike]} numberOfLines={1}>{g.name}</Text>
            <Text style={{ fontSize: 12, color: t.muted }} numberOfLines={1}>{sub}</Text>
          </View>
          {g.amount != null && <Text style={[{ fontSize: 15, fontWeight: '800', color: done ? t.muted : t.teal }, strike]}>{qtyText(g.amount, g.unit)}</Text>}
          <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}><Icon name="chevron" color={t.muted} size={18} /></View>
        </Pressable>
      </View>

      {open && g.type === 'order' && (
        <View style={{ paddingLeft: 10, paddingRight: 14, paddingBottom: 8 }}>
          {g.lines.map((l) => (
            <View key={l.item_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderTopWidth: 1, borderTopColor: t.divider }}>
              <CheckBox on={done} onPress={() => onLine(l)} size={20} label={`${orderNo(l.order_no)} ${l.client}: ${done ? 'qaytarish' : 'olindi'}`} />
              <View style={{ flex: 1, minWidth: 0, gap: 1, paddingVertical: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: t.text }} numberOfLines={1}>{orderNo(l.order_no)} · {l.client}</Text>
                <Text style={{ fontSize: 12, color: t.muted }} numberOfLines={1}>
                  {[l.room, l.color, l.ready_date ? `topshirish ${dm(l.ready_date)}` : null].filter(Boolean).join(' · ') || 'Umumiy'}
                </Text>
              </View>
              <Text style={{ fontSize: 13, fontWeight: '700', color: t.text }}>{qtyText(l.amount, g.unit)}</Text>
            </View>
          ))}
        </View>
      )}

      {open && g.type === 'manual' && (
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingBottom: 12 }}>
          <Button kind="soft" icon="edit" label="Tahrirlash" onPress={() => onEdit(g.item)} style={{ flex: 1 }} />
          <Button kind="danger" icon="trash" label="O‘chirish" onPress={() => onDelete(g.item)} style={{ flex: 1 }} />
        </View>
      )}
    </View>
  );
}

function ManualSheet({ item, onClose, onSave }: {
  item: ManualItem | null; onClose: () => void;
  onSave: (x: { id?: string; name: string; qty: number | null; unit: string | null; note: string | null }) => void;
}) {
  const { t } = useTheme();
  const [name, setName] = useState(item?.name ?? '');
  const [qty, setQty] = useState(item?.qty != null ? String(item.qty).replace('.', ',') : '');
  const [unit, setUnit] = useState(item?.unit ?? '__none');
  const [note, setNote] = useState(item?.note ?? '');
  const [err, setErr] = useState('');

  const save = () => {
    if (!name.trim()) { setErr('Nomini yozing. Masalan: Ip, igna, tugma'); return; }
    const n = calcNumber(qty);
    if (n == null || n < 0) { setErr('Miqdorni to‘g‘ri yozing. Masalan: 2,5'); return; }
    onSave({ id: item?.id, name, qty: n > 0 ? n : null, unit: unit === '__none' ? null : unit, note: note || null });
  };

  return (
    <Sheet visible onClose={onClose} title={item ? 'Tahrirlash' : 'Qo‘lda qo‘shish'}>
      <Field label="Nomi" placeholder="Masalan: Oq ip" value={name} onChangeText={setName} maxLength={80} />
      <Field label="Miqdori (ixtiyoriy)" placeholder="Masalan: 10" value={qty} onChangeText={setQty} keyboardType="decimal-pad" />
      <Select label="Birligi" value={unit} onChange={setUnit}
        options={[{ key: '__none', label: 'Birliksiz' }, ...UNITS.map((u) => ({ key: u.key, label: u.label }))]} />
      <Field label="Izoh (ixtiyoriy)" placeholder="Masalan: Chorsu bozoridan" value={note} onChangeText={setNote} maxLength={200} />
      {!!err && <Note tone="error">{err}</Note>}
      <Button label="Saqlash" onPress={save} />
      <Pressable accessibilityRole="button" onPress={onClose} style={{ alignItems: 'center', paddingVertical: 10 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: t.muted }}>Bekor qilish</Text>
      </Pressable>
    </Sheet>
  );
}
