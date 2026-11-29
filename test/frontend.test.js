const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('browser tables render stored names, labels and notes as text', () => {
  const text = 'A & B <sample> "quoted"';
  const encoded = 'A &amp; B &lt;sample&gt; &quot;quoted&quot;';
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) elements.set(id, { value: '', style: {} });
    return elements.get(id);
  }

  const data = {
    '/api/products': [{ id: 1, sku: 'RICE', name: text, price: 10, stock: 3 }],
    '/api/orders': [{ id: 1, customer: text, items: [{ name: text, qty: 1 }] }],
    '/api/customers': {
      customers: [{ id: 1, name: text }],
      settlements: [{ customerName: text, note: text }]
    },
    '/api/reports/gst-reconciliation': { rows: [{ orderId: 1, customer: text, matched: true }] }
  };
  class Request {
    open(method, url) { this.path = url.split('?')[0]; }
    send() {
      this.responseText = JSON.stringify(data[this.path] || {});
      this.status = 200;
      this.onload();
    }
  }
  const context = {
    XMLHttpRequest: Request,
    window: {},
    document: { getElementById: element, querySelector: element, querySelectorAll: () => [] }
  };
  const script = fs.readFileSync(path.join(__dirname, '../public/js/app.js'), 'utf8');
  vm.runInNewContext(script, context);
  context.loadOrders();
  for (const id of [
    '#products tbody', '#orders tbody', 'customer-select', 'settle-customer',
    '#customers-table tbody', 'settlements-list', '#inventory-audit-table tbody', '#recon-table tbody'
  ]) {
    assert.ok(element(id).innerHTML.includes(encoded), id);
    assert.ok(!element(id).innerHTML.includes(text), id);
  }
});
