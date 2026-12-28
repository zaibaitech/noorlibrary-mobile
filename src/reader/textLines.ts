import type { LayoutChangeEvent } from "react-native";
import type { LineLayout } from "../lib/paginate";

/** Phones report their lines through onTextLayout. */
export function webLines(_event: LayoutChangeEvent, _lineHeight: number): LineLayout[] | null {
  return null;
}
