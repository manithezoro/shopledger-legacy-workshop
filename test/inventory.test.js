'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

test('inventory check permits a sale that consumes exactly remaining sellable stock', () => {
  const cases = [
    {
      products: [{ id: 1, name: 'A2 Gir Cow Ghee 500ml', stock: 1, reserved: 0 }],
      items: [{ id: 1, qty: 1 }],
    },
    {
      products: [{ id: 2, name: 'Byadgi Chilli Powder', stock: 4, reserved: 3 }],
      items: [{ id: 2, qty: 1 }],
    },
  ];

  for (const sample of cases) {
    assert.deepEqual(inventory.check(sample.products, sample.items), { ok: true });
  }
});

test('inventory check rejects a quantity above remaining sellable stock', () => {
  const products = [{ id: 1, name: 'A2 Gir Cow Ghee 500ml', stock: 1, reserved: 0 }];

  assert.equal(inventory.check(products, [{ id: 1, qty: 2 }]).ok, false);
});

test('cancelling pending order #1007 returns its items to physical stock', () => {
  const db = {
    products: [
      { id: 6, name: 'A2 Gir Cow Ghee 500ml', stock: 1, reserved: 0 },
      { id: 4, name: 'Cold-Pressed Sunflower Oil 1L', stock: 22, reserved: 4 },
    ],
    orders: [{
      id: 1007,
      status: 'pending',
      items: [{ id: 6, qty: 2 }, { id: 4, qty: 2 }],
    }],
  };

  const result = orders.cancel(db, 1007, 'Cancelled from Order History');

  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.deepEqual(db.products.map((product) => product.stock), [3, 24]);
  assert.deepEqual(db.products.map((product) => product.reserved), [0, 4]);
});
