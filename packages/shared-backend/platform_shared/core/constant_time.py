"""Compare a secret, a signature or a code with the one a caller sent."""
import hmac


def constant_time_equals(provided: str, expected: str) -> bool:
    """Whether the two are the same, without its timing showing how much of them is.

    ``hmac.compare_digest`` raises on text that isn't ASCII, so a caller who sends some
    would get a server error where a refusal is due. Bytes have no such limit;
    ``surrogatepass`` covers the half characters JSON lets through.
    """
    return hmac.compare_digest(
        provided.encode("utf-8", "surrogatepass"), expected.encode("utf-8", "surrogatepass"),
    )
