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
    FLOW_READ = "workflows:read"
    FLOW_WRITE = "workflows:write"
    QUOTE_WRITE = "quotes:manage"
    ORDER_CREATE = "orders:create"
    ORDER_READ = "orders:read"
    ORDER_OPERATE = "orders:operate"
    ORDER_CANCEL = "orders:cancel"
    CHECKLIST_MANAGE = "checklists:manage"
    EVIDENCE_SHARE = "evidence:share"
    PORTAL_MANAGE = "portal:manage"
    RECURRENCE_MANAGE = "recurrence:manage"
    RECURRENCE_SETTINGS = "recurrence:settings"
    DASHBOARD_READ = "dashboard:read"
    NOTIFICATION_MANAGE = "notifications:manage"
    FISCAL_SIMULATE = "fiscal:simulate"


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
            Permission.FLOW_READ,
            Permission.QUOTE_WRITE,
            Permission.ORDER_CREATE,
            Permission.ORDER_READ,
            Permission.ORDER_OPERATE,
            Permission.ORDER_CANCEL,
            Permission.CATALOG_WRITE,
            Permission.FLOW_WRITE,
            Permission.CHECKLIST_MANAGE,
            Permission.EVIDENCE_SHARE,
            Permission.PORTAL_MANAGE,
            Permission.RECURRENCE_MANAGE,
            Permission.RECURRENCE_SETTINGS,
            Permission.DASHBOARD_READ,
            Permission.NOTIFICATION_MANAGE,
            Permission.FISCAL_SIMULATE,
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
            Permission.FLOW_READ,
            Permission.QUOTE_WRITE,
            Permission.ORDER_CREATE,
            Permission.ORDER_READ,
            Permission.ORDER_OPERATE,
            Permission.ORDER_CANCEL,
            Permission.EVIDENCE_SHARE,
            Permission.PORTAL_MANAGE,
            Permission.RECURRENCE_MANAGE,
            Permission.DASHBOARD_READ,
            Permission.NOTIFICATION_MANAGE,
        }
    ),
    Role.TECHNICIAN: frozenset(
        {Permission.WORKSPACE_READ, Permission.ORDER_READ, Permission.ORDER_OPERATE}
    ),
}
