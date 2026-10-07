import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  languages,
  localeFor,
  translate,
  type Language,
  type Params,
} from "../../shared/messages";

export { languages };
export type { Language };
export const LANGUAGE_KEY = "siteflow.language";
let language: Language = "ru";
let ready = false;
let initialization: Promise<void> | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
export const getLanguage = () => language;
export const getLocale = () => localeFor(language);
export const t = (key: string, params?: Params) =>
  translate(language, key, params);
export async function initializeLanguage() {
  if (!initialization)
    initialization = AsyncStorage.getItem(LANGUAGE_KEY)
      .then((value) => {
        language = value === "kk" ? "kk" : "ru";
      })
      .catch(() => {
        language = "ru";
      })
      .finally(() => {
        ready = true;
        notify();
      });
  return initialization;
}
export async function setLanguage(value: Language) {
  // Keep the old language if the device cannot persist the new preference.
  await AsyncStorage.setItem(LANGUAGE_KEY, value);
  language = value;
  notify();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export function useLanguage() {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => `${language}:${ready}`,
    () => "ru:false",
  );
  useEffect(() => {
    void initializeLanguage();
  }, []);
  return {
    language: snapshot.split(":")[0] as Language,
    ready: snapshot.endsWith(":true"),
    setLanguage,
  };
}
