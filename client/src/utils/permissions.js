export const ROLES = Object.freeze({
  ADMINISTRATOR: "ADMINISTRATOR",
  FARM_OWNER: "FARM_OWNER",
  FARM_MANAGER: "FARM_MANAGER",
  FARM_WORKER: "FARM_WORKER",
  VET_OFFICER: "VET_OFFICER",
});

export const PERMISSIONS = Object.freeze({
  VIEW_DASHBOARD: "dashboard:view",
  VIEW_HERD: "herd:view",
  VIEW_MILK: "milk:view",
  VIEW_FEED: "feed:view",
  VIEW_BREEDING: "breeding:view",
  VIEW_REPORTS: "reports:view",
  VIEW_FINANCE: "finance:view",
  VIEW_SALES: "sales:view",
  VIEW_NOTIFICATIONS: "notifications:view",

  CREATE_ANIMAL: "animal:create",
  UPDATE_ANIMAL: "animal:update",
  DELETE_ANIMAL: "animal:delete",

  MANAGE_USERS: "users:manage",
  MANAGE_STAFF: "staff:manage",
});

const STANDARD_VIEW_PERMISSIONS = [
  PERMISSIONS.VIEW_DASHBOARD,
  PERMISSIONS.VIEW_HERD,
  PERMISSIONS.VIEW_MILK,
  PERMISSIONS.VIEW_FEED,
  PERMISSIONS.VIEW_BREEDING,
  PERMISSIONS.VIEW_REPORTS,
  PERMISSIONS.VIEW_NOTIFICATIONS,
];

export const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.ADMINISTRATOR]: ["*"],

  [ROLES.FARM_OWNER]: [
    ...STANDARD_VIEW_PERMISSIONS,
    PERMISSIONS.VIEW_FINANCE,
    PERMISSIONS.VIEW_SALES,
    PERMISSIONS.CREATE_ANIMAL,
    PERMISSIONS.UPDATE_ANIMAL,
    PERMISSIONS.DELETE_ANIMAL,
    PERMISSIONS.MANAGE_STAFF,
  ],

  [ROLES.FARM_MANAGER]: [
    ...STANDARD_VIEW_PERMISSIONS,
    PERMISSIONS.VIEW_FINANCE,
    PERMISSIONS.VIEW_SALES,
    PERMISSIONS.CREATE_ANIMAL,
    PERMISSIONS.UPDATE_ANIMAL,
  ],

  [ROLES.FARM_WORKER]: [...STANDARD_VIEW_PERMISSIONS],

  [ROLES.VET_OFFICER]: [...STANDARD_VIEW_PERMISSIONS],
});

export function hasPermission(user, permission) {
  if (!user || !user.role || !permission) {
    return false;
  }

  const permissions = ROLE_PERMISSIONS[user.role] || [];

  return permissions.includes("*") || permissions.includes(permission);
}
