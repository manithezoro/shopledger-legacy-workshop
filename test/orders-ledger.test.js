'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const dates = require('../lib/dates');
const ledger = require('../lib/ledger');
const orders = require('../lib/orders');

const sampleOrders = [
  { id: 1004, date: '30/01/2022' },
  { id: 1001, date: '28/12/2021' },
  { id: 1008, date: '15/03/2022' },
];

test('Order History sorts orders newest first across calendar years', () => {
  const result = orders.list({ orders: sampleOrders });

  assert.deepEqual(result.map((order) => order.id), [1008, 1004, 1001]);
});

test('ISO date range returns only orders within the inclusive calendar dates', () => {
  const result = orders.list(
    { orders: sampleOrders },
    { from: '2022-03-01', to: '2022-03-31' }
  );

  assert.deepEqual(result.map((order) => order.id), [1008]);
});

test('date normalization keeps fiscal-year results for both supported date formats', () => {
  assert.equal(dates.getFiscalYear('28/12/2021'), 'FY21-22');
  assert.equal(dates.getFiscalYear('2022-03-15'), 'FY21-22');
  assert.equal(dates.getFiscalYear('15/04/2022'), 'FY22-23');
});

test('Khata settlement converts a string amount to a number before updating totals', () => {
  const db = {
    customers: [{
      id: 1,
      name: 'Meera Joshi',
      openingBalance: 450,
      totalBilled: 1982.01,
      totalSettled: 1200,
    }],
    nextSettlementId: 505,
    settlements: [],
  };

  const result = ledger.recordSettlement(db, 1, '500', 'cash', 'Part payment');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});
