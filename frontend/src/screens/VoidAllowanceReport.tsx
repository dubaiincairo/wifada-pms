/*  Voids & allowances: every void, allowance and cancelled invoice on the
    property in a date window - who reversed what, when and why. Read
    straight from the action log by kamra.reports.void_allowance_report, so
    it cannot drift from what actually happened. Finance / Hotel Admin. */

import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Printer, Search } from "lucide-react"
import { call, getCurrentProperty } from "../lib/api"
import { serverError } from "../lib/resource"
import { Button } from "../components/ui/button"
import { useT, t as translate } from "../lib/i18n"
import { fmtStamp } from "../components/financeDates"

/** The server writes each log line in English ("Voided Room Charge ... - reason").
 * Re-word the known shapes in the screen's language; anything else shows as written. */
const DETAIL_SHAPES: [RegExp, string, string[]][] = [
  [/^Asked for an allowance of (.+?): (.*)$/s, "Asked for an allowance of {amount}: {text}", ["amount", "text"]],
  [/^Allowance (.+?) - (.*?) \(asked by (.+)\)$/s, "Allowance {amount} - {text} (asked by {who})", ["amount", "text", "who"]],
  [/^Allowance (.+?) - (.*)$/s, "Allowance {amount} - {text}", ["amount", "text"]],
  [/^Allowance (.+?): (.*)$/s, "Allowance {amount}: {text}", ["amount", "text"]],
  [/^Voided (.+?) - (.*)$/s, "Voided {what} - {text}", ["what", "text"]],
  [/^Voided (.+)$/s, "Voided {what}", ["what"]],
  [/^Invoice (\S+) cancelled: (.*)$/s, "Invoice {what} cancelled: {text}", ["what", "text"]],
]
function localDetail(detail: string): string {
  for (const [re, key, names] of DETAIL_SHAPES) {
    const m = detail.match(re)
    if (m) return translate(key, Object.fromEntries(names.map((n, i) => [n, m[i + 1]])))
  }
  return detail
}

interface Row {
  when: string
  actor: string
  action: string
  folio: string | null
  /** restaurant rows name the POS bill instead of a folio */
  pos_order?: string | null
  /** the supervisor who approved it, when one had to */
  approver?: string | null
  /** allowance voucher number */
  serial?: string | null
  detail: string | null
}

const ACTIONS = ["Void", "Allowance", "Allowance rejected", "Invoice cancelled", "POS void", "POS bill cancelled", "POS refund"] as const

