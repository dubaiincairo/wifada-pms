import { t } from "../../lib/i18n"

/** The server tags a bill in English: "Table 5", "Room 101", "Takeaway · Sara",
 *  "Table 5 · 2" for a second party on one table (kamra/pos.py `_label`).
 *  Say it in the screen's language; the number and the guest's name stay as
 *  they are. Anything else (a bill number, a payment mode) is looked up whole. */
export function billLabel(label: string | null | undefined): string {
  if (!label) return ""
  const party = / · (\d+)$/.exec(label)
  const base = party ? label.slice(0, party.index) : label
  const tail = party ? ` · ${party[1]}` : ""
  const place = /^(Table|Room) (.+)$/.exec(base)
  if (place) return t(place[1] === "Table" ? "Table {n}" : "Room {n}", { n: place[2] }) + tail
  const who = /^(Takeaway|Delivery|Dine In|Room Service)(?: · (.+))?$/.exec(base)
  if (who) return t(who[1]) + (who[2] ? ` · ${who[2]}` : "") + tail
  return t(label)
}
