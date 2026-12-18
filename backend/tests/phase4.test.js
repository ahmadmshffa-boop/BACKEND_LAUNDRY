const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { PassThrough } = require('node:stream');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_teteh_laundry_32chars';
process.env.JWT_EXPIRES_IN = '8h';
process.env.CORS_ORIGIN = 'http://localhost:5173';

const db = require('../src/config/db');
const app = require('../src/app');

function invokeApp(expressApp, { method = 'GET', url = '/', headers = {}, body = undefined } = {}) {
  return new Promise((resolve, reject) => {
    const reqStream = new PassThrough();
    const rawBody = body !== undefined ? JSON.stringify(body) : null;

    const reqHeaders = {
      host: 'localhost:5000',
      ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
    };

    if (rawBody !== null) {
      reqHeaders['content-type'] = reqHeaders['content-type'] || 'application/json';
      reqHeaders['content-length'] = String(Buffer.byteLength(rawBody));
    }

    reqStream.method = method.toUpperCase();
    reqStream.url = url;
    reqStream.headers = reqHeaders;
    reqStream.httpVersion = '1.1';
    reqStream.httpVersionMajor = 1;
    reqStream.httpVersionMinor = 1;
    reqStream.connection = { remoteAddress: '127.0.0.1' };
    reqStream.socket = { remoteAddress: '127.0.0.1' };

    const res = new http.ServerResponse(reqStream);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      const rawText = Buffer.concat(chunks).toString('utf8');
      const separatorIdx = rawText.indexOf('\r\n\r\n');
      const payloadText = separatorIdx !== -1 ? rawText.slice(separatorIdx + 4) : rawText;

      let parsedBody = payloadText;
      try {
        parsedBody = payloadText ? JSON.parse(payloadText) : null;
      } catch (_) {
        // biarkan raw string
      }

      const result = {
        status: res.statusCode,
        headers: res.getHeaders(),
        body: parsedBody,
      };
      origEnd(chunk, encoding, cb);
      resolve(result);
    };

    res.on('error', reject);
    if (rawBody !== null) reqStream.push(rawBody);
    reqStream.push(null);
    expressApp(reqStream, res);
  });
}

