// Bosib turib surish bilan tartiblanadigan ro'yxat (qo'shimcha kutubxonasiz).
//  * Qator ustiga ~0,35 s bosib turilsa — qalqib chiqadi (kattalashadi, soya), barmoq ortidan yuradi;
//    boshqa qatorlar unga joy bo'shatib siljiydi; qo'yib yuborilganda o'sha joyga tushadi.
//  * Qisqa bosish — onPress (masalan, makrosni ochish). Bosib turishdan oldin surilsa — sahifa aylanadi.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, Vibration, View, type LayoutChangeEvent } from 'react-native';

const HOLD_MS = 350;
const MOVE_SLOP = 8;
/** Kompyuter/telefon brauzerida bosib turganda yozuv belgilanmasin va menyu chiqmasin */
const NO_SELECT = (Platform.OS === 'web' ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } : {}) as object;

export function DragList<T>({ items, keyOf, renderItem, onReorder, onPress, gap = 0 }: {
  items: T[];
  keyOf: (item: T) => string;
  renderItem: (item: T, index: number, lifted: boolean) => ReactNode;
  onReorder: (next: T[]) => void;
  onPress?: (item: T) => void;
  gap?: number;
}) {
  const [lifted, setLifted] = useState<string | null>(null);
  const heights = useRef<Record<string, number>>({});
  const anims = useRef<Record<string, Animated.Value>>({});
  const dragY = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const state = useRef({ items, from: -1, to: -1 });
  state.current.items = items;

  const shiftOf = (k: string) => (anims.current[k] ??= new Animated.Value(0));

  // Ro'yxat tashqaridan o'zgarsa — siljishlar tozalanadi
  useEffect(() => { for (const a of Object.values(anims.current)) a.setValue(0); }, [items]);

  /** Sudralayotgan qator hozir qaysi o'ringa tushadi (qatorlar balandligi bo'yicha) */
  const targetIndex = (from: number, dy: number) => {
    const list = state.current.items;
    const h = (i: number) => (heights.current[keyOf(list[i])] ?? 0) + gap;
    let to = from, acc = 0;
    if (dy > 0) {
      for (let i = from + 1; i < list.length; i++) { acc += h(i); if (dy > acc - h(i) / 2) to = i; else break; }
    } else {
      for (let i = from - 1; i >= 0; i--) { acc += h(i); if (-dy > acc - h(i) / 2) to = i; else break; }
    }
    return to;
  };

  const layoutShift = (from: number, to: number) => {
    const list = state.current.items;
    const dh = (heights.current[keyOf(list[from])] ?? 0) + gap;
    list.forEach((it, i) => {
      const v = from < to ? (i > from && i <= to ? -dh : 0) : (i >= to && i < from ? dh : 0);
      Animated.timing(shiftOf(keyOf(it)), { toValue: v, duration: 140, useNativeDriver: true }).start();
    });
  };

  const makeResponder = (key: string) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let active = false;
    let moved = false;
    const finish = (commit: boolean) => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (!active) return;
      active = false;
      const { from, to } = state.current;
      const list = state.current.items;
      Animated.timing(lift, { toValue: 0, duration: 120, useNativeDriver: true }).start();
      if (commit && from >= 0 && to >= 0 && to !== from) {
        const next = [...list];
        const [m] = next.splice(from, 1);
        next.splice(to, 0, m);
        dragY.setValue(0);
        setLifted(null);
        onReorder(next);
      } else {
        Animated.spring(dragY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start(() => setLifted(null));
        list.forEach((it) => shiftOf(keyOf(it)).setValue(0));
      }
      state.current.from = state.current.to = -1;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        moved = false;
        timer = setTimeout(() => {
          const from = state.current.items.findIndex((it) => keyOf(it) === key);
          if (from < 0) return;
          active = true;
          state.current.from = state.current.to = from;
          dragY.setValue(0);
          setLifted(key);
          Animated.spring(lift, { toValue: 1, useNativeDriver: true, bounciness: 6 }).start();
          if (Platform.OS !== 'web') Vibration.vibrate(15);
        }, HOLD_MS);
      },
      onPanResponderMove: (_, g) => {
        if (!active) {
          if (Math.abs(g.dx) > MOVE_SLOP || Math.abs(g.dy) > MOVE_SLOP) { moved = true; if (timer) { clearTimeout(timer); timer = null; } }
          return;
        }
        dragY.setValue(g.dy);
        const to = targetIndex(state.current.from, g.dy);
        if (to !== state.current.to) { state.current.to = to; layoutShift(state.current.from, to); }
      },
      onPanResponderRelease: () => {
        const wasActive = active;
        finish(true);
        if (!wasActive && !moved && onPress) {
          const it = state.current.items.find((x) => keyOf(x) === key);
          if (it) onPress(it);
        }
      },
      // Bosib turishdan oldin sahifa aylantirilsa — aylantirishga yo'l beriladi; sudrash paytida — yo'q
      onPanResponderTerminationRequest: () => !active,
      onPanResponderTerminate: () => finish(false),
      onShouldBlockNativeResponder: () => true,
    });
  };

  const responders = useRef<Record<string, ReturnType<typeof makeResponder>>>({});
  const keys = items.map(keyOf).join('|');
  useMemo(() => {
    const next: Record<string, ReturnType<typeof makeResponder>> = {};
    for (const it of items) { const k = keyOf(it); next[k] = responders.current[k] ?? makeResponder(k); }
    responders.current = next;
  }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ gap }}>
      {items.map((it, i) => {
        const k = keyOf(it);
        const up = lifted === k;
        const scale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] });
        return (
          <Animated.View key={k} {...responders.current[k]?.panHandlers}
            onLayout={(e: LayoutChangeEvent) => { heights.current[k] = e.nativeEvent.layout.height; }}
            style={{
              ...NO_SELECT,
              zIndex: up ? 10 : 0, elevation: up ? 8 : 0,
              shadowColor: '#000000', shadowOpacity: up ? 0.22 : 0, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
              transform: up ? [{ translateY: dragY }, { scale }] : [{ translateY: shiftOf(k) }],
            }}>
            {renderItem(it, i, up)}
          </Animated.View>
        );
      })}
    </View>
  );
}
