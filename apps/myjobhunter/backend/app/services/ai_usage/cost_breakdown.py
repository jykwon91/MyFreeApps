"""One log-friendly line for a day's real spend per Claude context type."""


def format_cost_breakdown(costs: dict[str, float]) -> str:
    """``type=usd`` pairs, largest spend first (ties by name), or ``none`` for an empty day."""
    if not costs:
        return "none"
    ordered = sorted(costs.items(), key=lambda item: (-item[1], item[0]))
    return " ".join(f"{context_type}={usd:.2f}" for context_type, usd in ordered)
