// Makros rasmlari slaydshou: to'liq ekranda, har 3 soniyada o'zi keyingisiga o'tadi;
// barmoq bilan surish yoki Oldingi/Keyingi tugmalari bilan ham almashtiriladi.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { macroPhotoUrl } from '../lib/macros';
import { Icon } from '../ui/Icon';

const AUTO_MS = 3000;

export function MacroSlideshow({ title, photos, index, onClose }: { title: string; photos: string[]; index: number | null; onClose: () => void }) {
  if (index == null || !photos.length) return null;
  return <Show title={title} photos={photos} start={Math.min(index, photos.length - 1)} onClose={onClose} />;
}

function Show({ title, photos, start, onClose }: { title: string; photos: string[]; start: number; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(start);
  const [tick, setTick] = useState(0); // qo'lda almashtirilganda taymer qaytadan boshlanadi
  const n = photos.length;
  const go = (d: number) => { setI((x) => (x + d + n) % n); setTick((x) => x + 1); };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    if (n < 2) return;
    const id = setInterval(() => setI((x) => (x + 1) % n), AUTO_MS);
    return () => clearInterval(id);
  }, [n, tick]);

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => { if (g.dx > 40) goRef.current(-1); else if (g.dx < -40) goRef.current(1); },
  }), []);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000000', paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: '#ffffff', fontSize: 17, fontWeight: '800' }} numberOfLines={1}>{title}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }}>{i + 1} / {n}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={onClose}
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" color="#ffffff" size={18} />
          </Pressable>
        </View>

        <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 12 }} {...pan.panHandlers}>
          <Image accessibilityLabel={`${title}, rasm ${i + 1}`} source={{ uri: macroPhotoUrl(photos[i]) }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
          {n > 1 && (<>
            <Arrow dir={-1} onPress={() => go(-1)} />
            <Arrow dir={1} onPress={() => go(1)} />
          </>)}
        </View>

        {n > 1 && (
          <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', paddingTop: 4 }}>
            {photos.map((p, j) => (
              <View key={`${j}-${p.slice(-16)}`} style={{ width: j === i ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: j === i ? '#ffffff' : 'rgba(255,255,255,0.4)' }} />
            ))}
          </View>
        )}
      </View>
    </Modal>
  );
}

/** Rasm o'rtasida chap/o'ng strelka */
function Arrow({ dir, onPress }: { dir: -1 | 1; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={dir === -1 ? 'Oldingi rasm' : 'Keyingi rasm'} onPress={onPress} hitSlop={12}
      style={{ position: 'absolute', top: '50%', marginTop: -24, [dir === -1 ? 'left' : 'right']: 10, width: 48, height: 48, borderRadius: 24,
        backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ transform: [{ rotate: dir === -1 ? '180deg' : '0deg' }] }}><Icon name="chevron" color="#ffffff" size={24} strokeWidth={2.4} /></View>
    </Pressable>
  );
}
