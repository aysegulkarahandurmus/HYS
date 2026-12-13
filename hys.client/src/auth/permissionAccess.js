let currentPermissions = new Set();

export const setCurrentPermissions = (permissionCodes) => {
    currentPermissions = new Set(Array.isArray(permissionCodes) ? permissionCodes : []);
};

export const hasPermission = (permissionCode) => currentPermissions.has(permissionCode);
