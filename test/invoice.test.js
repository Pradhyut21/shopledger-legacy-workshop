const assert = require('node:assert/strict');
const test = require('node:test');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

const order = {
  id: 1002,
  coupon: 'SAVE10',
  subtotal: 1020,
  discount: 102,
  tax: 45.90,
  total: 963.90,
  items: [
    { id: 1, name: 'Rice', sku: 'GRN-001', price: 640, qty: 1, hsn: '1006' },
    { id: 4, name: 'Oil', sku: 'OIL-001', price: 190, qty: 2, hsn: '1512' }
  ]
};

test('checkout applies SAVE10 before GST for order 1002', () => {
  const { discount, tax, total } = pricing.computeTotals(order.items, order.coupon);
  assert.deepEqual({ discount, tax, total }, { discount: 102, tax: 45.90, total: 963.90 });
});

test('invoice matches the checkout tax, discount and total for order 1002', () => {
  const figures = invoice.computeInvoiceFigures(order);
  const { discount, tax, total, cgst, sgst } = figures;
  assert.deepEqual({ discount, tax, total, cgst, sgst }, {
    discount: 102, tax: 45.90, total: 963.90, cgst: 22.95, sgst: 22.95
  });
  assert.deepEqual(figures.rows.map(({ sku, gstPercent, lineTax }) => (
    { sku, gstPercent, lineTax }
  )), [
    { sku: 'GRN-001', gstPercent: 5, lineTax: 28.80 },
    { sku: 'OIL-001', gstPercent: 5, lineTax: 17.10 }
  ]);
  assert.equal(reports.getGstReconciliation({ orders: [order] }).mismatchCount, 0);
  const html = invoice.render(order);
  assert.match(html, /₹963\.90/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice and checkout agree for an uncouponed 18% line', () => {
  const items = [{ name: 'Tea', price: 140, qty: 1, hsn: '0902' }];
  assert.equal(invoice.computeInvoiceFigures({ items }).total, 165.20);
});

test('invoice preserves the SAVE10 cap before calculating tax', () => {
  const items = [{ name: 'Groundnut oil', hsn: '1508', price: 1120, qty: 2 }];
  const { discount, tax, total } = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10' });
  assert.deepEqual({ discount, tax, total }, { discount: 150, tax: 104.50, total: 2194.50 });
});

test('invoice uses the checkout HSN slabs and respects a stored zero rate', () => {
  const items = [
    { name: 'Butter', hsn: '0405', price: 100, qty: 1 },
    { name: 'Exempt item', gstRate: 0, price: 100, qty: 1 }
  ];
  const figures = invoice.computeInvoiceFigures({ items });
  assert.deepEqual(figures.rows.map(row => row.gstPercent), [12, 0]);
  assert.equal(figures.tax, 12);
});

test('reconciliation flags a one-paise GST difference even when totals match', () => {
  const staleLedger = { ...order, tax: 45.91 };
  const audit = reports.getGstReconciliation({ orders: [staleLedger] });
  assert.equal(audit.mismatchCount, 1);
  assert.equal(audit.rows[0].delta, 0);
  assert.equal(audit.rows[0].matched, false);
  assert.equal(audit.rows[0].invoiceTax, 45.90);
});
