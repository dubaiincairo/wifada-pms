/*  Dates on the finance screens, in the screen's language: Arabic gets
    Arabic month names on the Gregorian calendar with Western digits
    (uiDateLocale), never the browser's "Dec 05, 2026". A small module of its
    own so a screen that only needs a date does not pull in the audit pack. */

import { moneyLocale } from "../lib/money"
import { uiDateLocale } from "../lib/i18n"

/** "2026-12-05" as "05 Dec 2026" / "05 ديسمبر 2026". */
export const fmtDay = (d: unknown) =>
  d
    ? new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString(uiDateLocale(moneyLocale()), {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "-"

/** "2026-12-04 21:09:33" as "04 Dec 2026, 21:09" in the screen's language. */
export const fmtStamp = (d: unknown) =>
  d
    ? new Date(String(d).replace(" ", "T").slice(0, 19)).toLocaleString(uiDateLocale(moneyLocale()), {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
      })
    : "-"
