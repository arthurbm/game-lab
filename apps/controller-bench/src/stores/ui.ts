import { create } from "zustand";

export type Theme = "light" | "dark";

const STORAGE_KEY = "lab-theme";

/** Runs before the first paint, so the page does not flash. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${STORAGE_KEY}");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

interface UiStore {
  theme: Theme;
  followMotion: boolean;
  setTheme: (theme: Theme, options?: { persist?: boolean }) => void;
  setFollowMotion: (follow: boolean) => void;
}

export const useUiStore = create<UiStore>()((set) => ({
  theme:
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark")
      ? "dark"
      : "light",
  followMotion: false,
  setTheme: (theme, { persist = true } = {}) => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    if (persist) {
      localStorage.setItem(STORAGE_KEY, theme);
    }
    set({ theme });
  },
  setFollowMotion: (followMotion) => set({ followMotion }),
}));