function createPhase4MockDb(passwordHash) {
  const state = {
    users: [
      {
        id: 1,
        username: 'admin',
        full_name: 'Admin FreshFold',
        email: 'admin@tetehlaundry.local',
        password_hash: passwordHash,
        user_role: 'ADMIN',
        account_status: 'ACTIVE',
        created_at: new Date('2026-10-11T02:00:00.000Z'),
        updated_at: new Date('2026-10-11T02:00:00.000Z'),
      },
      {
        id: 2,
        username: 'pegawai',
        full_name: 'Staf Operasional',
        email: 'pegawai@tetehlaundry.local',
        password_hash: passwordHash,
        user_role: 'STAFF',
        account_status: 'ACTIVE',
        created_at: new Date('2026-10-12T02:00:00.000Z'),
        updated_at: new Date('2026-10-12T02:00:00.000Z'),
      },
    ],
    customers: [
      {
        id: 1,
        customer_name: 'Nadia Putri',
        phone_number: '081298761234',
        street_address: 'Jl. Melati No. 18, Jakarta Selatan',
        created_at: new Date('2026-10-11T02:00:00.000Z'),
        updated_at: new Date('2026-10-11T02:00:00.000Z'),
      },
    ],
    services: [
      {
        id: 1,
        service_name: 'Cuci Setrika',
        unit_type: 'kg',
        unit_price: 10000,
        duration_hours: 72,
        is_active: 1,
        created_at: new Date('2026-10-11T02:00:00.000Z'),
        updated_at: new Date('2026-10-11T02:00:00.000Z'),
      },
      {
        id: 2,
        service_name: 'Layanan Nonaktif',
        unit_type: 'item',
        unit_price: 20000,
        duration_hours: 24,
        is_active: 0,
        created_at: new Date('2026-10-11T02:00:00.000Z'),
        updated_at: new Date('2026-10-11T02:00:00.000Z'),
      },
    ],
    transactions: [],
    histories: [],
  };

  let nextTxId = 1;
  let nextHistoryId = 1;

  function joinTx(t) {
    const cust = state.customers.find((c) => c.id === t.customer_id);
    const svc = state.services.find((s) => s.id === t.service_id);
    return {
      ...t,
      customer_name: cust.customer_name,
      phone_number: cust.phone_number,
      street_address: cust.street_address,
      service_name: svc.service_name,
      unit_type: svc.unit_type,
      unit_price: svc.unit_price,
    };
  }

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.includes('FROM users')) {
      if (q.includes('LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)')) {
        const idf = String(params[0]).toLowerCase();
        const found = state.users.find(
          (u) => u.username.toLowerCase() === idf || u.email.toLowerCase() === idf
        );
        return [found ? [{ ...found }] : [], []];
      }
      if (q.includes('WHERE id = ?')) {
        const found = state.users.find((u) => u.id === Number(params[0]));
        return [found ? [{ ...found }] : [], []];
      }
    }

    if (q.includes('FROM customers c') && q.includes('WHERE c.id = ?')) {
      const cust = state.customers.find((c) => c.id === Number(params[0]));
      return [cust ? [{ ...cust, transaction_count: 0, total_spent: 0 }] : [], []];
    }

    if (q.includes('FROM services') && q.includes('WHERE id = ?')) {
      const svc = state.services.find((s) => s.id === Number(params[0]));
      return [svc ? [{ ...svc }] : [], []];
    }

    if (q.includes('SELECT tx_code FROM transactions WHERE tx_code LIKE ?')) {
      const prefix = String(params[0]).replace('%', '');
      const matching = state.transactions
        .filter((t) => t.tx_code.startsWith(prefix))
        .sort((a, b) => b.tx_code.localeCompare(a.tx_code));
      return [matching.length > 0 ? [{ tx_code: matching[0].tx_code }] : [], []];
    }

    if (q.startsWith('INSERT INTO transactions')) {
      const [
        tx_code,
        customer_id,
        service_id,
        handled_by_user_id,
        qty_amount,
        unit_price_snapshot,
        total_amount,
        tx_status,
        payment_status,
        payment_method,
        created_at,
        estimated_at,
      ] = params;
      const created = {
        id: nextTxId++,
        tx_code,
        customer_id,
        service_id,
        handled_by_user_id,
        qty_amount,
        unit_price_snapshot,
        total_amount,
        tx_status,
        payment_status,
        payment_method,
        created_at,
        estimated_at,
        updated_at: created_at,
      };
      state.transactions.push(created);
      return [{ insertId: created.id, affectedRows: 1 }, []];
    }

    if (q.startsWith('INSERT INTO transaction_status_histories')) {
      const [transaction_id, recorded_status, status_note, updated_by_user_id, recorded_at] = params;
      const h = {
        id: nextHistoryId++,
        transaction_id,
        recorded_status,
        status_note,
        updated_by_user_id,
        recorded_at,
      };
      state.histories.push(h);
      return [{ insertId: h.id, affectedRows: 1 }, []];
    }

    if (q.startsWith('SELECT id, tx_code, tx_status FROM transactions WHERE id = ? FOR UPDATE')) {
      const tx = state.transactions.find((t) => t.id === Number(params[0]));
      return [tx ? [{ id: tx.id, tx_code: tx.tx_code, tx_status: tx.tx_status }] : [], []];
    }

    if (q.startsWith('UPDATE transactions SET tx_status = ? WHERE id = ?')) {
      const [tx_status, id] = params;
      const tx = state.transactions.find((t) => t.id === Number(id));
      if (!tx) return [{ affectedRows: 0 }, []];
      tx.tx_status = tx_status;
      tx.updated_at = new Date();
      return [{ affectedRows: 1 }, []];
    }

    if (q.startsWith('UPDATE transactions SET payment_status = ?, payment_method = ? WHERE id = ?')) {
      const [payment_status, payment_method, id] = params;
      const tx = state.transactions.find((t) => t.id === Number(id));
      if (!tx) return [{ affectedRows: 0 }, []];
      tx.payment_status = payment_status;
      tx.payment_method = payment_method;
      tx.updated_at = new Date();
      return [{ affectedRows: 1 }, []];
    }

    if (q.includes('FROM transaction_status_histories') && q.includes('WHERE transaction_id = ?')) {
      const rows = state.histories
        .filter((h) => h.transaction_id === Number(params[0]))
        .sort((a, b) => a.id - b.id);
      return [rows.map((h) => ({ ...h })), []];
    }

    if (q.includes('FROM transactions t') && q.includes('WHERE LOWER(t.tx_code) = LOWER(?)')) {
      const code = String(params[0]).toLowerCase();
      const tx = state.transactions.find((t) => t.tx_code.toLowerCase() === code);
      return [tx ? [joinTx(tx)] : [], []];
    }

    if (q.includes('FROM transactions t') && q.includes('WHERE t.id = ?')) {
      const tx = state.transactions.find((t) => t.id === Number(params[0]));
      return [tx ? [joinTx(tx)] : [], []];
    }

    if (q.includes('FROM transactions t')) {
      let list = state.transactions.map(joinTx);
      let idx = 0;
      if (q.includes('t.tx_code LIKE ?')) {
        const term = String(params[idx]).slice(1, -1).toLowerCase();
        idx += 4;
        list = list.filter(
          (t) =>
            t.tx_code.toLowerCase().includes(term) ||
            t.customer_name.toLowerCase().includes(term) ||
            t.service_name.toLowerCase().includes(term) ||
            t.tx_status.toLowerCase().includes(term)
        );
      }
      if (q.includes('t.tx_status = ?')) {
        const st = params[idx++];
        list = list.filter((t) => t.tx_status === st);
      }
      if (q.includes('t.payment_status = ?')) {
        const ps = params[idx++];
        list = list.filter((t) => t.payment_status === ps);
      }

      if (q.includes('COUNT(*) AS totalItems')) {
        return [[{ totalItems: list.length }], []];
      }
      return [list, []];
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return {
    execute,
    async withTransaction(callback) {
      return callback({ execute });
    },
  };
}

