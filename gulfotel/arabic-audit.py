#!/usr/bin/env python3
"""
Arabic audit for Wifada: list English that would show on an Arabic screen.

Run from the repository root, after every sync with upstream Kamra:

    python3 gulfotel/arabic-audit.py            # summary + every missing string
    python3 gulfotel/arabic-audit.py --json     # the missing strings as JSON

`npm run i18n:coverage` only sees strings written as t("...") in the screens. Much
of what an Arabic screen shows is text the server sends (Settings, Marketplace,
check-in/check-out checklists, report notes) or data the screens translate at run
time; neither is in the catalog. This script also checks those, against
frontend/src/i18n/locales/ar.json plus Gulfotel's own frontend/src/i18n/gulfotel/ar.json.

Add a missing translation to frontend/src/i18n/gulfotel/ar.json (it wins over the
upstream file and survives the sync and gulfotel/rebrand.py).
It also checks the server's own messages - every _("...") in kamra/ - against
kamra/translations/ar.csv: the server answers in the screen's language
(kamra/ui_lang.py), so a message missing there reaches an Arabic screen in English.
Add those to ar.csv.
It is a search, not a proof: a hit can be a name the server never shows.
"""
from __future__ import annotations

import ast
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FE = ROOT / "frontend"

# Server modules whose labels, hints and descriptions reach the screens.
SERVER_UI = [
	"settings.py", "marketplace.py", "sop.py", "custom_reports.py", "service_accounts.py",
	"assistant.py", "assistant_privacy.py", "apps.py", "folio.py", "pricing.py", "onboarding.py",
	"door_lock.py", "day_use.py", "public_api.py", "access.py",
]
UI_KEYS = {"label", "title", "description", "blurb", "hint", "category", "summary", "subtitle",
           "heading", "detail", "help", "placeholder", "unit", "group", "tagline", "name", "text",
           "instruction", "prompt_to_guest", "status", "processor_note"}
REGISTRY_CALLS = {"S", "Section", "Module", "_module", "_card", "_custom", "_connector", "_bench", "_link"}
NOT_TEXT_CALLS = {"log_error", "enqueue", "enqueue_doc", "get_doc", "new_doc", "get_all", "get_list",
                  "get_value", "set_value", "sql", "publish_realtime", "get_cached_doc"}
# Words that are data or names, not text to translate.
KEEP_ENGLISH = {
	"text", "number", "time", "check", "select", "textarea", "image", "email", "property", "kv",
	"turnover", "countries", "timezones", "OpenAI", "Groq", "OpenRouter", "Google Gemini",
	"Azure OpenAI", "Channex.io", "STAAH", "AioSell", "ERPNext", "Tally", "Zoho Books", "CGST",
	"SGST", "All Supplier Groups", "USD, EUR, GBP, AED, SAR, SGD, AUD, JPY", "System User",
	"Wifada", "Kamra PMS", "Arial", "ADJ-BADDEBT", "REV-BOUNCE", "1-Kamra|2-PMS|3-<unit serial>",
	"TripAdvisor", "docs/ai-and-api.md →", "CGST ({rate}%)", "GST {rate}%", "IGST ({rate}%)",
	"SGST ({rate}%)", "{tax} {rate}%",
}
# Notes for the AI agent's tools (kamra/assistant.py), never shown on a screen.
KEEP_PREFIX = ("HH:MM", "Optional unique key for this pickup")


def dictionary() -> dict[str, str]:
	d = json.loads((FE / "src/i18n/locales/ar.json").read_text(encoding="utf-8"))
	overlay = FE / "src/i18n/gulfotel/ar.json"
	if overlay.exists():
		d.update(json.loads(overlay.read_text(encoding="utf-8")))
	return d


def is_text(s: str) -> bool:
	s = s.strip()
	if len(s) < 2 or "\n" in s or not re.search(r"[A-Za-z]{2}", s):
		return False
	if s.startswith(("http", "/", "{", "#", "SELECT", "select") + KEEP_PREFIX) or s in KEEP_ENGLISH:
		return False
	if re.fullmatch(r"[a-z0-9_.:-]+", s):  # keys, fieldnames, slugs
		return False
	return bool(re.match(r"[A-Z0-9%(]", s))


