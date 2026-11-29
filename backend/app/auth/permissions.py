from enum import StrEnum

from app.auth.models import Role


class Permission(StrEnum):
    WORKSPACE_READ = "workspace:read"
    COMPANY_READ = "company:read"
    COMPANY_UPDATE = "company:update"
    USERS_LIST = "users:list"
    USERS_CREATE = "users:create"
    USERS_UPDATE = "users:update"


PERMISSIONS: dict[Role, frozenset[Permission]] = {
    Role.ADMIN: frozenset(
        {
            Permission.WORKSPACE_READ,
            Permission.COMPANY_READ,
            Permission.COMPANY_UPDATE,
            Permission.USERS_LIST,
            Permission.USERS_CREATE,
            Permission.USERS_UPDATE,
        }
    ),
    Role.ATTENDANT: frozenset({Permission.WORKSPACE_READ}),
    Role.TECHNICIAN: frozenset({Permission.WORKSPACE_READ}),
}
