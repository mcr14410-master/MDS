/**
 * Integrations-Tests Lieferanten: mehrere Lieferanten ohne Lieferantennummer (leere Felder → NULL),
 * Eindeutigkeit von Name und Nummer mit deutschen Meldungen, Migration 1737000130000.
 * Läuft nur über tests/integration/run.js (Wegwerf-Datenbank).
 */
if (!(process.env.DB_NAME || '').includes('test')) {
  console.error('Abbruch: nur gegen eine Test-Datenbank (DB_NAME mit „test“) – Aufruf über tests/integration/run.js');
  process.exit(1);
}

const assert = require('node:assert/strict');
const pool = require('../../src/config/db');
const suppliersController = require('../../src/controllers/suppliersController');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

const fakeRes = () => ({ statusCode: 200, status(c) { this.statusCode = c; return this; }, json(d) { this.body = d; return this; } });
const call = async (fn, req) => { const res = fakeRes(); await fn(req, res); return res; };

// So schickt das Formular einen Lieferanten mit leeren Feldern
const formular = (name, extra = {}) => ({
  name, supplier_code: '', contact_person: '', email: '', phone: '', fax: '', website: '',
  address_line1: '', address_line2: '', postal_code: '', city: '', country: 'Deutschland',
  tax_id: '', payment_terms: '', delivery_time_days: null, minimum_order_value: null,
  currency: 'EUR', rating: null, is_preferred: false, is_active: true, notes: '', ...extra
});

(async () => {
  const adminId = (await pool.query("SELECT id FROM users WHERE username = 'admin'")).rows[0].id;
  const create = (body) => call(suppliersController.createSupplier, { body, user: { id: adminId } });
  const update = (id, body) => call(suppliersController.updateSupplier, { params: { id: String(id) }, body, user: { id: adminId } });

  console.log('Ohne Lieferantennummer');
  let a, b;
  await test('Zwei Lieferanten ohne Nummer anlegen → beide 201, Nummer und leere Felder NULL', async () => {
    const ra = await create(formular('Test Lieferant A'));
    const rb = await create(formular('Test Lieferant B', { supplier_code: '   ' }));
    assert.equal(ra.statusCode, 201, JSON.stringify(ra.body));
    assert.equal(rb.statusCode, 201, JSON.stringify(rb.body));
    a = ra.body.data; b = rb.body.data;
    assert.equal(a.supplier_code, null);
    assert.equal(b.supplier_code, null);
    assert.equal(a.email, null);
    assert.equal(a.notes, null);
    assert.equal(a.country, 'Deutschland');
  });
  await test('Lieferant ohne Nummer aktualisieren (Formular schickt \'\') → 200', async () => {
    const res = await update(b.id, formular('Test Lieferant B', { city: 'Musterstadt' }));
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.supplier_code, null);
    assert.equal(res.body.data.city, 'Musterstadt');
  });
  await test('Feld leeren → NULL', async () => {
    const res = await update(b.id, formular('Test Lieferant B', { city: '' }));
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.city, null);
  });
  await test('Leere Währung → EUR', async () => {
    const res = await update(b.id, formular('Test Lieferant B', { currency: '' }));
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.currency, 'EUR');
  });

  console.log('Eindeutigkeit');
  await test('Gleiche Nummer beim Anlegen → 400 mit deutscher Meldung', async () => {
    const r1 = await create(formular('Test Lieferant C', { supplier_code: 'L-0001' }));
    assert.equal(r1.statusCode, 201, JSON.stringify(r1.body));
    const r2 = await create(formular('Test Lieferant D', { supplier_code: 'L-0001' }));
    assert.equal(r2.statusCode, 400);
    assert.equal(r2.body.message, 'Es gibt bereits einen Lieferanten mit dieser Lieferantennummer');
  });
  await test('Gleiche Nummer beim Aktualisieren → 400', async () => {
    const res = await update(a.id, formular('Test Lieferant A', { supplier_code: 'L-0001' }));
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, 'Es gibt bereits einen Lieferanten mit dieser Lieferantennummer');
  });
  await test('Gleicher Name → 400 mit deutscher Meldung', async () => {
    const res = await create(formular('Test Lieferant A'));
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, 'Es gibt bereits einen Lieferanten mit diesem Namen');
  });
  await test('Ohne Name → 400', async () => {
    const res = await create(formular(''));
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, 'Lieferantenname ist erforderlich');
  });
  await test('Bewertung 6 → 400', async () => {
    const res = await update(a.id, formular('Test Lieferant A', { rating: 6 }));
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, 'Die Bewertung muss zwischen 1 und 5 liegen');
  });

  console.log('Migration');
  await test('Altbestand mit \'\' → NULL (Migration 1737000130000)', async () => {
    const migration = require('../../migrations/1737000130000_lieferanten-leere-nummer');
    await pool.query("UPDATE suppliers SET supplier_code = '' WHERE id = $1", [a.id]);
    const sql = [];
    migration.up({ sql: (q) => sql.push(q) });
    for (const q of sql) await pool.query(q);
    const row = (await pool.query('SELECT supplier_code FROM suppliers WHERE id = $1', [a.id])).rows[0];
    assert.equal(row.supplier_code, null);
    const kept = (await pool.query("SELECT count(*)::int AS n FROM suppliers WHERE supplier_code = 'L-0001'")).rows[0].n;
    assert.equal(kept, 1);
  });

  console.log(`\n${passed} Tests bestanden`);
})()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => process.exit());
