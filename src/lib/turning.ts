/**
 * Which way a tap or a swipe turns the page. English books advance to the right, Arabic books to the left.
 * 1 is the next page, -1 the previous one, 0 neither.
 */
export type Step = 1 | -1 | 0;

/** Share of the screen width at each side that turns the page; the middle shows the controls. */
const TAP_ZONE = 0.28;

/** `at` is how far across the screen the tap landed, 0 (left) to 1 (right). */
export function tapStep(at: number, rtl: boolean): Step {
  if (at > 1 - TAP_ZONE) return rtl ? -1 : 1;
  if (at < TAP_ZONE) return rtl ? 1 : -1;
  return 0;
}

/** `dx` is how far the finger moved (positive to the right), `vx` its speed when it let go. */
export function swipeStep(dx: number, vx: number, width: number, rtl: boolean): Step {
  const far = Math.abs(dx) > width * 0.22;
  // A quick flick counts too, unless the finger was already on its way back.
  const flung = Math.abs(vx) > 0.35 && Math.abs(dx) > 20 && Math.sign(vx) === Math.sign(dx);
  if (!far && !flung) return 0;
  return dx < 0 === !rtl ? 1 : -1;
}
