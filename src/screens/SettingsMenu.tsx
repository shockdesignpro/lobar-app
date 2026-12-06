// O'ng tomondan chiqadigan "Sozlamalar" menyusi (yuqoridagi burger tugmasi orqali):
// Admin panel, eslatmalar, kodni almashtirish, tungi rejim va chiqish — hammasi bir joyda.
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { can, isAdmin, type Access } from '../lib/auth';
import { pendingOps } from '../lib/offline';
import { useSnack } from '../ui/SnackContext';
import { useProducts } from '../lib/catalog';
import { MacrosSheet } from './MacrosSheet';
import { confirmAsk } from '../ui/confirm';
import { Icon, type IconName } from '../ui/Icon';
import { useTheme } from '../ui/ThemeContext';
import { Avatar } from '../ui/Avatar';
import { useUnread } from '../lib/inbox';

export function SettingsMenu({ visible, onClose, access, onOpenAdmin, onSignOut, onOpenPayroll, onOpenExpenses, onOpenPurchases, onOpenClients, onOpenProfile, onOpenTrash, onOpenInbox }: {
  visible: boolean; onClose: () => void; access: Access; onOpenAdmin: () => void; onSignOut: () => void; onOpenPayroll: () => void; onOpenExpenses: () => void; onOpenPurchases: () => void; onOpenClients: () => void;
  onOpenProfile: () => void; onOpenTrash: () => void; onOpenInbox: () => void;
}) {
  const { t } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const panelW = Math.min(360, Math.round(width * 0.86));
  const x = useRef(new Animated.Value(panelW)).current;
  const [shown, setShown] = useState(visible);
  const [macrosOpen, setMacrosOpen] = useState(false);
  const snack = useSnack();
  const unread = useUnread(null);

  useEffect(() => {
    if (visible) {
      setShown(true);
      x.setValue(panelW);
      Animated.timing(x, { toValue: 0, duration: 220, useNativeDriver: false }).start();
    } else if (shown) {
      Animated.timing(x, { toValue: panelW, duration: 180, useNativeDriver: false }).start(() => {
        setShown(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const showAdmin = isAdmin(access) || can(access, 'staff.manage_workers');
  const go = (fn: () => void) => { onClose(); fn(); };

  return (
    <>
      <Modal visible={shown} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
        <View style={{ flex: 1 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Menyuni yopish" onPress={onClose}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)' }} />
          <Animated.View accessibilityViewIsModal
            style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: panelW, backgroundColor: t.bg, transform: [{ translateX: x }],
              borderTopLeftRadius: 20, borderBottomLeftRadius: 20, overflow: 'hidden', paddingTop: insets.top, paddingBottom: insets.bottom }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10, gap: 10 }}>
              <Text accessibilityRole="header" style={{ flex: 1, fontSize: 22, fontWeight: '800', color: t.text }}>Sozlamalar</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={onClose}
                style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: t.border, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="close" color={t.teal} size={18} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, gap: 10 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Kim kirgan — bosilsa, profil (ism, rasm, kod) ochiladi */}
              <Pressable accessibilityRole="button" accessibilityLabel="Profilni ochish" onPress={() => go(() => setTimeout(onOpenProfile, 200))}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 15, backgroundColor: t.tealLight, opacity: pressed ? 0.85 : 1 })}>
                <Avatar name={access.full_name} path={access.avatar} size={44} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: t.text }} numberOfLines={1}>{access.full_name}</Text>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: t.teal }} numberOfLines={1}>{access.role_name}</Text>
                </View>
                <Icon name="chevron" color={t.teal} size={18} />
              </Pressable>

              {showAdmin && (
                <Row icon="users" title="Admin panel" sub={isAdmin(access) ? 'Xodimlar, ruxsatlar, tarix' : 'Tikuvchi va ustalar'} onPress={() => go(onOpenAdmin)} />
              )}
              {can(access, 'payroll.manage') ? (
                <Row icon="wallet" title="Ish haqi" sub="Tikuvchi va ustalar hisobi" onPress={() => go(onOpenPayroll)} />
              ) : null}
              {can(access, 'orders.view_all') && (
                <Row icon="user" title="Mijozlar" sub="Mijozlar bazasi, buyurtmalari va qarzi" onPress={() => go(onOpenClients)} />
              )}
              {can(access, 'purchases.view') && (
                <Row icon="cart" title="Xarid ro‘yxati" sub="Olinishi kerak bo‘lgan mahsulotlar" onPress={() => go(onOpenPurchases)} />
              )}
              {can(access, 'expenses.manage') && (
                <Row icon="receipt" title="Xarajatlar" sub="Xarajatlar va sof foyda" onPress={() => go(onOpenExpenses)} />
              )}
              <Row icon="bell" title="Bildirishnomalar" sub={unread ? `${unread} ta yangi xabar` : 'Xabarlar va eslatma'} badge={unread} onPress={() => go(onOpenInbox)} />
              {can(access, 'catalog.edit') && (
                <Row icon="zap" title="Makroslar" sub="Xarajatlarga bir bosishda qo‘shiladigan mahsulotlar" onPress={() => go(() => setTimeout(() => setMacrosOpen(true), 260))} />
              )}
              {(isAdmin(access) || can(access, 'archive.send') || can(access, 'catalog.edit')) && (
                <Row icon="trash" title="Korzinka" sub="O‘chirilgan buyurtma, mahsulot va xizmatlar" onPress={() => go(onOpenTrash)} />
              )}

              <View style={{ height: 6 }} />
              <Row icon="logout" title="Chiqish" danger onPress={async () => {
                const n = pendingOps().length;
                if (n && !(await confirmAsk(`Internetsiz kiritilgan ${n} ta o‘zgarish hali serverga yuborilmagan. Chiqsangiz, ular yo‘qoladi. Baribir chiqamizmi?`, 'Chiqish'))) return;
                go(onSignOut);
              }} />
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
      {macrosOpen && <MacrosEditor onClose={() => setMacrosOpen(false)} onSaved={(m) => { setMacrosOpen(false); snack(m); }} />}
    </>
  );
}

function Row({ icon, title, sub, onPress, danger, open, badge }: { icon: IconName; title: string; sub?: string; onPress: () => void; danger?: boolean; open?: boolean; badge?: number }) {
  const { t } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, borderRadius: 15, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: danger ? t.redLight : t.tealLight, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} color={danger ? t.red : t.teal} size={20} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: danger ? t.red : t.text }}>{title}</Text>
        {sub && <Text style={{ fontSize: 12, color: t.muted, marginTop: 2 }} numberOfLines={1}>{sub}</Text>}
      </View>
      {!!badge && (
        <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: t.red, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '800' }}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
      {!danger && <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}><Icon name="chevron" color={t.muted} size={18} /></View>}
    </Pressable>
  );
}

/** Makroslar oynasi: katalog faqat ochilganda yuklanadi */
function MacrosEditor({ onClose, onSaved }: { onClose: () => void; onSaved: (m: string) => void }) {
  const { items } = useProducts();
  return <MacrosSheet visible onClose={onClose} products={items ?? []} onSaved={onSaved} />;
}
