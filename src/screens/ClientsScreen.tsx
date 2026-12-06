// Mijozlar bazasi: ro'yxat (qidiruv, qarzdorlar) va bitta mijoz sahifasi
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { can, type Access } from '../lib/auth';
import { callClient, saveClient, telegramClient, useClients } from '../lib/clients';
import { localDigits, phoneText, searchClients, suggestClients as suggest, type ClientRow } from '../lib/clientsModel';
import { fmtN, fmtSom } from '../lib/format';
import { normalizePhone, phoneComplete, PHONE_PREFIX } from '../lib/order/model';
import { remaining } from '../lib/orders';
import { Button, Card, Chips, Field, Intro, Loading, Note, SearchBox, Sheet } from '../ui/components';
import { Icon } from '../ui/Icon';
import { useSnack } from '../ui/SnackContext';
import { useTheme } from '../ui/ThemeContext';
import { CompactOrder, EmptyCard, SectionTitle } from './home/CompactOrder';

function Letter({ name, size = 44 }: { name: string; size?: number }) {
  const { t } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.tealLight, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.42, fontWeight: '700', color: t.teal }}>{(name || 'M').trim().slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export function ClientsScreen({ onOpen }: { onOpen: (id: string) => void }) {
  const { t } = useTheme();
  const { rows, error } = useClients();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'debt'>('all');
  const list = useMemo(() => {
    if (!rows) return null;
    const base = filter === 'debt' ? rows.filter((c) => c.debt > 0).sort((a, b) => b.debt - a.debt) : rows;
    return searchClients(base, q);
  }, [rows, q, filter]);

  if (!rows || !list) return <Loading />;
  const debtors = rows.filter((c) => c.debt > 0);
  const debt = debtors.reduce((n, c) => n + c.debt, 0);

  return (
    <>
      <Intro overline="MIJOZLAR" title="Mijozlar bazasi" sub="Buyurtma kiritilganda mijoz o‘zi qo‘shiladi. Bosilsa — buyurtmalari, to‘lovlari va qarzi." />
      {error ? <Note tone="error">{error}</Note> : null}
      <View style={{ borderRadius: 15, backgroundColor: t.tealLight, padding: 18, gap: 4 }}>
        <Text style={{ fontSize: 13, color: t.teal, fontWeight: '600' }}>Mijozlar</Text>
        <Text style={{ fontSize: 28, fontWeight: '800', color: t.teal }}>{rows.length} ta</Text>
        <Text style={{ fontSize: 13, color: debt > 0 ? t.red : t.text, fontWeight: debt > 0 ? '700' : '400' }}>
          {debt > 0 ? `Qarz: ${fmtSom(debt)} · ${debtors.length} ta mijozda` : 'Qarzdor mijoz yo‘q'}
        </Text>
      </View>
      <SearchBox value={q} onChange={setQ} placeholder="Ism, telefon yoki manzil" />
      <Chips label="Saralash" value={filter} onChange={setFilter}
        items={[{ key: 'all', label: 'Hammasi' }, { key: 'debt', label: `Qarzi borlar${debtors.length ? ` (${debtors.length})` : ''}` }]} />
      {list.length ? (
        <Card padded={false}>
          {list.map((c, i) => (
            <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name} onPress={() => onOpen(c.id)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: t.divider, opacity: pressed ? 0.85 : 1 })}>
              <Letter name={c.name} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: t.text }} numberOfLines={1}>{c.name}</Text>
                {!!c.phone && <Text style={{ fontSize: 12, color: t.muted }} numberOfLines={1}>{phoneText(c.phone)}</Text>}
                <Text style={{ fontSize: 12, color: t.muted }} numberOfLines={1}>{c.orders} ta buyurtma</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                {c.debt > 0
                  ? (<><Text style={{ fontSize: 11, color: t.red }}>Qarz</Text><Text style={{ fontSize: 14, fontWeight: '800', color: t.red }}>{fmtN(c.debt)}</Text></>)
                  : (<><Text style={{ fontSize: 11, color: t.muted }}>Jami</Text><Text style={{ fontSize: 14, fontWeight: '800', color: t.teal }}>{fmtN(c.total)}</Text></>)}
              </View>
            </Pressable>
          ))}
        </Card>
      ) : <EmptyCard title={q ? 'Topilmadi' : 'Mijoz yo‘q'} text={q ? 'Boshqa so‘z bilan qidirib ko‘ring.' : 'Buyurtma kiritilganda mijoz shu yerda chiqadi.'} />}
    </>
  );
}

