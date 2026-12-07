/**
 * Whether the game is on a phone or tablet: a touch screen with no fine
 * pointer such as a mouse. Add ?phone to the address to see the phone
 * version on a desktop, for testing.
 */
export function isPhone(): boolean {
  if (new URLSearchParams(window.location.search).has('phone')) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

/**
 * The shape of the screen, frame included, for a phone held sideways: its
 * long side over its short side, kept within these limits. The phone is
 * played sideways, so it does not matter which way up it is held now.
 */
export function phoneAspect(width: number, height: number, narrowest: number, widest: number): number {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  if (!(short > 0)) return narrowest;
  return Math.min(widest, Math.max(narrowest, long / short));
}