def server_strings() -> dict[str, str]:
	out: dict[str, str] = {}
	for name in SERVER_UI:
		path = ROOT / "kamra" / name
		if not path.exists():
			continue
		tree = ast.parse(path.read_text(encoding="utf-8"))

		def take(node: ast.AST) -> None:
			if isinstance(node, (ast.Tuple, ast.List)):
				for e in node.elts:
					take(e)
			elif isinstance(node, ast.Constant) and isinstance(node.value, str) and is_text(node.value):
				out.setdefault(node.value, f"kamra/{name}")

		for n in ast.walk(tree):
			if isinstance(n, ast.Call):
				fn = n.func.id if isinstance(n.func, ast.Name) else getattr(n.func, "attr", "")
				if fn in NOT_TEXT_CALLS:
					continue
				if fn in REGISTRY_CALLS:
					for a in n.args[1:] if fn in {"S", "Section", "Module"} else n.args:
						take(a)
				for k in n.keywords:
					if k.arg in UI_KEYS or k.arg in {"options", "related"}:
						take(k.value)
			elif isinstance(n, ast.Dict):
				for k, v in zip(n.keys, n.values):
					if isinstance(k, ast.Constant) and k.value in UI_KEYS:
						take(v)
			elif isinstance(n, ast.FunctionDef) and n.name == "processor_disclosure":
				for r in ast.walk(n):
					if isinstance(r, ast.Return) and r.value is not None:
						take(r.value)
	return out


TS_PROP = re.compile(
	r"""\b(title|label|description|hint|name|blurb|summary|subtitle|heading|group|text|help|"""
	r"""placeholder|caption|empty|tagline|unit|category)\s*:\s*(["'])((?:(?!\2)[^\\]|\\.)*)\2"""
)


def screen_data_strings() -> dict[str, str]:
	out: dict[str, str] = {}
	for path in sorted((FE / "src").rglob("*.ts*")):
		if path.suffix not in {".ts", ".tsx"} or path.name.endswith(".d.ts"):
			continue
		for m in TS_PROP.finditer(path.read_text(encoding="utf-8")):
			s = m.group(3).replace("\\'", "'").replace('\\"', '"')
			if is_text(s):
				out.setdefault(s, str(path.relative_to(ROOT)))
	return out


def catalog_missing() -> dict[str, str]:
	res = subprocess.run(["node", "scripts/i18n-coverage.mjs", "--missing", "ar"], cwd=FE,
	                     capture_output=True, text=True)
	lines = res.stdout.splitlines()
	out = {}
	for line in lines[1:]:
		if re.match(r"^[a-z]{2,3}(-[A-Z]{2})?\s+\d+/\d+", line):
			break
		if line.strip():
			out[line] = "catalog (t() in the screens)"
	return out


# Server messages that read the same in Arabic.
SERVER_SAME = {"OTA", "{0}: {1}"}


def server_messages_missing() -> dict[str, str]:
	"""_("...") messages in kamra/ with no row in kamra/translations/ar.csv."""
	import csv
	path = ROOT / "kamra" / "translations" / "ar.csv"
	with path.open(encoding="utf-8", newline="") as fh:
		have = {row[0] for row in csv.reader(fh) if row}
	out: dict[str, str] = {}
	for py in sorted((ROOT / "kamra").rglob("*.py")):
		rel = py.relative_to(ROOT)
		if "tests" in rel.parts or "scripts" in rel.parts or "patches" in rel.parts:
			continue
		for n in ast.walk(ast.parse(py.read_text(encoding="utf-8"))):
			if not (isinstance(n, ast.Call) and n.args):
				continue
			f = n.func
			name = f.id if isinstance(f, ast.Name) else (
				f.attr if isinstance(f, ast.Attribute) and getattr(f.value, "id", "") == "frappe" else "")
			arg = n.args[0]
			if name == "_" and isinstance(arg, ast.Constant) and isinstance(arg.value, str):
				msg = arg.value
				if msg.strip() and msg not in have and msg not in SERVER_SAME:
					out.setdefault(msg, f"server message ({rel}) - add to kamra/translations/ar.csv")
	return out


def main() -> None:
	ar = dictionary()
	found: dict[str, str] = {}
	for part in (catalog_missing(), server_strings(), screen_data_strings()):
		for k, where in part.items():
			if k not in ar:
				found.setdefault(k, where)
	same = {k: "translated as English" for k, v in ar.items()
	        if v == k and re.search(r"[a-z]{3}", k) and k not in KEEP_ENGLISH}
	latin_brand = {k: "Arabic text says Wifada/Kamra in Latin letters" for k, v in ar.items()
	               if re.search(r"(?<![\w-])(Wifada|Kamra)(?![\w-])", v)}
	server = server_messages_missing()
	report = {**found, **same, **latin_brand, **server}
	if "--json" in sys.argv:
		print(json.dumps(report, ensure_ascii=False, indent=1))
		return
	for k, where in sorted(report.items(), key=lambda kv: kv[1]):
		print(f"{where}: {k}")
	print(f"\n{len(found)} without Arabic, {len(same)} left in English, "
	      f"{len(latin_brand)} with the brand in Latin letters, "
	      f"{len(server)} server messages without Arabic")
	sys.exit(1 if report else 0)


if __name__ == "__main__":
	main()
