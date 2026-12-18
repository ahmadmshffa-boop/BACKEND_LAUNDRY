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

function createPhase3MockDb(passwordHash) {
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
        street_address: 'Jl. Melati No. 18',
        created_at: new Date('2026-10-11T02:00:00.000Z'),
        updated_at: new Date('2026-10-11T02:00:00.000Z'),
      },
      {
        id: 2,
        customer_name: 'Rizky Pratama',
        phone_number: '081377665544',
        street_address: 'Jl. Cendana No. 4',
        created_at: new Date('2026-10-12T02:00:00.000Z'),
        updated_at: new Date('2026-10-12T02:00:00.000Z'),
      },
    ],
    services: [
      {
        id: 1,
        service_name: 'Cuci Kering',
        unit_type: 'kg',
        unit_price: 7000,
        duration_hours: 48,
        is_active: 1,
        created_at: new Date('2026-10-11T02:00:00.000Z'),
        updated_at: new Date('2026-10-11T02:00:00.000Z'),
      },
      {
        id: 2,
        service_name: 'Cuci Setrika',
        unit_type: 'kg',
        unit_price: 10000,
        duration_hours: 72,
        is_active: 0,
        created_at: new Date('2026-10-11T02:00:00.000Z'),
        updated_at: new Date('2026-10-11T02:00:00.000Z'),
      },
    ],
    transactions: [
      {
        id: 1,
        tx_code: 'LDR-20261011-001',
        customer_id: 1,
        service_id: 1,
        qty_amount: 4.5,
        total_amount: 31500,
        tx_status: 'Siap Diambil',
        payment_status: 'Lunas',
        payment_method: 'QRIS',
        created_at: new Date(),
        estimated_at: new Date(),
      },
    ],
  };

  let nextCustomerId = 3;
  let nextServiceId = 3;

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    // Users lookup for authMiddleware & login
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

    // Dashboard queries
    if (q.includes('AS todayTransactionsCount')) {
      const today = new Date().toISOString().slice(0, 10);
      const todayTransactionsCount = state.transactions.filter(
        (t) => t.created_at.toISOString().slice(0, 10) === today
      ).length;
      const revenuePaid = state.transactions
        .filter((t) => t.payment_status === 'Lunas')
        .reduce((acc, t) => acc + t.total_amount, 0);
      const activeCount = state.transactions.filter(
        (t) => !['Siap Diambil', 'Selesai/Diserahkan'].includes(t.tx_status)
      ).length;
      const readyCount = state.transactions.filter((t) => t.tx_status === 'Siap Diambil').length;
      return [[{ todayTransactionsCount, revenuePaid, activeCount, readyCount }], []];
    }

    if (q.includes('GROUP BY tx_status')) {
      const counts = new Map();
      for (const tx of state.transactions) {
        counts.set(tx.tx_status, (counts.get(tx.tx_status) || 0) + 1);
      }
      return [Array.from(counts.entries()).map(([status, count]) => ({ status, count })), []];
    }

    if (q.includes('t.tx_code AS code') && q.includes('LIMIT 5')) {
      const rows = state.transactions.slice(0, 5).map((t) => {
        const cust = state.customers.find((c) => c.id === t.customer_id);
        const svc = state.services.find((s) => s.id === t.service_id);
        return {
          id: t.id,
          code: t.tx_code,
          customerId: t.customer_id,
          customerName: cust.customer_name,
          serviceId: t.service_id,
          serviceName: svc.service_name,
          quantity: t.qty_amount,
          unit: svc.unit_type,
          total: t.total_amount,
          status: t.tx_status,
          paymentStatus: t.payment_status,
          createdAt: t.created_at,
        };
      });
      return [rows, []];
    }

    // Customers queries
    if (q.includes('SELECT COUNT(*) AS transactionCount FROM transactions WHERE customer_id = ?')) {
      const count = state.transactions.filter((t) => t.customer_id === Number(params[0])).length;
      return [[{ transactionCount: count }], []];
    }

    if (q.includes('WHERE t.customer_id = ?')) {
      const rows = state.transactions
        .filter((t) => t.customer_id === Number(params[0]))
        .map((t) => {
          const svc = state.services.find((s) => s.id === t.service_id);
          return {
            id: t.id,
            code: t.tx_code,
            serviceId: t.service_id,
            serviceName: svc.service_name,
            quantity: t.qty_amount,
            unit: svc.unit_type,
            total: t.total_amount,
            status: t.tx_status,
            paymentStatus: t.payment_status,
            paymentMethod: t.payment_method,
            createdAt: t.created_at,
            estimatedAt: t.estimated_at,
          };
        });
      return [rows, []];
    }

    if (q.includes('FROM customers c') && q.includes('COUNT(*) AS totalItems')) {
      let list = [...state.customers];
      if (q.includes('c.customer_name LIKE ?')) {
        const term = String(params[0]).slice(1, -1).toLowerCase();
        list = list.filter(
          (c) =>
            c.customer_name.toLowerCase().includes(term) ||
            c.phone_number.toLowerCase().includes(term) ||
            (c.street_address || '').toLowerCase().includes(term)
        );
      }
      return [[{ totalItems: list.length }], []];
    }

    if (q.includes('FROM customers c') && q.includes('WHERE c.id = ?')) {
      const cust = state.customers.find((c) => c.id === Number(params[0]));
      if (!cust) return [[], []];
      const txs = state.transactions.filter((t) => t.customer_id === cust.id);
      return [
        [
          {
            ...cust,
            transaction_count: txs.length,
            total_spent: txs.reduce((s, t) => s + t.total_amount, 0),
          },
        ],
        [],
      ];
    }

    if (q.includes('FROM customers c') && q.includes('GROUP BY c.id')) {
      let list = [...state.customers];
      if (q.includes('c.customer_name LIKE ?')) {
        const term = String(params[0]).slice(1, -1).toLowerCase();
        list = list.filter(
          (c) =>
            c.customer_name.toLowerCase().includes(term) ||
            c.phone_number.toLowerCase().includes(term) ||
            (c.street_address || '').toLowerCase().includes(term)
        );
      }
      const rows = list.map((c) => {
        const txs = state.transactions.filter((t) => t.customer_id === c.id);
        return {
          ...c,
          transaction_count: txs.length,
          total_spent: txs.reduce((s, t) => s + t.total_amount, 0),
        };
      });
      return [rows, []];
    }

    if (q.startsWith('INSERT INTO customers')) {
      const [customer_name, phone_number, street_address] = params;
      const created = {
        id: nextCustomerId++,
        customer_name,
        phone_number,
        street_address,
        created_at: new Date(),
        updated_at: new Date(),
      };
      state.customers.push(created);
      return [{ insertId: created.id, affectedRows: 1 }, []];
    }

    if (q.startsWith('UPDATE customers')) {
      const [customer_name, phone_number, street_address, id] = params;
      const target = state.customers.find((c) => c.id === Number(id));
      if (!target) return [{ affectedRows: 0 }, []];
      target.customer_name = customer_name;
      target.phone_number = phone_number;
      target.street_address = street_address;
      target.updated_at = new Date();
      return [{ affectedRows: 1 }, []];
    }

    if (q.startsWith('DELETE FROM customers')) {
      const idx = state.customers.findIndex((c) => c.id === Number(params[0]));
      if (idx === -1) return [{ affectedRows: 0 }, []];
      state.customers.splice(idx, 1);
      return [{ affectedRows: 1 }, []];
    }

    // Services queries
    if (q.includes('SELECT COUNT(*) AS transactionCount FROM transactions WHERE service_id = ?')) {
      const count = state.transactions.filter((t) => t.service_id === Number(params[0])).length;
      return [[{ transactionCount: count }], []];
    }

    if (q.includes('FROM services') && q.includes('WHERE id = ?')) {
      const svc = state.services.find((s) => s.id === Number(params[0]));
      return [svc ? [{ ...svc }] : [], []];
    }

    if (q.includes('FROM services')) {
      let list = [...state.services];
      if (q.includes('service_name LIKE ?')) {
        const term = String(params[0]).slice(1, -1).toLowerCase();
        list = list.filter((s) => s.service_name.toLowerCase().includes(term));
      }
      if (q.includes('is_active = 1')) {
        list = list.filter((s) => s.is_active === 1);
      }
      return [list.map((s) => ({ ...s })), []];
    }

    if (q.startsWith('INSERT INTO services')) {
      const [service_name, unit_type, unit_price, duration_hours, is_active] = params;
      const created = {
        id: nextServiceId++,
        service_name,
        unit_type,
        unit_price,
        duration_hours,
        is_active,
        created_at: new Date(),
        updated_at: new Date(),
      };
      state.services.push(created);
      return [{ insertId: created.id, affectedRows: 1 }, []];
    }

    if (q.startsWith('UPDATE services SET service_name = ?')) {
      const [service_name, unit_type, unit_price, duration_hours, is_active, id] = params;
      const target = state.services.find((s) => s.id === Number(id));
      if (!target) return [{ affectedRows: 0 }, []];
      target.service_name = service_name;
      target.unit_type = unit_type;
      target.unit_price = unit_price;
      target.duration_hours = duration_hours;
      target.is_active = is_active;
      target.updated_at = new Date();
      return [{ affectedRows: 1 }, []];
    }

    if (q.startsWith('UPDATE services SET is_active = ?')) {
      const [is_active, id] = params;
      const target = state.services.find((s) => s.id === Number(id));
      if (!target) return [{ affectedRows: 0 }, []];
      target.is_active = is_active;
      target.updated_at = new Date();
      return [{ affectedRows: 1 }, []];
    }

    if (q.startsWith('DELETE FROM services')) {
      const idx = state.services.findIndex((s) => s.id === Number(params[0]));
      if (idx === -1) return [{ affectedRows: 0 }, []];
      state.services.splice(idx, 1);
      return [{ affectedRows: 1 }, []];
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

describe('Teteth Laundry Backend — Dashboard, Pelanggan & Layanan API', () => {
  let adminToken;
  let staffToken;

  beforeEach(async () => {
    const hash = await bcrypt.hash('laundry123', 4);
    const mockDb = createPhase3MockDb(hash);
    db.execute = mockDb.execute;
    db.withTransaction = mockDb.withTransaction;

    const adminLogin = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'admin', password: 'laundry123' },
    });
    adminToken = adminLogin.body.data.token;

    const staffLogin = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'pegawai', password: 'laundry123' },
    });
    staffToken = staffLogin.body.data.token;
  });

  it('GET /api/v1/dashboard/summary dapat diakses ADMIN & STAFF serta mengembalikan KPI & 6 status', async () => {
    const unauth = await invokeApp(app, { method: 'GET', url: '/api/v1/dashboard/summary' });
    assert.equal(unauth.status, 401);

    const res = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/dashboard/summary',
      headers: { Authorization: `Bearer ${staffToken}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.kpis.revenuePaid, 31500);
    assert.equal(res.body.data.kpis.readyCount, 1);
    assert.equal(res.body.data.workflowBreakdown.length, 6);
    assert.equal(res.body.data.recentTransactions.length, 1);
  });

  it('CRUD Pelanggan bekerja dan menolak hapus pelanggan yang memiliki transaksi (409)', async () => {
    const listRes = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/customers?search=nadia',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, 1);
    assert.equal(listRes.body.data[0].transactionCount, 1);

    const detailRes = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/customers/1',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.transactions.length, 1);

    // Validasi telepon < 8 karakter -> 422
    const invalidPhone = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/customers',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { name: 'Budi', phone: '0812' },
    });
    assert.equal(invalidPhone.status, 422);

    // Create & update pelanggan baru
    const createRes = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/customers',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { name: 'Budi Santoso', phone: '081234567890', address: 'Jl. Tebet' },
    });
    assert.equal(createRes.status, 201);
    const createdId = createRes.body.data.id;

    const updateRes = await invokeApp(app, {
      method: 'PUT',
      url: `/api/v1/customers/${createdId}`,
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { name: 'Budi Santoso Update', phone: '081234567899', address: 'Jl. Tebet Barat' },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.name, 'Budi Santoso Update');

    // Hapus pelanggan yang punya transaksi -> 409
    const blockedDelete = await invokeApp(app, {
      method: 'DELETE',
      url: '/api/v1/customers/1',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(blockedDelete.status, 409);
    assert.equal(blockedDelete.body.meta.code, 'CUSTOMER_HAS_TRANSACTIONS');

    // Hapus pelanggan tanpa transaksi -> 200
    const deleteOk = await invokeApp(app, {
      method: 'DELETE',
      url: `/api/v1/customers/${createdId}`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(deleteOk.status, 200);
  });

  it('CRUD Layanan membatasi mutasi khusus ADMIN dan menolak hapus layanan yang sudah dipakai transaksi (409)', async () => {
    // STAFF boleh GET activeOnly
    const staffList = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/services?activeOnly=true',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(staffList.status, 200);
    assert.equal(staffList.body.data.length, 1);

    // STAFF ditolak POST/PUT/PATCH/DELETE (403)
    const staffCreate = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/services',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { name: 'Ekspres', unit: 'kg', price: 15000, durationHours: 6 },
    });
    assert.equal(staffCreate.status, 403);

    // ADMIN create layanan
    const createRes = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/services',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { name: 'Cuci Ekspres 6 Jam', unit: 'kg', price: 18000, durationHours: 6, active: true },
    });
    assert.equal(createRes.status, 201);
    const serviceId = createRes.body.data.id;

    // ADMIN toggle status
    const toggleRes = await invokeApp(app, {
      method: 'PATCH',
      url: `/api/v1/services/${serviceId}/status`,
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { active: false },
    });
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.data.active, false);

    // Hapus layanan yang dipakai transaksi (id 1) -> 409
    const blockedDelete = await invokeApp(app, {
      method: 'DELETE',
      url: '/api/v1/services/1',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(blockedDelete.status, 409);
    assert.equal(blockedDelete.body.meta.code, 'SERVICE_HAS_TRANSACTIONS');

    // Hapus layanan baru tanpa transaksi -> 200
    const deleteOk = await invokeApp(app, {
      method: 'DELETE',
      url: `/api/v1/services/${serviceId}`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(deleteOk.status, 200);
  });
});
