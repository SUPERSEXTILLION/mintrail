const STORAGE_KEY = "mintrail_theme";

export function isLight(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.theme === "light";
}

export function initTheme(): void {
  if (typeof window === "undefined") return;
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "light") {
    document.documentElement.dataset.theme = "light";
  } else {
    delete document.documentElement.dataset.theme;
  }
}

export function toggleTheme(): boolean {
  const nextLight = !isLight();
  if (nextLight) {
    document.documentElement.dataset.theme = "light";
    window.localStorage.setItem(STORAGE_KEY, "light");
  } else {
    delete document.documentElement.dataset.theme;
    window.localStorage.setItem(STORAGE_KEY, "dark");
  }
  return nextLight;
}
