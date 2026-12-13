import Svg, { Line, Path, Rect } from 'react-native-svg';

/** "Darcha" logosi: deraza (oltin ramka) va ikki tomonda parda. Ranglar palitradan qat'i nazar doim bir xil. */
export function Logo({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width={100} height={100} rx={24} fill="#1f3a5f" />
      <Rect x={24} y={26} width={52} height={52} rx={5} fill="none" stroke="#e9c46a" strokeWidth={5} />
      <Line x1={50} y1={26} x2={50} y2={78} stroke="#e9c46a" strokeWidth={5} />
      <Line x1={24} y1={52} x2={76} y2={52} stroke="#e9c46a" strokeWidth={5} />
      <Path d="M18 22 h64" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" />
      <Path d="M20 22 h16 q-2 18 -10 30 q8 12 10 30 h-16 z" fill="#ffffff" />
      <Path d="M80 22 h-16 q2 18 10 30 q-8 12 -10 30 h16 z" fill="#ffffff" />
    </Svg>
  );
}
