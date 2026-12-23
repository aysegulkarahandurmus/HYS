export function getDirectOverrideValue(overrides, permissionCode) {
    const override = (overrides || []).find((item) => item.permissionCode === permissionCode);
    if (!override) return 'inherit';
    return override.isGranted ? 'grant' : 'deny';
}

export function formatPermissionSources(sources) {
    if (!sources?.length) return 'Atanmamış';
    return sources
        .map((source) => `${source.name}${source.isGranted ? ' (ver)' : ' (engelle)'}`)
        .join(', ');
}
