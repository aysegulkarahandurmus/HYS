import test from 'node:test';
import assert from 'node:assert/strict';
import { withSelectedItemUnit } from './financeMovementLine.js';

test('selecting a finance line item fills its defined unit', () => {
  const line = { itemId: '', unit: 'old unit' };
  assert.deepEqual(withSelectedItemUnit(line, 12, [{ id: 12, unit: 'Gr' }]), {
    itemId: '12',
    unit: 'Gr',
  });
});

test('clearing a finance line item clears its previous unit', () => {
  assert.deepEqual(withSelectedItemUnit(
    { itemId: '12', unit: 'Gr' },
    '',
    [{ id: 12, unit: 'Gr' }],
  ), { itemId: '', unit: '' });
});
