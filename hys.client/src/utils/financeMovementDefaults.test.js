import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultStatusDefinitionId } from './financeMovementDefaults.js';

test('returns the id of the marked finance status', () => {
  assert.equal(getDefaultStatusDefinitionId([
    { id: 1, kind: 'cash', isDefault: true },
    { id: 2, kind: 'status', isDefault: false },
    { id: 3, kind: 'status', isDefault: true },
  ]), '3');
});

test('leaves status unselected when no default is marked', () => {
  assert.equal(getDefaultStatusDefinitionId([
    { id: 2, kind: 'status', isDefault: false },
  ]), '');
});
