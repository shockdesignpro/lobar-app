// Dizayn o'zgarishi faqat egasining tasdig'i bilan qilinadi.
// Tasdiqlangan qoidalar: shtrix (uzuq) chiziq yo'q; ekranlar responsive, eniga aylantirish yo'q.

// "Darcha" palitrasi (A): to'q ko'k + oltin. Kalit nomlari (teal...) eski kod bilan mos qolishi uchun o'zgartirilmadi.
export const light = {
  teal: '#1f3a5f',
  tealLight: '#e8eef6',
  tealMid: '#2f5685',
  tealDark: '#162b47',
  amber: '#9a7212',
  amberLight: '#fbf3df',
  purple: '#5a4fd0',
  purpleLight: '#f0eeff',
  red: '#c43535',
  redLight: '#fdeaea',
  blue: '#1a6fb5',
  blueLight: '#e8f2fc',
  grey: '#5f6b7a',
  greyLight: '#eef1f5',
  bg: '#f3f5f8',
  card: '#ffffff',
  input: '#f3f5f8',
  text: '#1a2230',
  muted: '#5f6b7a',
  border: '#dde3ec',
  divider: '#edf1f6',
  topbar: '#ffffff',
  primaryButton: '#1f3a5f',
  primaryButtonText: '#ffffff',
  switchOff: '#cfd6e0',
  loginBg: ['#162b47', '#1f3a5f', '#2f5685'] as readonly [string, string, string],
};

// Tungi rejim: o'sha palitraning qorong'i varianti
export const dark: typeof light = {
  teal: '#9db7d8',
  tealLight: '#1c2a3d',
  tealMid: '#26405f',
  tealDark: '#c3d5ea',
  amber: '#e9c46a',
  amberLight: '#3a3016',
  purple: '#a396ff',
  purpleLight: '#241f3a',
  red: '#ef6b6b',
  redLight: '#3a1717',
  blue: '#5aa8ea',
  blueLight: '#122a3d',
  grey: '#8a97a8',
  greyLight: '#1f2630',
  bg: '#10141a',
  card: '#181e27',
  input: '#131820',
  text: '#eef2f7',
  muted: '#8a97a8',
  border: '#2a3340',
  divider: '#222a35',
  topbar: '#18283d',
  primaryButton: '#2a4566',
  primaryButtonText: '#eef2f7',
  switchOff: '#3a4452',
  loginBg: ['#0e1a2a', '#18283d', '#26405f'] as readonly [string, string, string],
};

export type Theme = typeof light;

export const radius = { card: 15, small: 8, button: 12 };

/** Kontent eng ko'pi bilan shu kenglikda, katta ekranda o'rtada turadi. */
export const CONTENT_MAX_WIDTH = 640;
