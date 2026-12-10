import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { reloadAppAsync } from 'expo';
import en from './en.json';
import ar from './ar.json';

export type Lang = 'en' | 'ar';
type Key = keyof typeof en;
const dict: Record<Lang, Record<string, string>> = { en, ar };
const KEY = 'broomup.lang';

let current: Lang = I18nManager.isRTL ? 'ar' : 'en';

/** Call once at startup. Language follows the stored choice, else the device locale. */
export async function initI18n(): Promise<Lang> {
  const stored = (await AsyncStorage.getItem(KEY)) as Lang | null;
  current = stored ?? (getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en');
  // If layout direction does not match the language (first run on an Arabic phone), fix it and reload once.
  if ((current === 'ar') !== I18nManager.isRTL) {
    I18nManager.allowRTL(true);
    I18nManager.forceRTL(current === 'ar');
  }
  return current;
}

export function lang(): Lang { return current; }
export function isArabic(): boolean { return current === 'ar'; }

export function t(key: Key, params: Record<string, string | number> = {}): string {
  const s = dict[current][key] ?? en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? `{${k}}`));
}

/** Design A8: switching language forces RTL/LTR and restarts the app. */
export async function setLanguage(next: Lang): Promise<void> {
  await AsyncStorage.setItem(KEY, next);
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(next === 'ar');
  await reloadAppAsync('language change');
}

/** Keep refs/coords LTR inside Arabic text (Unicode LRI ... PDI). */
export function ltr(s: string): string { return current === 'ar' ? `⁦${s}⁩` : s; }
