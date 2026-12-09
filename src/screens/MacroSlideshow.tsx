// Makros rasmlari slaydshou: to'liq ekranda, har 3 soniyada o'zi keyingisiga o'tadi;
// barmoq bilan surish yoki strelkalar bilan ham almashtiriladi — rasmlar yonga siljib (animatsiya bilan) o'tadi.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, PanResponder, Pressable, Text, useWindowDimensions, View } from 'react-native';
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
  const { width: W } = useWindowDimensions();
  const [i, setI] = useState(start);
  const [tick, setTick] = useState(0); // qo'lda almashtirilganda taymer qaytadan boshlanadi
  const n = photos.length;
  const x = useRef(new Animated.Value(0)).current; // rasmlar qatorining siljishi (0 — joriy rasm o'rtada)
  const busy = useRef(false);
  const wRef = useRef(W);
  wRef.current = W;

  /** dir = 1 — keyingi (chapga siljiydi), -1 — oldingi (o'ngga siljiydi) */
  const slide = (dir: 1 | -1) => {
    if (busy.current || n < 2) return;
    busy.current = true;
    Animated.timing(x, { toValue: -dir * wRef.current, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      setI((k) => (k + dir + n) % n); // siljish keyingi chizishdan oldin 0 ga qaytariladi (pastda)
    });
  };
  // Yangi rasm o'rtaga kelgach — qator joyiga qaytadi (ekranga chizilishidan oldin: miltillamaydi)
  useLayoutEffect(() => { x.setValue(0); busy.current = false; }, [i, x]);
  const slideRef = useRef(slide);
  slideRef.current = slide;
  const go = (d: 1 | -1) => { slide(d); setTick((k) => k + 1); };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    if (n < 2) return;
    const id = setInterval(() => slideRef.current(1), AUTO_MS);
    return () => clearInterval(id);
  }, [n, tick]);

  // Barmoq bilan: rasm barmoq ortidan yuradi; yetarlicha surilsa — o'tadi, aks holda joyiga qaytadi
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !busy.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (_, g) => x.setValue(g.dx),
    onPanResponderRelease: (_, g) => {
      const far = Math.abs(g.dx) > wRef.current * 0.2 || Math.abs(g.vx) > 0.5;
      if (far && g.dx < 0) goRef.current(1);
      else if (far && g.dx > 0) goRef.current(-1);
      else Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    },
    onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
  }), [x]);

  const at = (k: number) => photos[((k % n) + n) % n];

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

        <View style={{ flex: 1, paddingVertical: 12, overflow: 'hidden' }} {...pan.panHandlers}>
          {/* Oldingi, joriy va keyingi rasm yonma-yon; butun qator siljiydi */}
          <Animated.View style={{ position: 'absolute', top: 12, bottom: 12, left: -W, width: W * 3, flexDirection: 'row', transform: [{ translateX: x }] }}>
            {(n > 1 ? [-1, 0, 1] : [0]).map((d) => (
              <View key={d} style={{ width: W, height: '100%', marginLeft: n > 1 ? 0 : W }}>
                <Image accessibilityLabel={d === 0 ? `${title}, rasm ${i + 1}` : undefined} source={{ uri: macroPhotoUrl(at(i + d)) }}
                  style={{ width: '100%', height: '100%' }} resizeMode="contain" />
              </View>
            ))}
          </Animated.View>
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
