"""The roles an organization member or invite can have: the one list behind the model CHECKs and the permission checks."""
import enum

from platform_shared.core.sql_in_list import sql_in_list


class OrgRole(str, enum.Enum):
    OWNER = "owner"
    ADMIN = "admin"
    USER = "user"
    VIEWER = "viewer"


ORG_ROLES_SQL = sql_in_list(tuple(role.value for role in OrgRole))
