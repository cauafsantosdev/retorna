from enum import StrEnum

from app.auth.models import Role


class Permission(StrEnum):
    WORKSPACE_READ = "workspace:read"
    COMPANY_READ = "company:read"
    COMPANY_UPDATE = "company:update"
    USERS_LIST = "users:list"
    USERS_CREATE = "users:create"
    USERS_UPDATE = "users:update"
    CUSTOMERS_READ = "customers:read"
    CUSTOMERS_WRITE = "customers:write"
    EQUIPMENT_READ = "equipment:read"
    EQUIPMENT_WRITE = "equipment:write"
    CATALOG_READ = "catalog:read"
    CATALOG_WRITE = "catalog:write"


PERMISSIONS: dict[Role, frozenset[Permission]] = {
    Role.ADMIN: frozenset(
        {
            Permission.WORKSPACE_READ,
            Permission.COMPANY_READ,
            Permission.COMPANY_UPDATE,
            Permission.USERS_LIST,
            Permission.USERS_CREATE,
            Permission.USERS_UPDATE,
            Permission.CUSTOMERS_READ,
            Permission.CUSTOMERS_WRITE,
            Permission.EQUIPMENT_READ,
            Permission.EQUIPMENT_WRITE,
            Permission.CATALOG_READ,
            Permission.CATALOG_WRITE,
        }
    ),
    Role.ATTENDANT: frozenset(
        {
            Permission.WORKSPACE_READ,
            Permission.CUSTOMERS_READ,
            Permission.CUSTOMERS_WRITE,
            Permission.EQUIPMENT_READ,
            Permission.EQUIPMENT_WRITE,
            Permission.CATALOG_READ,
        }
    ),
    Role.TECHNICIAN: frozenset({Permission.WORKSPACE_READ}),
}
