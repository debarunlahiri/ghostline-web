import { useSyncExternalStore } from "react";
import { TOUCH_QUERY } from "@/game/touch";

/** True while the screen matches. The server render counts as a match for none. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useTouch = () => useMedia(TOUCH_QUERY);
