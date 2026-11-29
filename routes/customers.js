var express = require('express');
var store = require('../lib/store');
var ledger = require('../lib/ledger');

var router = express.Router();

router.get('/customers', function (req, res) {
  var db = store.read();
  res.json({
    customers: ledger.listCustomers(db),
    settlements: (db.settlements || []).slice(0, 25)
  });
});

router.post('/customers/:id/settle', function (req, res) {
  var body = req.body || {};
  var mode = (typeof body.mode === 'string' && body.mode.trim()) || 'upi';
  var note = typeof body.note === 'string' ? body.note : '';
  var result = store.update(function (db) {
    var payment = ledger.recordSettlement(db, req.params.id, body.amount, mode, note);
    if (payment.ok) {
      store.appendAudit(db, 'KHATA_SETTLEMENT',
        payment.customer.name + ' settled ₹' + payment.settlement.amount + ' via ' + mode.toUpperCase());
    }
    return payment;
  });

  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }

  res.status(201).json(result);
});

module.exports = router;
