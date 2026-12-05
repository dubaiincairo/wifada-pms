import { useCallback, useSyncExternalStore } from "react"
import { LANGS, getLang, offeredLangs, type LangDef } from "./dir"
import { dictionaryFor } from "./locales"

export type Vars = Record<string, string | number>

/** Replace `{name}` placeholders in a template. Arabic (and others) can
 * reorder words by placing the same placeholders differently. */
function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : `{${k}}`,
  )
}

/** English name -> Arabic name of the hotel's own things: room types, rate
 * plans and the hotel itself (kamra.data_names). Loaded per signed-in user;
 * a name without an Arabic one simply isn't here. */
let hotelNames: Record<string, string> = {}
let hotelNamesVersion = 0
const NAMES_EVENT = "kamra:names"

export function setHotelNames(names: Record<string, string>) {
  hotelNames = names ?? {}
  hotelNamesVersion += 1
  window.dispatchEvent(new Event(NAMES_EVENT))
}

const subscribeNames = (onChange: () => void) => {
  window.addEventListener(NAMES_EVENT, onChange)
  return () => window.removeEventListener(NAMES_EVENT, onChange)
}

/** Re-render when the hotel's Arabic names arrive or change. */
export function useHotelNamesVersion() {
  return useSyncExternalStore(subscribeNames, () => hotelNamesVersion, () => 0)
}

/** A hotel record's name (room type, rate plan, hotel) in the screen's
 * language: the Arabic name on an Arabic screen when it has one. */
export function localName<T>(name: T): T {
  return typeof name === "string" && name ? (t(name) as T) : name
}

/** Exact dictionary lookup only; never infer a translation from runtime text.
 * A key may name its sense, "Open" vs "Open" (the button), when one
 * English word needs two translations; without a translation the sense
 * prefix is dropped. */
function translated(source: string, language: string): string {
  // the hotel's own names (room types, rate plans, the hotel) come first:
  // what staff typed beats any stock translation of the same word
  if (language === "ar" && Object.hasOwn(hotelNames, source)) return hotelNames[source]
  const dictionary = dictionaryFor(language)
  return Object.hasOwn(dictionary, source) ? dictionary[source] : source.replace(/^[a-z]+\|/, "")
}

/** Translate UI text; non-string React content and missing labels pass through. */
export function t(s: string, vars?: Vars): string
export function t<T>(s: T): T
export function t(s: unknown, vars?: Vars): unknown {
  if (typeof s !== "string") return s
  return interpolate(translated(s, getLang()), vars)
}

/** English plural form for a count: "one" or "other". Arabic and other
 * languages translate each English form; the count goes in as {n}. */
function pluralForm(n: number, one: string, other: string): string {
  return new Intl.PluralRules("en").select(n) === "one" ? one : other
}

/** Translate a counted phrase: the English singular form for 1, the
 * plural otherwise ("1 child", "2 children"); {n} is the count. */
export function tn(n: number, one: string, other: string, vars?: Vars): string {
  return t(pluralForm(n, one, other), { n, ...vars })
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("kamra:lang", onChange)
  return () => window.removeEventListener("kamra:lang", onChange)
}

/** Subscribe presentation components to the same language as t()/tn(). */
export function useUILanguage() {
  return useSyncExternalStore(subscribe, getLang, () => "en")
}

/** Languages Settings has switched on. Re-renders when an admin changes them. */
export function useOfferedLanguages(): LangDef[] {
  return useSyncExternalStore(subscribe, offeredLangs, () => LANGS)
}

/** Translate month/weekday names while retaining the existing EN/AR date formats. */
export function uiDateLocale(locales?: string | string[]) {
  const language = getLang()
  if (language !== "en" && language !== "ar") return language
  // a country pack's number locale (th-TH) would print Thai month names and
  // the Buddhist year on an English screen
  if (language === "en" && typeof locales === "string" && !locales.startsWith("en")) return "en-GB"
  return locales
}

/** Subscribe to the language and return its translators. */
export function useT() {
  const lang = useUILanguage()
  const names = useHotelNamesVersion()
  const t = useCallback(
    (s: string, vars?: Vars) => {
      return interpolate(translated(s, lang), vars)
    },
    // names: a new hotel name list means new answers
    [lang, names],
  )
  const tnBound = useCallback(
    (n: number, one: string, other: string, vars?: Vars) =>
      t(pluralForm(n, one, other), { n, ...vars }),
    [t],
  )
  return { lang, t, tn: tnBound }
}

/** The language code the server knows. Frappe ships Simplified Chinese as
 * "zh" (its translation catalogue is `kamra/translations/zh.csv`), while the
 * UI and Intl use "zh-CN". Report, statement, WhatsApp and printed pages pass
 * this through `_(text, lang=...)`, so send the server's code or the lookup
 * misses and the page comes back in English. */
export function serverLang(code: string = getLang()): string {
  return code === "zh-CN" ? "zh" : code
}
