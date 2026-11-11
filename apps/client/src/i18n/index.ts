import { ref, watchEffect } from "vue";
import { en, type Messages } from "./en";
import { nl } from "./nl";

export type Locale = "nl" | "en";
export const LOCALES: readonly Locale[] = ["nl", "en"];
export const DEFAULT_LOCALE: Locale = "nl";

const STORAGE_KEY = "battleships:locale";
const dictionaries: Record<Locale, Messages> = { nl, en };

/** Dotted paths to every string in the messages, e.g. "game.turn.yours". */
type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaves<Messages>;

const isLocale = (value: unknown): value is Locale => value === "nl" || value === "en";

function stored(): Locale {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (isLocale(value)) return value;
  } catch {
    /* storage blocked: fall back to the default */
  }
  return DEFAULT_LOCALE;
}

export const locale = ref<Locale>(stored());

export function setLocale(next: Locale) {
  locale.value = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* the choice just won't survive a reload */
  }
}

function lookup(messages: Messages, key: string): string | undefined {
  let node: unknown = messages;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

/**
 * Translate a key. Reads `locale`, so anything that calls it while rendering
 * updates when the language changes.
 */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const message = lookup(dictionaries[locale.value], key) ?? lookup(en, key) ?? key;
  return params ? message.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? `{${name}}`)) : message;
}

/** Keep the document's language and title in step with the chosen language. */
if (typeof document !== "undefined") {
  watchEffect(() => {
    document.documentElement.lang = locale.value;
    document.title = t("app.name");
  });
}
