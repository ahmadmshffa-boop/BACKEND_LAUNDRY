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
        // biarkan raw string untuk CSV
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

function createPhase5MockDb(passwordHash) {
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
    transactions: [
      {
        id: 1,
        code: 'LDR-20261011-001',
        createdAt: new Date('2026-10-11T09:00:00.000Z'),
        customerName: 'Nadia Putri',
        serviceName: 'Cuci Setrika',
        quantity: 4.5,
        unit: 'kg',
        total: 45000,
        status: 'Disetrika',
        paymentStatus: 'Lunas',
        paymentMethod: 'QRIS',
      },
      {
        id: 2,
        code: 'LDR-20261012-002',
        createdAt: new Date('2026-10-12T10:00:00.000Z'),
        customerName: 'Rizky Pratama',
        serviceName: 'Cuci Kering',
        quantity: 3,
        unit: 'kg',
        total: 21000,
        status: 'Dicuci',
        paymentStatus: 'DP',
        paymentMethod: 'Tunai',
      },
    ],
    storeSetting: {
      id: 1,
      setting_key: 'primary_outlet',
      outlet_name: 'TETEH LAUNDRY',
      outlet_tagline: 'WET CLEAN & EXPRESS SERVICE',
      branch_label: 'BUKIT DURI',
      outlet_address: 'Jl. ROOS BARAT 4 Jakarta Selatan',
      outlet_phone: '0857-7265-4880',
      outlet_nib: '021 8304279',
      default_note_footer: 'Simpan nota ini sebagai bukti pengambilan.',
      updated_at: new Date('2026-10-11T02:00:00.000Z'),
    },
  };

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

    if (q.includes('FROM store_settings')) {
      return [[{ ...state.storeSetting }], []];
    }

    if (q.startsWith('UPDATE store_settings')) {
      const [
        outlet_name,
        outlet_tagline,
        branch_label,
        outlet_address,
        outlet_phone,
        outlet_nib,
        default_note_footer,
      ] = params;
      state.storeSetting = {
        ...state.storeSetting,
        outlet_name,
        outlet_tagline,
        branch_label,
        outlet_address,
        outlet_phone,
        outlet_nib,
        default_note_footer,
        updated_at: new Date(),
      };
      return [{ affectedRows: 1 }, []];
    }

    if (q.includes('FROM transactions t')) {
      let list = [...state.transactions];
      let idx = 0;
      if (q.includes('t.created_at >= ?')) {
        const startIso = String(params[idx++]).slice(0, 10);
        list = list.filter((t) => t.createdAt.toISOString().slice(0, 10) >= startIso);
      }
      if (q.includes('t.created_at <= ?')) {
        const endIso = String(params[idx++]).slice(0, 10);
        list = list.filter((t) => t.createdAt.toISOString().slice(0, 10) <= endIso);
      }

      if (q.includes('AS paidRevenue')) {
        const paidRevenue = list
          .filter((t) => t.paymentStatus === 'Lunas')
          .reduce((s, t) => s + t.total, 0);
        const unpaidReceivable = list
          .filter((t) => ['Belum Bayar', 'DP'].includes(t.paymentStatus))
          .reduce((s, t) => s + t.total, 0);
        return [
          [
            {
              totalTransactions: list.length,
              paidRevenue,
              unpaidReceivable,
            },
          ],
          [],
        ];
      }

      return [list, []];
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return { execute };
}

describe('Teteth Laundry Backend — Laporan Keuangan, CSV & Pengaturan Outlet', () => {
  let adminToken;
  let staffToken;

  beforeEach(async () => {
    const hash = await bcrypt.hash('laundry123', 4);
    const mockDb = createPhase5MockDb(hash);
    db.execute = mockDb.execute;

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

  it('Laporan keuangan dan ekspor CSV menolak STAFF (403) dan bekerja untuk ADMIN', async () => {
    const staffReport = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/reports/transactions',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(staffReport.status, 403);

    const staffCsv = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/reports/transactions/export',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(staffCsv.status, 403);

    const badRange = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/reports/transactions?startDate=2026-10-15&endDate=2026-10-10',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(badRange.status, 400);

    const reportRes = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/reports/transactions?startDate=2026-10-11&endDate=2026-10-12',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(reportRes.status, 200);
    assert.deepEqual(reportRes.body.data.summary, {
      totalTransactions: 2,
      paidRevenue: 45000,
      unpaidReceivable: 21000,
    });

    const csvRes = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/reports/transactions/export?startDate=2026-10-11&endDate=2026-10-11',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(csvRes.status, 200);
    assert.match(String(csvRes.headers['content-type']), /text\/csv/);
    assert.match(String(csvRes.headers['content-disposition']), /laporan-laundry\.csv/);
    assert.equal(csvRes.body.startsWith('\uFEFF'), true);
    assert.equal(csvRes.body.includes('LDR-20261011-001'), true);
    assert.equal(csvRes.body.includes('LDR-20261012-002'), false);
  });

  it('Pengaturan outlet dapat dibaca STAFF & ADMIN, dan hanya ADMIN yang dapat memperbarui', async () => {
    const staffGet = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/settings/store',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(staffGet.status, 200);
    assert.equal(staffGet.body.data.outletName, 'TETEH LAUNDRY');

    const staffPut = await invokeApp(app, {
      method: 'PUT',
      url: '/api/v1/settings/store',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: {
        outletName: 'TETEH LAUNDRY BARU',
        outletTagline: 'EXPRESS',
        branchLabel: 'TEBET',
        outletAddress: 'Jl. Tebet',
        outletPhone: '08123456789',
      },
    });
    assert.equal(staffPut.status, 403);

    const adminPut = await invokeApp(app, {
      method: 'PUT',
      url: '/api/v1/settings/store',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        outletName: 'TETEH LAUNDRY BUKIT DURI',
        outletTagline: 'WET CLEAN & EXPRESS',
        branchLabel: 'BUKIT DURI',
        outletAddress: 'Jl. Roos Barat 4',
        outletPhone: '0857-7265-4880',
        outletNib: '021 8304279',
        defaultNoteFooter: 'Terima kasih telah mencuci di Teteh Laundry.',
      },
    });
    assert.equal(adminPut.status, 200);
    assert.equal(adminPut.body.data.outletName, 'TETEH LAUNDRY BUKIT DURI');
  });
});
