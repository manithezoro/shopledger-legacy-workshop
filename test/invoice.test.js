'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function makeOrder(items, coupon, id) {
  const totals = pricing.computeTotals(items, coupon || '');
  return {
    id: id || 1,
    date: '29/11/2026',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    status: 'completed',
    items: items.map((item) => ({ ...item })),
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
  };
}

test('invoice uses the billed HSN GST rate and matches the stored order total', () => {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }];
  const order = makeOrder(items);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 5);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.cgst, 2.5);
  assert.equal(figures.sgst, 2.5);
  assert.equal(figures.total, order.total);
});

test('invoice applies the same percentage coupon and post-discount GST as checkout', () => {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 1000, qty: 1 }];
  const order = makeOrder(items, 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { subtotal: figures.subtotal, discount: figures.discount, tax: figures.tax, total: figures.total },
    { subtotal: order.subtotal, discount: order.discount, tax: order.tax, total: order.total }
  );
  assert.equal(figures.rows[0].lineTax, 45);
  assert.equal(figures.cgst, 22.5);
  assert.equal(figures.sgst, 22.5);
});

test('invoice matches Anil Kulkarni order #1002 with SAVE10 and mixed HSN rates', () => {
  const order = makeOrder([
    { id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 },
    { id: 4, name: 'Sunflower oil', hsn: '1512', price: 190, qty: 2 },
  ], 'SAVE10', 1002);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.subtotal, 1020);
  assert.equal(order.discount, 102);
  assert.equal(order.tax, 45.9);
  assert.equal(order.total, 963.9);
  assert.deepEqual(figures.rows.map((row) => row.gstPercent), [5, 5]);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.total, order.total);
});

test('invoice honors the SAVE10 discount cap on order #1004', () => {
  const order = makeOrder([
    { id: 5, name: 'Groundnut oil', hsn: '1508', price: 1120, qty: 2 },
  ], 'SAVE10', 1004);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.subtotal, 2240);
  assert.equal(order.discount, 150);
  assert.equal(order.tax, 104.5);
  assert.equal(order.total, 2194.5);
  assert.equal(figures.discount, 150);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.total, order.total);
});

test('invoice preserves mixed 5%, 12%, and 18% HSN rates on orders #1001 and #1007', () => {
  const order1001 = makeOrder([
    { id: 8, name: 'Tea', hsn: '0902', price: 140, qty: 2 },
    { id: 2, name: 'Toor dal', hsn: '0713', price: 165, qty: 2 },
  ], '', 1001);
  const order1007 = makeOrder([
    { id: 6, name: 'Ghee', hsn: '0405', price: 450, qty: 2 },
    { id: 4, name: 'Sunflower oil', hsn: '1512', price: 190, qty: 2 },
  ], '', 1007);
  const figures1001 = invoice.computeInvoiceFigures(order1001);
  const figures1007 = invoice.computeInvoiceFigures(order1007);

  assert.deepEqual(figures1001.rows.map((row) => row.gstPercent), [18, 5]);
  assert.equal(order1001.tax, 66.9);
  assert.equal(figures1001.tax, order1001.tax);
  assert.equal(figures1001.total, order1001.total);
  assert.deepEqual(figures1007.rows.map((row) => row.gstPercent), [12, 5]);
  assert.equal(order1007.tax, 127);
  assert.equal(figures1007.tax, order1007.tax);
  assert.equal(figures1007.total, order1007.total);
});

test('invoice keeps order #1008 with only 18% HSN items and no coupon unchanged', () => {
  const order = makeOrder([
    { id: 8, name: 'Tea', hsn: '0902', price: 140, qty: 1 },
    { id: 12, name: 'Kokum sherbet', hsn: '2106', price: 180, qty: 2 },
  ], '', 1008);
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(figures.rows.map((row) => row.gstPercent), [18, 18]);
  assert.equal(order.tax, 90);
  assert.equal(order.total, 590);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.total, order.total);
});

test('invoice HTML prints the matching CGST and SGST amounts without a reconciliation warning', () => {
  const order = makeOrder([
    { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 },
  ]);
  const html = invoice.render(order);

  assert.match(html, /CGST<\/td><td class="r">[^<]*2\.50/);
  assert.match(html, /SGST<\/td><td class="r">[^<]*2\.50/);
  assert.match(html, /Invoice Total<\/td><td class="r">[^<]*105\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});
