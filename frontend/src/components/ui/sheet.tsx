import { useEffect, useId } from "react"
import { X } from "lucide-react"
import { Button } from "./button"
import { t as translate, useUILanguage } from "../../lib/i18n"

/**
 * End-side drawer (right in English, left in Arabic) for create/edit forms - Wifada's standard form surface.
 * Content scrolls; header and footer stay pinned.
 */
export function Sheet(props: {
  title: string
  description?: string
  onClose: () => void
  footer?: React.ReactNode
  children: React.ReactNode
  /** Wide surface (~2/3 screen) for rich detail panels. */
  wide?: boolean
}) {
  useUILanguage()
  const titleId = useId()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose()
    }
    document.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div
        className="absolute inset-0 bg-black/40 animate-fade-in"
        onClick={props.onClose}
        aria-hidden
      />
      <div
        className={
          props.wide
            ? "absolute inset-y-0 end-0 flex w-full flex-col bg-white shadow-2xl animate-sheet-in md:w-2/3"
            : "absolute inset-y-0 end-0 flex w-full max-w-md flex-col bg-white shadow-2xl animate-sheet-in"
        }
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            {/* a record title may be a Latin guest or company name: <bdi> keeps it whole on an Arabic page */}
            <h2 id={titleId} className="break-words text-lg font-semibold"><bdi>{props.title}</bdi></h2>
            {props.description && (
              <p className="mt-0.5 text-sm text-zinc-400">
                {props.description}
              </p>
            )}
          </div>
          <Button variant="ghost" className="-me-2 shrink-0 p-2" onClick={props.onClose} aria-label={translate("Close")}>
            <X className="size-5" aria-hidden />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">{props.children}</div>

        {props.footer && (
          <div className="border-t border-zinc-100 bg-zinc-50 px-4 py-4 sm:px-6">
            {props.footer}
          </div>
        )}
      </div>
    </div>
  )
}
