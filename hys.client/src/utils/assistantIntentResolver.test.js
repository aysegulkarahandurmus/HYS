import assert from 'node:assert/strict';
import test from 'node:test';
import { MENU_TREE } from '../data/menuRegistry.js';
import { findNavigationCommand } from './assistantIntentResolver.js';

test('Turkish warehouse list and definition intents resolve to warehouse definitions', () => {
    const permissions = ['warehouses.menu'];

    assert.equal(findNavigationCommand('depo listesi', permissions)?.id, 'warehouses');
    assert.equal(findNavigationCommand('depo tanımları', permissions)?.id, 'warehouses');
    assert.equal(findNavigationCommand('Depo Tanımları göster', permissions)?.id, 'warehouses');
    assert.equal(findNavigationCommand('depo listesini açar mısın', permissions)?.id, 'warehouses');
    assert.equal(findNavigationCommand('depo tanımlarını göster', permissions)?.id, 'warehouses');
});

test('navigation intents respect the canonical screen permission', () => {
    assert.equal(findNavigationCommand('depo listesi', []), null);
});

test('new canonical menu screens are discoverable without AI-specific mappings', () => {
    const addedMenuTree = [
        {
            key: 'reports',
            label: 'Raporlar',
            children: [
                { id: 'report-center', label: 'Rapor Merkezi', permission: 'reports.read' },
            ],
        },
    ];

    assert.equal(findNavigationCommand('rapor merkezi', ['reports.read'], addedMenuTree)?.id, 'report-center');
    assert.equal(findNavigationCommand('rapor merkezi', [], addedMenuTree), null);
});

test('favorites, transfers, AI, and user guide are nested under System', () => {
    const systemGroup = MENU_TREE.find((group) => group.key === 'sistem');
    const systemScreenIds = systemGroup.children.map((entry) => entry.id || entry.screens?.map((screen) => screen.id) || [])
        .flat();

    for (const screenId of ['favorites', 'excel-import', 'ai-assistant', 'help']) {
        assert.ok(systemScreenIds.includes(screenId), `${screenId} should be under System`);
    }
});

test('account security uses a dedicated permission and is not public', () => {
    const systemGroup = MENU_TREE.find((group) => group.key === 'sistem');
    const accountSecurity = systemGroup.children
        .flatMap((entry) => entry.screens || [entry])
        .find((screen) => screen.id === 'account-security');

    assert.equal(accountSecurity.permission, 'account-security.read');
    assert.equal(accountSecurity.public, undefined);
});

test('ambiguous menu phrases do not choose an arbitrary screen', () => {
    const ambiguousMenuTree = [
        { key: 'first', label: 'First', children: [{ id: 'first-screen', label: 'Ortak Kayıt', public: true }] },
        { key: 'second', label: 'Second', children: [{ id: 'second-screen', label: 'Ortak Kayıt', public: true }] },
    ];

    assert.equal(findNavigationCommand('ortak kayıt', [], ambiguousMenuTree), null);
});
