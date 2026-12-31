"""The password hasher every app's user manager uses."""
from fastapi_users.password import PasswordHelper

_BCRYPT_PREFIX = "$2"
_BCRYPT_MAX_BYTES = 72


def _as_bytes(password: str) -> bytes:
    """A form in some charsets can carry half a surrogate pair, which plain UTF-8 refuses."""
    return password.encode("utf-8", "surrogatepass")


class PlatformPasswordHelper(PasswordHelper):
    """fastapi-users' hasher, except that no password makes it raise.

    One that can't be right is wrong, like any other: an error instead would be a 500,
    wouldn't count towards the lockout, and could differ from one account to the next.
    """

    def hash(self, password: str) -> str:
        return self.password_hash.hash(_as_bytes(password))

    def verify_and_update(self, plain_password: str, hashed_password: str) -> tuple[bool, str | None]:
        password = _as_bytes(plain_password)
        if not hashed_password.startswith(_BCRYPT_PREFIX) or len(password) <= _BCRYPT_MAX_BYTES:
            return self.password_hash.verify_and_update(password, hashed_password)
        # bcrypt refuses to look at more. Checked anyway, so it takes as long as any other.
        self.password_hash.verify(password[:_BCRYPT_MAX_BYTES], hashed_password)
        return False, None
