const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, beforeEach, test } = require('node:test');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-test-'));
const dbFile = path.join(directory, 'test.json');
const secret = 'only-for-tests';
process.env.SHOPLEDGER_DB_FILE = dbFile;
process.env.SHOPLEDGER_ADMIN_KEY = secret;
const app = require('../server');
const config = require('../config');
let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});

beforeEach(() => {
  fs.writeFileSync(dbFile, JSON.stringify({
    products: [{ id: 1, name: 'Rice', hsn: '1006', stock: 19, reserved: 3, price: 10 }],
    customers: [{ id: 1, name: 'Test customer', totalBilled: 2432.01, totalSettled: 1200 }]
  }));
});

after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  fs.rmSync(directory, { recursive: true, force: true });
});

function post(route, body) {
  return fetch(base + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

function readDb() {
  return JSON.parse(fs.readFileSync(dbFile, 'utf8'));
}

test('checkout and cancellation preserve stock through real HTTP routes', async () => {
  const items = [{ id: 1, qty: 16 }];
  for (const status of ['cancelled', 'unexpected']) {
    assert.equal((await post('/api/orders', { items, status })).status, 400);
  }
  assert.equal((await post('/api/orders', { items: [{ id: 1, qty: 2.5 }] })).status, 400);
  assert.equal((await post('/api/orders', { items: [{ id: 1, qty: 9 }, { id: 1, qty: 8 }] })).status, 409);
  assert.equal(readDb().products[0].stock, 19);

  const created = await post('/api/orders', { items, status: 'pending' });
  assert.equal(created.status, 201);
  const order = await created.json();
  assert.equal(order.status, 'pending');
  assert.deepEqual([readDb().products[0].stock, readDb().products[0].reserved], [3, 3]);
  const dashboard = await (await fetch(base + '/api/reports/dashboard')).json();
  assert.equal(dashboard.summary.grossRevenue, 0);
  assert.equal(dashboard.summary.pendingCount, 1);

  assert.equal((await post('/api/orders/' + order.id + '/cancel', {})).status, 200);
  assert.equal((await post('/api/orders/' + order.id + '/cancel', {})).status, 400);
  assert.deepEqual([readDb().products[0].stock, readDb().products[0].reserved], [19, 3]);
});

test('invalid filters and settlements are rejected without storing changes', async () => {
  assert.equal((await fetch(base + '/api/orders?from=2022-02-31')).status, 400);
  assert.equal((await fetch(base + '/api/orders?from=2022-02-01&to=2022-01-01')).status, 400);
  const original = fs.readFileSync(dbFile, 'utf8');
  for (const amount of ['abc', '1232.02']) {
    assert.equal((await post('/api/customers/1/settle', { amount })).status, 400);
  }
  assert.equal(fs.readFileSync(dbFile, 'utf8'), original);
  const settled = await post('/api/customers/1/settle', { amount: '500' });
  assert.equal(settled.status, 201);
  assert.equal((await settled.json()).customer.balance, 732.01);
  assert.equal(readDb().customers[0].totalSettled, 1700);
});

test('the catalog, live pricing preview and printed invoice agree on checkout inputs', async () => {
  const catalog = await (await fetch(base + '/api/products?search=rice')).json();
  assert.deepEqual(catalog.map(({ name, sellable, gstPercent }) => ({ name, sellable, gstPercent })),
    [{ name: 'Rice', sellable: 16, gstPercent: 5 }]);
  const coupons = await (await fetch(base + '/api/coupons')).json();
  assert.ok(coupons.some(coupon => coupon.code === 'WELCOME'));
  const customers = await (await fetch(base + '/api/customers')).json();
  assert.equal(customers.customers[0].balance, 1232.01);

  const cart = { items: [{ id: 1, qty: 2 }], coupon: 'WELCOME' };
  const preview = await (await post('/api/pricing/preview', cart)).json();
  assert.equal(preview.couponStatus.valid, true);
  const order = await (await post('/api/orders', cart)).json();
  assert.equal(order.total, preview.totals.total);
  const stored = await (await fetch(base + '/api/orders/' + order.id)).json();
  assert.equal(stored.tax, preview.totals.tax);

  const invoice = await fetch(base + '/orders/' + order.id + '/invoice');
  assert.equal(invoice.status, 200);
  assert.match(await invoice.text(), /Invoice Total<\/td><td class="r">₹19\.95<\/td>/);
  const audit = await (await fetch(base + '/api/reports/gst-reconciliation')).json();
  assert.equal(audit.mismatchCount, 0);
});

test('admin export requires the configured Bearer header and disables caching', async () => {
  const route = base + '/api/admin/export';
  assert.equal((await fetch(route)).status, 403);
  assert.equal((await fetch(route + '?key=' + secret)).status, 403);
  const headers = { Authorization: 'Bearer ' + secret };
  const result = await fetch(route, { headers });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.equal((await result.json()).products[0].id, 1);
  config.adminKey = '';
  try {
    assert.equal((await fetch(route, { headers })).status, 404);
  } finally {
    config.adminKey = secret;
  }
});

test('while another process holds the write lock, HTTP returns 503 without losing a write', async () => {
  const release = path.join(directory, 'release');
  const worker = spawn(process.execPath, ['-e', `
    const fs = require('node:fs');
    require('./lib/store').update(db => {
      process.send('locked');
      const signal = new Int32Array(new SharedArrayBuffer(4));
      const deadline = Date.now() + 5000;
      while (!fs.existsSync(process.env.TEST_RELEASE)) {
        if (Date.now() >= deadline) throw new Error('Timed out waiting for test release');
        Atomics.wait(signal, 0, 0, 10);
      }
      db.products[0].stock += 1;
      return { ok: true };
    });
  `], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, TEST_RELEASE: release },
    stdio: ['ignore', 'ignore', 'inherit', 'ipc']
  });
  const exit = once(worker, 'exit');
  try {
    const locked = once(worker, 'message');
    assert.equal(await Promise.race([locked.then(([message]) => message), exit.then(() => 'exited')]), 'locked');
    const body = { items: [{ id: 1, qty: 2 }] };
    const busy = await post('/api/orders', body);
    assert.equal(busy.status, 503);
    assert.equal(busy.headers.get('retry-after'), '1');
    assert.equal(readDb().products[0].stock, 19);
    fs.writeFileSync(release, '');
    assert.deepEqual(await exit, [0, null]);
    const retry = await post('/api/orders', body);
    assert.equal(retry.status, 201);
    assert.equal((await retry.json()).status, 'completed');
    assert.deepEqual([readDb().products[0].stock, readDb().orders.length], [18, 1]);
    assert.equal(fs.existsSync(dbFile + '.lock'), false);
  } finally {
    worker.kill();
    await exit;
  }
});
