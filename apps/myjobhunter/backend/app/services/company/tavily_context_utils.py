"""Turning Tavily results into prompt text."""


def build_tavily_context(company_name: str, results: list[dict]) -> str:
    """Format Tavily results into a prompt-friendly context string."""
    if not results:
        return f"No search results found for {company_name}."

    parts = [f"# Web research results for {company_name}\n"]
    for i, r in enumerate(results, start=1):
        title = r.get("title") or "Untitled"
        url = r.get("url", "")
        content = r.get("content") or ""
        # Truncate long snippets to keep the prompt size bounded.
        snippet = content[:800] if content else "(no content)"
        parts.append(f"## Source {i}: {title}\nURL: {url}\n{snippet}\n")

    return "\n".join(parts)