describe('Teteth Laundry Backend — Transaksi & Tracking Publik API', () => {
  let staffToken;

  beforeEach(async () => {
    const hash = await bcrypt.hash('laundry123', 4);
    const mockDb = createPhase4MockDb(hash);
    db.execute = mockDb.execute;
    db.withTransaction = mockDb.withTransaction;

    const staffLogin = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'pegawai', password: 'laundry123' },
    });
    staffToken = staffLogin.body.data.token;
  });

  it('Membuat transaksi secara atomik, menghitung total di server, dan generate kode LDR berurutan', async () => {
    // Kuantitas <= 0 ditolak (422)
    const badQty = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { customerId: 1, serviceId: 1, quantity: 0 },
    });
    assert.equal(badQty.status, 422);

    // Layanan nonaktif ditolak (422 SERVICE_INACTIVE)
    const inactiveSvc = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { customerId: 1, serviceId: 2, quantity: 2 },
    });
    assert.equal(inactiveSvc.status, 422);
    assert.equal(inactiveSvc.body.meta.code, 'SERVICE_INACTIVE');

    // Transaksi pertama
    const tx1 = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: {
        customerId: 1,
        serviceId: 1,
        quantity: 3.5,
        paymentStatus: 'DP',
        paymentMethod: 'QRIS',
        note: 'Pisahkan pakaian putih',
      },
    });
    assert.equal(tx1.status, 201);
    assert.match(tx1.body.data.code, /^LDR-\d{8}-001$/);
    assert.equal(tx1.body.data.total, 35000);
    assert.equal(tx1.body.data.status, 'Menunggu');
    assert.equal(tx1.body.data.statusHistory.length, 1);

    // Transaksi kedua di hari yang sama -> -002
    const tx2 = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { customerId: 1, serviceId: 1, quantity: 2 },
    });
    assert.equal(tx2.status, 201);
    assert.match(tx2.body.data.code, /^LDR-\d{8}-002$/);
    assert.equal(tx2.body.data.total, 20000);
  });

  it('Update status cucian, update pembayaran, list filter, dan tracking publik tanpa mengekspos alamat/HP', async () => {
    const created = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { customerId: 1, serviceId: 1, quantity: 4.5, paymentStatus: 'Belum Bayar', paymentMethod: 'Tunai' },
    });
    const txId = created.body.data.id;
    const txCode = created.body.data.code;

    const statusRes = await invokeApp(app, {
      method: 'PATCH',
      url: `/api/v1/transactions/${txId}/status`,
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { status: 'Siap Diambil', note: 'Quality check selesai' },
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.status, 'Siap Diambil');
    assert.equal(statusRes.body.data.statusHistory.length, 2);

    const paymentRes = await invokeApp(app, {
      method: 'PATCH',
      url: `/api/v1/transactions/${txId}/payment`,
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { paymentStatus: 'Lunas', paymentMethod: 'Transfer' },
    });
    assert.equal(paymentRes.status, 200);
    assert.equal(paymentRes.body.data.paymentStatus, 'Lunas');
    assert.equal(paymentRes.body.data.paymentMethod, 'Transfer');

    const listRes = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/transactions?status=Siap%20Diambil&paymentStatus=Lunas',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, 1);

    // Tracking publik (tanpa JWT, case-insensitive)
    const trackRes = await invokeApp(app, {
      method: 'GET',
      url: `/api/v1/tracking/${txCode.toLowerCase()}`,
    });
    assert.equal(trackRes.status, 200);
    assert.equal(trackRes.body.data.customerName, 'Nadia Putri');
    assert.equal(trackRes.body.data.statusHistory.length, 2);
    assert.equal(trackRes.body.data.phone, undefined);
    assert.equal(trackRes.body.data.address, undefined);

    const notFoundTrack = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/tracking/LDR-99999999-999',
    });
    assert.equal(notFoundTrack.status, 404);
    assert.equal(notFoundTrack.body.meta.code, 'TRACKING_NOT_FOUND');
  });
});
