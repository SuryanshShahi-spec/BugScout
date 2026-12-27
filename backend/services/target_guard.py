"""Target URL domain authorization guard (fixed from legacy applicat.py)."""

from __future__ import annotations

from urllib.parse import urlparse

from ..config import AUTHORIZED_DOMAINS


def extract_hostname(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError(f"Invalid URL (must start with http:// or https://): {url}")
    return parsed.hostname.lower()


def is_url_authorized(url: str, allowlist: set[str] | None = None) -> tuple[bool, str]:
    """Check whether a target URL's hostname is permitted."""
    try:
        host = extract_hostname(url)
    except ValueError as exc:
        return False, str(exc)

    effective_allowlist = (
        {d.lower().removeprefix("https://").removeprefix("http://").split("/")[0] for d in allowlist}
        if allowlist is not None
        else AUTHORIZED_DOMAINS
    )

    if "*" in effective_allowlist:
        return True, host

    if host in effective_allowlist:
        return True, host

    return False, f"Domain '{host}' is not in the authorized domains list."