// the hotel's calendar day, not UTC's
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export default function VoidAllowanceReport() {
  const { t } = useT()
  // literal keys so the catalog picks them up
  const actionLabel: Record<string, string> = {
    "Void": t("Void"), "Allowance": t("Allowance"), "Allowance rejected": t("Allowance rejected"),
    "Invoice cancelled": t("Invoice cancelled"),
    "POS void": t("POS void"), "POS bill cancelled": t("POS bill cancelled"), "POS refund": t("POS refund"),
  }
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 864e5)))
  const [to, setTo] = useState(iso(new Date()))
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [only, setOnly] = useState<string | null>(null)
  const [q, setQ] = useState("")

  const load = useCallback(async () => {
    setErr(null)
    try {
      const out = await call<Row[]>("kamra.reports.void_allowance_report", {
        property: getCurrentProperty(),
        from_date: from || undefined,
        to_date: to || undefined,
      })
      setRows(out)
    } catch (e) {
      setErr(serverError(e))
      setRows([])
    }
  }, [from, to])

  useEffect(() => {
    void load()
  }, [load])

  const counts = useMemo(() => {
    const m: Record<string, number> = {}
    for (const r of rows ?? []) m[r.action] = (m[r.action] ?? 0) + 1
    return m
  }, [rows])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (rows ?? []).filter(
      (r) =>
        (!only || r.action === only) &&
        (!s || `${r.actor} ${r.folio ?? ""} ${r.pos_order ?? ""} ${r.approver ?? ""} ${r.serial ?? ""} ${r.detail ?? ""}`.toLowerCase().includes(s)),
    )
  }, [rows, only, q])

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
            {t("Reports")}
          </p>
          <h1 className="text-2xl font-semibold">{t("Voids & Allowances")}</h1>
          <p className="text-sm text-zinc-500">
            {t("Every void, allowance and cancelled invoice: who, when and why.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <input
            type="date"
            aria-label={t("From")}
            className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm"
            value={from}
            max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
          />
          <span className="text-xs text-zinc-400" aria-hidden>{t("to")}</span>
          <input
            type="date"
            aria-label={t("To")}
            className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm"
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
          />
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden /> {t("Print")}
          </Button>
        </div>
      </div>
      {err ? <p className="text-sm text-rose-600">{translate(err)}</p> : null}

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button
          type="button"
          aria-pressed={only === null}
          onClick={() => setOnly(null)}
          className={`rounded-full border px-3 py-1 text-xs ${
            only === null ? "border-brand-600 bg-brand-50 text-brand-800" : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
          }`}
        >
          {t("All")} · {rows?.length ?? 0}
        </button>
        {ACTIONS.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={only === a}
            onClick={() => setOnly(only === a ? null : a)}
            className={`rounded-full border px-3 py-1 text-xs ${
              only === a ? "border-brand-600 bg-brand-50 text-brand-800" : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
            }`}
          >
            {actionLabel[a]} · {counts[a] ?? 0}
          </button>
        ))}
        <label className="relative w-full sm:ms-auto sm:w-auto">
          <Search className="pointer-events-none absolute start-2 top-2 size-4 text-zinc-400" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search folio, staff or reason")}
            aria-label={t("Search folio, staff or reason")}
            type="search"
            className="w-full sm:w-64 rounded-lg border border-zinc-300 bg-white py-1.5 ps-8 pe-2 text-sm"
          />
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white" tabIndex={0} role="region" aria-label={t("Voids & Allowances")}>
        <table className="w-full min-w-[44rem] text-start text-sm print:min-w-0">
          <thead className="border-b text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-3 py-2 text-start">{t("When")}</th>
              <th className="px-3 py-2 text-start">{t("Action")}</th>
              <th className="px-3 py-2 text-start">{t("Folio")}</th>
              <th className="px-3 py-2 text-start">{t("By")}</th>
              <th className="px-3 py-2 text-start">{t("Detail")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows === null ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-zinc-400">{t("Loading…")}</td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-zinc-400">
                  {t("No voids, allowances or cancelled invoices in this window.")}
                </td>
              </tr>
            ) : (
              shown.map((r, i) => (
                <tr key={`${r.when}-${i}`} className="align-top">
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums text-zinc-500">{fmtStamp(r.when)}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        r.action === "Void" || r.action === "POS void"
                          ? "bg-rose-50 text-rose-700"
                          : r.action === "Allowance"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-zinc-100 text-zinc-700"
                      }`}
                    >
                      {actionLabel[r.action] ?? t(r.action)}
                    </span>
                    {r.serial && (
                      <Link className="mt-1 block font-mono text-xs text-brand-700 hover:underline"
                        to={`/allowance-voucher/${encodeURIComponent(r.serial)}`} title={t("Print voucher")}>
                        {r.serial}
                      </Link>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {r.folio ? (
                      <Link className="text-brand-700 hover:underline" to={`/billing/${encodeURIComponent(r.folio)}`}>
                        {r.folio}
                      </Link>
                    ) : r.pos_order ? (
                      <span className="text-zinc-700">{r.pos_order}</span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-zinc-600">
                    <bdi>{r.actor}</bdi>
                    {r.approver && r.approver !== r.actor ? (
                      <span className="block text-xs text-zinc-400">{t("approved by {name}", { name: r.approver })}</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-zinc-700">{r.detail ? localDetail(r.detail) : "-"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
