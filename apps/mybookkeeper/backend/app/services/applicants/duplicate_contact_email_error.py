"""Raised when a tenant's two email addresses would be the same one."""


class DuplicateContactEmailError(ValueError):
    pass
