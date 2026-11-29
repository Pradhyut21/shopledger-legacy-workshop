var fs = require('fs');
var path = require('path');
var randomUUID = require('node:crypto').randomUUID;

var DB_FILE = process.env.SHOPLEDGER_DB_FILE
  ? path.resolve(process.env.SHOPLEDGER_DB_FILE)
  : path.join(__dirname, '..', 'data', 'db.json');
var LOCK_FILE = DB_FILE + '.lock';

function ensureStructure(db) {
  if (!db.products) db.products = [];
  if (!db.orders) db.orders = [];
  if (!db.customers) db.customers = [];
  if (!db.settlements) db.settlements = [];
  if (!db.auditLog) db.auditLog = [];
  if (!db.nextOrderId) db.nextOrderId = 1001;
  if (!db.nextSettlementId) db.nextSettlementId = 501;
  return db;
}

exports.read = function () {
  var raw = fs.readFileSync(DB_FILE, 'utf8');
  var parsed = JSON.parse(raw);
  return ensureStructure(parsed);
};

function write(db) {
  var tempFile = DB_FILE + '.' + randomUUID() + '.tmp.json';
  try {
    fs.writeFileSync(tempFile, JSON.stringify(ensureStructure(db), null, 2), { flag: 'wx' });
    fs.renameSync(tempFile, DB_FILE);
  } finally {
    fs.rmSync(tempFile, { force: true });
  }
}

// The lock spans read, validation and commit, including writers in other processes.
// A rejected change returns its error without saving any mutations.
exports.update = function (change) {
  var lock;
  try {
    lock = fs.openSync(LOCK_FILE, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    var busy = new Error('ShopLedger is saving another change. Retry shortly.');
    busy.code = 'SHOPLEDGER_DB_BUSY';
    throw busy;
  }
  try {
    var db = exports.read();
    var result = change(db);
    if (result.ok) write(db);
    return result;
  } finally {
    fs.closeSync(lock);
    fs.unlinkSync(LOCK_FILE);
  }
};

exports.appendAudit = function (db, action, details) {
  if (!db.auditLog) db.auditLog = [];
  db.auditLog.unshift({
    ts: new Date().toISOString(),
    action: action,
    details: details || ''
  });
  if (db.auditLog.length > 100) {
    db.auditLog = db.auditLog.slice(0, 100);
  }
};