export function ClientScreen({ id, access, onOpenOrder }: { id: string; access: Access; onOpenOrder: (orderId: string) => void }) {
  const { t } = useTheme();
  const snack = useSnack();
  const { rows, orders } = useClients();
  const [editing, setEditing] = useState(false);
  if (!rows || !orders) return <Loading />;
  const c = rows.find((x) => x.id === id);
  if (!c) return <EmptyCard title="Mijoz topilmadi" text="Uning buyurtmalari o‘chirilgan bo‘lishi mumkin." />;
  const list = orders.filter((o) => o.client_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const hasPhone = localDigits(c.phone).length === 9;

  return (
    <>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Letter name={c.name} size={52} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '800', color: t.text }}>{c.name}</Text>
            {!!c.phone && <Text style={{ fontSize: 14, color: t.text }}>{phoneText(c.phone)}</Text>}
            {!!c.address && <Text style={{ fontSize: 13, color: t.muted }}>{c.address}</Text>}
          </View>
        </View>
        {!!c.note && (
          <View style={{ backgroundColor: t.amberLight, borderRadius: 10, padding: 10 }}>
            <Text style={{ fontSize: 13, color: t.amber, fontWeight: '600' }}>{c.note}</Text>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {hasPhone && <Button kind="soft" icon="phone" label="Qo‘ng‘iroq" onPress={() => callClient(c.phone!)} style={{ flex: 1 }} />}
          {hasPhone && <Button kind="soft" icon="send" label="Telegram" onPress={() => telegramClient(c.phone!)} style={{ flex: 1 }} />}
          {can(access, 'orders.edit') && <Button kind="soft" icon="edit" label="Tahrirlash" onPress={() => setEditing(true)} style={{ flex: 1 }} />}
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Stat label="Jami" value={c.total} color={t.text} />
        <Stat label="To‘langan" value={c.paid} color={t.teal} />
        <Stat label="Qarz" value={c.debt} color={c.debt > 0 ? t.red : t.muted} />
      </View>

      <SectionTitle title={`Buyurtmalar (${list.length})`} />
      {list.map((o) => <CompactOrder key={o.id} o={o} showMoney showDebt={remaining(o) > 0} onPress={() => onOpenOrder(o.id)} />)}

      {editing && <ClientSheet c={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); snack('Mijoz saqlandi'); }} />}
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  const { t } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, borderRadius: 15, padding: 12, gap: 4 }}>
      <Text style={{ fontSize: 12, color: t.muted }}>{label}</Text>
      <Text style={{ fontSize: 15, fontWeight: '800', color }} numberOfLines={1} adjustsFontSizeToFit>{fmtN(value)}</Text>
    </View>
  );
}

function ClientSheet({ c, onClose, onSaved }: { c: ClientRow; onClose: () => void; onSaved: () => void }) {
  const { t } = useTheme();
  const [name, setName] = useState(c.name);
  const [phone, setPhone] = useState(c.phone ? normalizePhone(c.phone) : PHONE_PREFIX);
  const [address, setAddress] = useState(c.address ?? '');
  const [note, setNote] = useState(c.note ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!name.trim()) { setErr('Mijoz ismini kiriting'); return; }
    const empty = phone.replace(PHONE_PREFIX, '').trim() === '';
    if (!empty && !phoneComplete(phone)) { setErr('Telefon raqamini to‘liq kiriting: +998 va 9 ta raqam'); return; }
    setBusy(true); setErr('');
    const e = await saveClient({ id: c.id, name: name.trim(), phone: empty ? null : phone, address: address.trim() || null, note: note.trim() || null });
    setBusy(false);
    if (e) setErr(e); else onSaved();
  };

  return (
    <Sheet visible onClose={onClose} title="Mijozni tahrirlash">
      <Field label="Ism, familya" value={name} onChangeText={setName} autoCapitalize="words" />
      <Field label="Telefon" value={phone} onChangeText={(v) => setPhone(normalizePhone(v))} keyboardType="phone-pad" />
      <Field label="Manzil" value={address} onChangeText={setAddress} />
      <Field label="Izoh (ixtiyoriy)" placeholder="Masalan: 2-qavat, lift yo‘q" value={note} onChangeText={setNote} maxLength={300} multiline
        style={{ minHeight: 80, paddingTop: 12, textAlignVertical: 'top' }} />
      <Text style={{ fontSize: 12, color: t.muted, lineHeight: 17, marginTop: -4 }}>Ism, telefon va manzil shu mijozning hamma buyurtmalarida ham yangilanadi.</Text>
      {!!err && <Note tone="error">{err}</Note>}
      <Button label="Saqlash" onPress={save} busy={busy} />
      <Pressable accessibilityRole="button" onPress={onClose} style={{ alignItems: 'center', paddingVertical: 10 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: t.muted }}>Bekor qilish</Text>
      </Pressable>
    </Sheet>
  );
}

/** Yangi buyurtmada: ism yoki telefon yozilganda mos keladigan eski mijozlar */
export function ClientSuggest({ name, phone, onPick }: { name: string; phone: string; onPick: (c: ClientRow) => void }) {
  const { t } = useTheme();
  const { rows } = useClients();
  const [hidden, setHidden] = useState('');
  const key = `${name}|${phone}`;
  const list = useMemo(() => (rows ? suggest(rows, name, phone) : []), [rows, name, phone]);
  if (!list.length || hidden === key) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: t.teal, borderRadius: 12, overflow: 'hidden', backgroundColor: t.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 12, paddingVertical: 4, backgroundColor: t.tealLight }}>
        <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: t.teal }}>Eski mijozmi?</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Takliflarni yopish" onPress={() => setHidden(key)} style={{ width: 36, height: 32, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" color={t.teal} size={14} />
        </Pressable>
      </View>
      {list.map((c, i) => (
        <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${c.name} — tanlash`} onPress={() => onPick(c)}
          style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 10, gap: 2, borderTopWidth: i ? 1 : 0, borderTopColor: t.divider, opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: t.text }} numberOfLines={1}>{c.name}</Text>
          <Text style={{ fontSize: 12, color: t.muted }} numberOfLines={1}>{[phoneText(c.phone), `${c.orders} ta buyurtma`].filter(Boolean).join(' · ')}</Text>
          {!!c.address && <Text style={{ fontSize: 12, color: t.muted }} numberOfLines={1}>{c.address}</Text>}
        </Pressable>
      ))}
    </View>
  );
}
