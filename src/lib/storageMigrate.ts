import AsyncStorage from '@react-native-async-storage/async-storage';

/** Telefonda saqlangan kalitlar eski "lobar." prefiksidan "darcha." ga bir marta ko'chiriladi.
 *  Ma'lumot (tugallanmagan buyurtma, internetsiz navbat, oxirgi login...) yo'qolmaydi. */
export async function migrateStorageKeys(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('lobar.'));
    if (!keys.length) return;
    const existing = new Set(await AsyncStorage.getAllKeys());
    const pairs = (await AsyncStorage.multiGet(keys))
      .filter(([k, v]) => v != null && k !== 'lobar.theme' && !existing.has('darcha.' + k.slice(6)))
      .map(([k, v]) => ['darcha.' + k.slice(6), v as string] as [string, string]);
    if (pairs.length) await AsyncStorage.multiSet(pairs);
    await AsyncStorage.multiRemove(keys);
  } catch { /* ko'chmasa ham ilova ishlayveradi */ }
}
