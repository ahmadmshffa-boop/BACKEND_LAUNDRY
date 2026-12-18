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

/**
 * Menjalankan Express app secara in-process tanpa membuka socket TCP
 * sehingga seluruh layer (helmet, cors, express.json, routes, middlewares, errorHandler) teruji penuh.
 */
function invokeApp(expressApp, { method = 'GET', url = '/', headers = {}, body = undefined } = {}) {
  return new Promise((resolve, reject) => {
    const reqStream = new PassThrough();
    const rawBody = body !== undefined ? JSON.stringify(body) : null;

    const reqHeaders = {
      host: 'localhost:5000',
      ...Object.fromEntries(
        Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
      ),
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
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      const rawText = Buffer.concat(chunks).toString('utf8');
      // Pisahkan header HTTP bila ServerResponse menulis header ke buffer
      const separatorIdx = rawText.indexOf('\r\n\r\n');
      const payloadText = separatorIdx !== -1 ? rawText.slice(separatorIdx + 4) : rawText;

      let parsedBody = payloadText;
      try {
        parsedBody = payloadText ? JSON.parse(payloadText) : null;
      } catch (_) {
        // biarkan raw string jika bukan JSON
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

    if (rawBody !== null) {
      reqStream.push(rawBody);
    }
    reqStream.push(null);

    expressApp(reqStream, res);
  });
}

function createInMemoryUsersDb(initialUsers) {
  let nextId = initialUsers.length + 1;
  const users = initialUsers.map((u) => ({ ...u }));

  function matchWhere(sql, params, row) {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    if (normalized.includes('WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)')) {
      const [id1, id2] = params;
      return (
        row.username.toLowerCase() === String(id1).toLowerCase() ||
        row.email.toLowerCase() === String(id2).toLowerCase()
      );
    }
    if (normalized.includes('WHERE LOWER(email) = LOWER(?)')) {
      const emailMatch = row.email.toLowerCase() === String(params[0]).toLowerCase();
      if (normalized.includes('AND id <> ?')) {
        return emailMatch && row.id !== Number(params[1]);
      }
      return emailMatch;
    }
    if (normalized.includes('WHERE LOWER(username) = LOWER(?)')) {
      const userMatch = row.username.toLowerCase() === String(params[0]).toLowerCase();
      if (normalized.includes('AND id <> ?')) {
        return userMatch && row.id !== Number(params[1]);
      }
      return userMatch;
    }
    if (normalized.includes('WHERE id = ?')) {
      return row.id === Number(params[0]);
    }
    if (normalized.includes("WHERE user_role = 'ADMIN' AND account_status = 'ACTIVE'")) {
      return row.user_role === 'ADMIN' && row.account_status === 'ACTIVE';
    }
    return true;
  }

  function applyListFilters(sql, params) {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    let idx = 0;
    let filtered = [...users];

    if (normalized.includes('(full_name LIKE ? OR email LIKE ? OR username LIKE ?)')) {
      const raw = String(params[idx]).slice(1, -1).replace(/\\([%_\\])/g, '$1').toLowerCase();
      idx += 3;
      filtered = filtered.filter(
        (u) =>
          u.full_name.toLowerCase().includes(raw) ||
          u.email.toLowerCase().includes(raw) ||
          u.username.toLowerCase().includes(raw)
      );
    }

    if (normalized.includes('user_role = ?')) {
      const role = params[idx++];
      filtered = filtered.filter((u) => u.user_role === role);
    }

    if (normalized.includes('account_status = ?')) {
      const status = params[idx++];
      filtered = filtered.filter((u) => u.account_status === status);
    }

    return filtered;
  }

  async function execute(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized === 'SELECT 1 AS ok') {
      return [[{ ok: 1 }], []];
    }

    if (normalized.startsWith('INSERT INTO users')) {
      const [username, full_name, email, password_hash, user_role, account_status] = params;
      if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
        const err = new Error('Duplicate entry');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const now = new Date();
      const newUser = {
        id: nextId++,
        username,
        full_name,
        email,
        password_hash,
        user_role,
        account_status,
        created_at: now,
        updated_at: now,
      };
      users.push(newUser);
      return [{ insertId: newUser.id, affectedRows: 1 }, []];
    }

    if (normalized.startsWith('UPDATE users SET full_name = ?')) {
      const [full_name, email, user_role, account_status, id] = params;
      const target = users.find((u) => u.id === Number(id));
      if (!target) {
        return [{ affectedRows: 0 }, []];
      }
      target.full_name = full_name;
      target.email = email;
      target.user_role = user_role;
      target.account_status = account_status;
      target.updated_at = new Date();
      return [{ affectedRows: 1 }, []];
    }

    if (normalized.startsWith('UPDATE users SET account_status = ?')) {
      const [account_status, id] = params;
      const target = users.find((u) => u.id === Number(id));
      if (!target) {
        return [{ affectedRows: 0 }, []];
      }
      target.account_status = account_status;
      target.updated_at = new Date();
      return [{ affectedRows: 1 }, []];
    }

    if (normalized.includes('COUNT(*) AS activeAdminCount')) {
      const count = users.filter((u) => matchWhere(normalized, params, u)).length;
      return [[{ activeAdminCount: count }], []];
    }

    if (normalized.includes('COUNT(*) AS totalAccounts')) {
      const totalAccounts = users.length;
      const activeAccounts = users.filter((u) => u.account_status === 'ACTIVE').length;
      const inactiveAccounts = users.filter((u) => u.account_status === 'INACTIVE').length;
      return [[{ totalAccounts, activeAccounts, inactiveAccounts }], []];
    }

    if (normalized.includes('COUNT(*) AS totalItems')) {
      const filtered = applyListFilters(normalized, params);
      return [[{ totalItems: filtered.length }], []];
    }

    if (normalized.includes('ORDER BY')) {
      let filtered = applyListFilters(normalized, params);
      const isAsc = normalized.includes('ASC, id ASC');
      let field = 'created_at';
      if (normalized.includes('ORDER BY full_name')) field = 'full_name';
      if (normalized.includes('ORDER BY email')) field = 'email';

      filtered.sort((a, b) => {
        const av = a[field] instanceof Date ? a[field].getTime() : String(a[field]);
        const bv = b[field] instanceof Date ? b[field].getTime() : String(b[field]);
        if (av < bv) return isAsc ? -1 : 1;
        if (av > bv) return isAsc ? 1 : -1;
        return isAsc ? a.id - b.id : b.id - a.id;
      });

      const limitMatch = normalized.match(/LIMIT (\d+) OFFSET (\d+)/);
      if (limitMatch) {
        const limit = Number(limitMatch[1]);
        const offset = Number(limitMatch[2]);
        filtered = filtered.slice(offset, offset + limit);
      }
      return [filtered.map((u) => ({ ...u })), []];
    }

    const matched = users.filter((u) => matchWhere(normalized, params, u));
    return [matched.slice(0, 1).map((u) => ({ ...u })), []];
  }

  return {
    users,
    execute,
    async withTransaction(callback) {
      return callback({ execute });
    },
    async pingDatabase() {
      return true;
    },
  };
}

describe('Teteth Laundry Backend — Auth & Kelola Akun API', () => {
  let adminToken;
  let staffToken;
  let mockDb;

  beforeEach(async () => {
    const hash = await bcrypt.hash('laundry123', 4);
    mockDb = createInMemoryUsersDb([
      {
        id: 1,
        username: 'admin',
        full_name: 'Admin FreshFold',
        email: 'admin@tetehlaundry.local',
        password_hash: hash,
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
        password_hash: hash,
        user_role: 'STAFF',
        account_status: 'ACTIVE',
        created_at: new Date('2026-10-12T02:00:00.000Z'),
        updated_at: new Date('2026-10-12T02:00:00.000Z'),
      },
    ]);

    db.execute = mockDb.execute;
    db.withTransaction = mockDb.withTransaction;
    db.pingDatabase = mockDb.pingDatabase;

    const adminLogin = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'admin', password: 'laundry123' },
    });
    adminToken = adminLogin.body.data.token;

    const staffLogin = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'pegawai@tetehlaundry.local', password: 'laundry123' },
    });
    staffToken = staffLogin.body.data.token;
  });

  it('GET /api/v1/health mengembalikan 200 OK', async () => {
    const res = await invokeApp(app, { method: 'GET', url: '/api/v1/health' });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.database, 'connected');
  });

  it('Login, /auth/me, dan /auth/logout bekerja dan tidak membocorkan passwordHash', async () => {
    const loginRes = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'admin', password: 'laundry123' },
    });

    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.role, 'ADMIN');
    assert.equal(loginRes.body.data.user.passwordHash, undefined);
    assert.equal(loginRes.body.data.user.password_hash, undefined);

    const meRes = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.email, 'admin@tetehlaundry.local');

    const logoutRes = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(logoutRes.status, 200);
  });

  it('Menolak akses tanpa token (401) dan menolak role STAFF di seluruh endpoint Kelola Akun (403)', async () => {
    const unauth = await invokeApp(app, { method: 'GET', url: '/api/v1/admin/accounts' });
    assert.equal(unauth.status, 401);

    const staffGet = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/admin/accounts',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(staffGet.status, 403);

    const staffCreate = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/admin/accounts',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: {
        name: 'Kasir Baru',
        email: 'kasir@tetehlaundry.local',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });
    assert.equal(staffCreate.status, 403);

    const staffPatch = await invokeApp(app, {
      method: 'PATCH',
      url: '/api/v1/admin/accounts/1/status',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { status: 'INACTIVE' },
    });
    assert.equal(staffPatch.status, 403);
  });

  it('Admin dapat melihat daftar akun beserta search, filter, sorting, pagination, dan summary', async () => {
    const res = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/admin/accounts?search=staf&role=STAFF&status=ACTIVE&sortBy=createdAt&sortOrder=asc&page=1&limit=10',
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].email, 'pegawai@tetehlaundry.local');
    assert.equal(res.body.data[0].passwordHash, undefined);
    assert.deepEqual(res.body.meta.summary, {
      totalAccounts: 2,
      activeAccounts: 2,
      inactiveAccounts: 0,
    });
  });

  it('Admin dapat membuat akun baru, memvalidasi input, menolak email duplikat & role ilegal', async () => {
    const createRes = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/admin/accounts',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Siti Kasir',
        email: 'siti.kasir@tetehlaundry.local',
        password: 'PasswordAman123',
        confirmPassword: 'PasswordAman123',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.email, 'siti.kasir@tetehlaundry.local');
    assert.equal(createRes.body.data.username, 'siti.kasir');
    assert.equal(createRes.body.data.passwordHash, undefined);

    // Email duplikat -> 409
    const dupRes = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/admin/accounts',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Siti Duplikat',
        email: 'siti.kasir@tetehlaundry.local',
        password: 'PasswordAman123',
        confirmPassword: 'PasswordAman123',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });
    assert.equal(dupRes.status, 409);

    // Role di luar whitelist -> 422
    const invalidRole = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/admin/accounts',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Hacker',
        email: 'hacker@tetehlaundry.local',
        password: 'PasswordAman123',
        confirmPassword: 'PasswordAman123',
        role: 'SUPERADMIN',
        status: 'ACTIVE',
      },
    });
    assert.equal(invalidRole.status, 422);

    // Konfirmasi password tidak cocok -> 422
    const mismatch = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/admin/accounts',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Budi',
        email: 'budi@tetehlaundry.local',
        password: 'PasswordAman123',
        confirmPassword: 'PasswordBeda123',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });
    assert.equal(mismatch.status, 422);
  });

  it('Admin dapat melihat detail akun & mengedit akun (password tidak dapat diubah lewat edit)', async () => {
    const detailRes = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/admin/accounts/2',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.name, 'Staf Operasional');
    assert.equal(detailRes.body.data.passwordHash, undefined);

    const passwordBlocked = await invokeApp(app, {
      method: 'PUT',
      url: '/api/v1/admin/accounts/2',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Staf Baru',
        email: 'pegawai@tetehlaundry.local',
        role: 'STAFF',
        status: 'ACTIVE',
        password: 'HackPassword123',
      },
    });
    assert.equal(passwordBlocked.status, 422);

    const updateRes = await invokeApp(app, {
      method: 'PUT',
      url: '/api/v1/admin/accounts/2',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Staf Operasional Shift 1',
        email: 'pegawai.shift1@tetehlaundry.local',
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.role, 'ADMIN');

    // Perubahan role langsung memengaruhi hak akses token yang sudah ada
    const promotedAccess = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/admin/accounts',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(promotedAccess.status, 200);
  });

  it('Menonaktifkan akun langsung memblokir sesi aktif dan login, lalu mengaktifkan kembali memulihkan akses', async () => {
    const disableRes = await invokeApp(app, {
      method: 'PATCH',
      url: '/api/v1/admin/accounts/2/status',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'INACTIVE' },
    });
    assert.equal(disableRes.status, 200);
    assert.equal(disableRes.body.data.status, 'INACTIVE');

    // Token lama milik akun nonaktif langsung ditolak 403
    const activeTokenCheck = await invokeApp(app, {
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(activeTokenCheck.status, 403);
    assert.equal(activeTokenCheck.body.meta.code, 'ACCOUNT_INACTIVE');

    // Login baru akun nonaktif ditolak 403
    const loginBlocked = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'pegawai', password: 'laundry123' },
    });
    assert.equal(loginBlocked.status, 403);

    // Aktifkan kembali
    const enableRes = await invokeApp(app, {
      method: 'PATCH',
      url: '/api/v1/admin/accounts/2/status',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'ACTIVE' },
    });
    assert.equal(enableRes.status, 200);
    assert.equal(enableRes.body.data.status, 'ACTIVE');

    const loginRestored = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'pegawai', password: 'laundry123' },
    });
    assert.equal(loginRestored.status, 200);
  });

  it('Admin tidak dapat menonaktifkan/menurunkan role dirinya sendiri maupun admin aktif terakhir', async () => {
    // Self-disable ditolak 409
    const selfDisable = await invokeApp(app, {
      method: 'PATCH',
      url: '/api/v1/admin/accounts/1/status',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'INACTIVE' },
    });
    assert.equal(selfDisable.status, 409);
    assert.equal(selfDisable.body.meta.code, 'SELF_DISABLE_FORBIDDEN');

    // Self-demote via PUT ditolak 409
    const selfDemote = await invokeApp(app, {
      method: 'PUT',
      url: '/api/v1/admin/accounts/1',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Admin FreshFold',
        email: 'admin@tetehlaundry.local',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });
    assert.equal(selfDemote.status, 409);
    assert.equal(selfDemote.body.meta.code, 'SELF_DEMOTE_FORBIDDEN');

    // Buat admin kedua, login sebagai admin kedua, lalu coba nonaktifkan admin 1 (boleh karena masih ada admin 2)
    const admin2Res = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/admin/accounts',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Admin Kedua',
        email: 'admin2@tetehlaundry.local',
        password: 'PasswordAman123',
        confirmPassword: 'PasswordAman123',
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });
    assert.equal(admin2Res.status, 201);

    const admin2Login = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'admin2@tetehlaundry.local', password: 'PasswordAman123' },
    });
    const admin2Token = admin2Login.body.data.token;

    // Admin 2 menonaktifkan Admin 1 -> berhasil karena Admin 2 masih aktif
    const disableAdmin1 = await invokeApp(app, {
      method: 'PATCH',
      url: '/api/v1/admin/accounts/1/status',
      headers: { Authorization: `Bearer ${admin2Token}` },
      body: { status: 'INACTIVE' },
    });
    assert.equal(disableAdmin1.status, 200);

    // Aktifkan lagi Admin 1
    await invokeApp(app, {
      method: 'PATCH',
      url: '/api/v1/admin/accounts/1/status',
      headers: { Authorization: `Bearer ${admin2Token}` },
      body: { status: 'ACTIVE' },
    });

    // Nonaktifkan Admin 2 sehingga hanya Admin 1 yang tersisa sebagai admin aktif terakhir
    await invokeApp(app, {
      method: 'PATCH',
      url: '/api/v1/admin/accounts/3/status',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'INACTIVE' },
    });

    const accountService = require('../src/services/accountService');
    await assert.rejects(
      () => accountService.updateAccountStatus(1, 'INACTIVE', { id: 99, role: 'ADMIN' }),
      (err) => err.statusCode === 409 && err.code === 'LAST_ADMIN_PROTECTED'
    );
  });
});
