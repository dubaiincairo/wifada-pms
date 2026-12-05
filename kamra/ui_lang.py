"""Gulfotel: answer each request in the language of the screen that sent it.

Frappe picks a signed-in user's language from their User record (or System
Settings), once per session. Wifada lets each device choose its own language,
so the React app sends it with every call in the X-Kamra-Lang header
(frontend/src/lib/api.ts). This hook makes it the request's language, so
_() messages - errors, confirmations, notices - come back in Arabic on an
Arabic screen. Translations live in kamra/translations/<code>.csv.

A code outside the UI language catalog is ignored, and so is a request
without the header (API keys, MCP, webhooks, the scheduler): those keep
Frappe's own choice.

Text that leaves the hotel - email and WhatsApp to guests and customers -
is not for the person at the screen. It keeps the language Frappe would have
picked without the header: `@outbound`, `base_language()` or
`use_base_language()`.
"""

from __future__ import annotations

from contextlib import contextmanager
from functools import cache, wraps

import frappe

HEADER = "X-Kamra-Lang"


@cache
def _known() -> dict[str, str]:
	"""Lower-cased code -> the code Frappe's translations use."""
	from kamra.ui_languages import catalog_codes

	known = {}
	for code in catalog_codes():
		# the UI says zh-CN; the server's catalogue is translations/zh.csv
		server = "zh" if code.lower() == "zh-cn" else code
		known[code.lower()] = server
		known[server.lower()] = server
	return known


def server_code(raw: str | None) -> str | None:
	"""The server's code for a UI language code, or None when it is not one."""
	if not raw:
		return None
	try:
		return _known().get(str(raw).strip().lower()[:16])
	except Exception:
		return None


def adopt_request_language() -> None:
	request = getattr(frappe.local, "request", None)
	if request is None:
		return
	code = server_code(request.headers.get(HEADER))
	if code:
		frappe.local.kamra_base_lang = frappe.local.lang
		frappe.local.lang = code


@contextmanager
def base_language():
	"""Inside: the language this request had before the screen's header."""
	before = getattr(frappe.local, "lang", None)
	base = getattr(frappe.local, "kamra_base_lang", None)
	if base:
		frappe.local.lang = base
	try:
		yield
	finally:
		frappe.local.lang = before


def use_base_language() -> None:
	"""From here to the end of the request, the language it had before the
	screen's header: one line before code that writes to a guest."""
	base = getattr(frappe.local, "kamra_base_lang", None)
	if base:
		frappe.local.lang = base


def outbound(fn):
	"""A function whose text goes to a guest or customer: see base_language()."""
	@wraps(fn)
	def wrapper(*args, **kwargs):
		with base_language():
			return fn(*args, **kwargs)
	return wrapper
