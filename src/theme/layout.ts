import { useWindowDimensions } from "react-native";

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };
/** Android's minimum touch target. */
export const TOUCH = 48;
/** Side margin of every screen. */
export const GUTTER = 20;

export const rowDir = (isRTL: boolean) => (isRTL ? "row-reverse" : "row") as "row" | "row-reverse";

/** Two columns on a phone, more on foldables and tablets; covers keep a comfortable size on all of them. */
export function columnsFor(width: number): number {
  return Math.max(2, Math.min(6, Math.floor((width - GUTTER * 2 + 20) / 190)));
}

export function useGrid(gap = 20) {
  const { width } = useWindowDimensions();
  const columns = columnsFor(width);
  return { columns, gap, itemWidth: Math.floor((width - GUTTER * 2 - gap * (columns - 1)) / columns) };
}
