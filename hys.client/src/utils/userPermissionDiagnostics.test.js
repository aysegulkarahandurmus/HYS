import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPermissionSources, getDirectOverrideValue } from './userPermissionDiagnostics.js';

test('direct overrides map allow deny and inherit states independently', () => {
    const overrides = [
        { permissionCode: 'warehouses.read', isGranted: true },
        { permissionCode: 'items.read', isGranted: false },
    ];

    assert.equal(getDirectOverrideValue(overrides, 'warehouses.read'), 'grant');
    assert.equal(getDirectOverrideValue(overrides, 'items.read'), 'deny');
    assert.equal(getDirectOverrideValue(overrides, 'stock-movements.read'), 'inherit');
});

test('diagnostic source display identifies multiple granting and denying sources', () => {
    const sources = [
        { kind: 'role', name: 'Depo Uzmanı', isGranted: true },
        { kind: 'group-direct-grant', name: 'Herkes', isGranted: true },
        { kind: 'group-direct-deny', name: 'Muhasebe', isGranted: false },
    ];

    assert.equal(
        formatPermissionSources(sources),
        'Depo Uzmanı (ver), Herkes (ver), Muhasebe (engelle)',
    );
});
