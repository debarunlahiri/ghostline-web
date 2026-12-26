/**
 * A phone or tablet: the main pointer is a finger. A laptop with a touch screen
 * still reports its trackpad or mouse, and plays with those.
 */
export const TOUCH_QUERY = "(hover: none) and (pointer: coarse)";

export const isTouchDevice = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.(TOUCH_QUERY).matches === true;
