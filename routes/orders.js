var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');

var router = express.Router();

router.get('/orders', function (req, res) {
  var db = store.read();
  var filters = {
    status: req.query.status || 'all',
    search: req.query.search || '',
    from: req.query.from || '',
    to: req.query.to || ''
  };
  try {
    res.json(orders.list(db, filters));
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    res.status(400).json({ error: error.message });
  }
});

router.get('/orders/:id', function (req, res) {
  var db = store.read();
  var o = orders.get(db, req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  res.json(o);
});

function rejectOrder(status, error) {
  return { ok: false, status: status, error: error };
}

function createOrder(db, body, status) {
  var items = [];

  for (var i = 0; i < body.items.length; i++) {
    var line = body.items[i];
    if (!line || typeof line !== 'object') return rejectOrder(400, 'Invalid order line');
    var p = inventory.find(db.products, line.id);
    if (!p) {
      return rejectOrder(400, 'Unknown product ID ' + line.id);
    }
    var q = typeof line.qty === 'number' || typeof line.qty === 'string' ? Number(line.qty) : NaN;
    if (!Number.isSafeInteger(q) || q < 1) {
      return rejectOrder(400, 'Quantity must be a positive whole number');
    }

    // Note: hsn is stored on line items; tax slab is resolved via lib/tax.js
    items.push({
      id: p.id,
      sku: p.sku,
      name: p.name,
      hsn: p.hsn,
      price: p.price,
      qty: q
    });
  }

  var stock = inventory.check(db.products, items);
  if (!stock.ok) {
    return rejectOrder(409, stock.msg);
  }

  var sub = pricing.subtotal(items);
  var rawCoupon = coupons.normalizeCode(body.coupon);
  if (rawCoupon) {
    var checkCoupon = coupons.validate(rawCoupon, sub);
    if (!checkCoupon.valid) {
      return rejectOrder(400, checkCoupon.error);
    }
  }

  var totals = pricing.computeTotals(items, rawCoupon);
  var paymentMode = typeof body.paymentMode === 'string' ? body.paymentMode.toLowerCase() : 'cash';
  var customerName = (typeof body.customer === 'string' && body.customer.trim()) || 'Walk-in';
  var customerId = body.customerId ? Number(body.customerId) : null;

  if (customerId) {
    var custObj = ledger.findCustomer(db, customerId);
    if (custObj) {
      customerName = custObj.name;
    }
  }

  if (paymentMode === 'khata') {
    if (!customerId) {
      return rejectOrder(400, 'Select a registered Khata customer account for credit billing');
    }
    var khataRes = ledger.chargeOrderToKhata(db, customerId, totals.total);
    if (!khataRes.ok) {
      return rejectOrder(409, khataRes.error);
    }
  }

  inventory.reserve(db.products, items);

  var order = orders.add(db, {
    customer: customerName,
    customerId: customerId,
    paymentMode: paymentMode,
    status: status,
    items: items,
    coupon: rawCoupon,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  });

  store.appendAudit(db, 'ORDER_CREATED', 'Order #' + order.id + ' (' + customerName + ') ₹' + order.total.toFixed(2));
  return { ok: true, order: order };
}

router.post('/orders', function (req, res) {
  var body = req.body || {};
  var status = body.status === undefined ? 'completed' : body.status;
  if (status !== 'completed' && status !== 'pending') {
    return res.status(400).json({ error: 'New order status must be completed or pending' });
  }
  if (!Array.isArray(body.items) || !body.items.length) {
    return res.status(400).json({ error: 'Pick at least one item to place an order' });
  }
  var result = store.update(function (db) { return createOrder(db, body, status); });
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  res.status(201).json(result.order);
});

router.post('/orders/:id/cancel', function (req, res) {
  var reason = (req.body && typeof req.body.reason === 'string' && req.body.reason.trim()) ||
    'Cancelled from order desk';
  var result = store.update(function (db) {
    var cancellation = orders.cancel(db, req.params.id, reason);
    if (cancellation.ok) {
      store.appendAudit(db, 'ORDER_CANCELLED', 'Order #' + cancellation.order.id + ' cancelled');
    }
    return cancellation;
  });

  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }

  res.json(result.order);
});

module.exports = router;
