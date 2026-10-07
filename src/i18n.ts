import { useSyncExternalStore } from "react";
import {
  languages,
  localeFor,
  translate,
  type Language,
  type Params,
} from "../shared/messages";
export { languages };
export type { Language };
export const LANGUAGE_KEY = "siteflow.language";
let language: Language = "ru";
try {
  language = localStorage.getItem(LANGUAGE_KEY) === "kk" ? "kk" : "ru";
} catch {}
document.documentElement.lang = language;
const listeners = new Set<() => void>();
export const getLanguage = () => language;
export const getLocale = () => localeFor(language);
export const t = (key: string, params?: Params) =>
  translate(language, key, params);
export function setLanguage(value: Language) {
  localStorage.setItem(LANGUAGE_KEY, value);
  language = value;
  document.documentElement.lang = value;
  listeners.forEach((listener) => listener());
}
window.addEventListener("storage", (event) => {
  if (event.key === LANGUAGE_KEY) {
    language = event.newValue === "kk" ? "kk" : "ru";
    document.documentElement.lang = language;
    listeners.forEach((listener) => listener());
  }
});
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const useLanguage = () =>
  useSyncExternalStore(subscribe, getLanguage, () => "ru" as Language);
