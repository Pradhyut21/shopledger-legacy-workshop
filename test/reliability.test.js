const assert = require('node:assert/strict');
const test = require('node:test');
const dates = require('../lib/dates');
const inventory = require('../lib/inventory');
const ledger = require('../lib/ledger');
const orders = require('../lib/orders');
const reports = require('../lib/reports');

test('the last sellable units are available, including quantities across duplicate lines', () => {
  const products = [{ id: 3, name: 'Rice', stock: 19, reserved: 3 }];
  assert.equal(inventory.check(products, [{ id: 3, qty: 16 }]).ok, true);
  assert.equal(inventory.check(products, [{ id: 3, qty: 10 }, { id: '3', qty: 7 }]).ok, false);
  assert.equal(inventory.check(products, [{ id: 3, qty: -1 }]).ok, false);
});

test('cancellation returns physical stock once and preserves wholesale reservations', () => {
  const product = { id: 3, stock: 42, reserved: 7 };
  const db = { products: [product], orders: [{ id: 1, items: [{ id: 3, qty: 2 }] }] };
  assert.equal(orders.cancel(db, 1).ok, true);
  assert.deepEqual([product.stock, product.reserved], [44, 7]);
  assert.equal(orders.cancel(db, 1).ok, false);
  assert.deepEqual([product.stock, product.reserved], [44, 7]);
});

test('settlements accept decimal strings and reject invalid, excessive and sub-paise payments', () => {
  const customer = { id: 1, totalBilled: 2432.01, totalSettled: 1200 };
  const db = { customers: [customer], nextSettlementId: 10, settlements: [] };
  assert.equal(ledger.recordSettlement(db, 1, '500').ok, true);
  assert.deepEqual([customer.totalSettled, customer.balance], [1700, 732.01]);
  for (const amount of ['abc', '  ', -1, true, [2], '732.02', '0.001', Infinity]) {
    assert.equal(ledger.recordSettlement(db, 1, amount).ok, false, String(amount));
  }
  assert.deepEqual([customer.totalSettled, db.nextSettlementId, db.settlements.length], [1700, 11, 1]);
  assert.equal(ledger.recordSettlement(db, 1, '732.01').ok, true);
  assert.equal(customer.balance, 0);
});

test('order history sorts across months and years and uses inclusive date filters', () => {
  const db = { orders: [
    { id: 1, date: '28/12/2021' },
    { id: 2, date: '30/01/2022' },
    { id: 3, date: '18/02/2022' },
    { id: 4, date: '2022-02-18' },
    { id: 5, date: '1/1/2022' }
  ] };
  assert.deepEqual(orders.list(db).map(o => o.id), [4, 3, 2, 5, 1]);
  assert.deepEqual(orders.list(db, { from: '2022-01-01', to: '30/01/2022' }).map(o => o.id), [2, 5]);
  assert.throws(() => orders.list(db, { from: '2022-02-31' }), /valid date/);
  assert.equal(dates.getFiscalYear('01/04/2022'), 'FY22-23');
});

test('only completed and legacy unstamped sales count in financial totals', () => {
  const stats = reports.getDashboardSummary({ orders: [
    { total: 110, tax: 10, discount: 5, status: 'completed' },
    { total: 250, tax: 20, discount: 8, status: 'pending' },
    { total: 450, tax: 30, discount: 9, status: 'cancelled' },
    { total: 50, tax: 0, discount: 0 }
  ] });
  assert.deepEqual(
    [stats.grossRevenue, stats.totalTaxCollected, stats.totalDiscountGiven, stats.pendingCount, stats.cancelledCount],
    [160, 10, 5, 1, 1]
  );
});
