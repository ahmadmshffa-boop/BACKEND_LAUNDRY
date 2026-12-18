const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { PassThrough } = require('node:stream');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_teteh_laundry_32chars';
process.env.JWT_EXPIRES_IN = '8h';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.FONNTE_ENABLED = 'true';
process.env.FONNTE_API_URL = 'https://api.fonnte.com/send';
process.env.FONNTE_TOKEN = 'test_fonnte_token_dummy';

const db = require('../src/config/db');
const app = require('../src/app');
const whatsappService = require('../src/services/whatsappService');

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

describe('Teteth Laundry Backend — WhatsApp Gateway Fonnte', () => {
  const originalFetch = globalThis.fetch;
  let staffToken;

  beforeEach(async () => {
    process.env.ENABLE_FONNTE_TEST = 'true';
    const hash = await bcrypt.hash('laundry123', 4);
    db.execute = async (sql, params = []) => {
      const q = sql.replace(/\s+/g, ' ').trim();
      if (q.includes('FROM users')) {
        const user = {
          id: 2,
          username: 'pegawai',
          full_name: 'Staf Operasional',
          email: 'pegawai@tetehlaundry.local',
          password_hash: hash,
          user_role: 'STAFF',
          account_status: 'ACTIVE',
          created_at: new Date(),
          updated_at: new Date(),
        };
        if (q.includes('LOWER(username) = LOWER(?)') && String(params[0]).toLowerCase() === 'pegawai') {
          return [[user], []];
        }
        if (q.includes('WHERE id = ?') && Number(params[0]) === 2) {
          return [[user], []];
        }
      }
      return [[], []];
    };

    const loginRes = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: 'pegawai', password: 'laundry123' },
    });
    staffToken = loginRes.body.data.token;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    delete process.env.ENABLE_FONNTE_TEST;
  });

  it('Normalisasi nomor telepon Indonesia berjalan benar', () => {
    assert.equal(whatsappService.normalizePhoneNumber('0857-7265-4880'), '6285772654880');
    assert.equal(whatsappService.normalizePhoneNumber('+62 812 9876 1234'), '6281298761234');
  });

  it('POST /api/v1/notifications/whatsapp mengirim request ke Fonnte dengan header Authorization token', async () => {
    let capturedRequest = null;
    globalThis.fetch = async (url, options) => {
      capturedRequest = { url, options, body: JSON.parse(options.body) };
      return {
        ok: true,
        status: 200,
        async json() {
          return { status: true, id: ['12345'], detail: 'success! message in queue' };
        },
      };
    };

    const res = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/notifications/whatsapp',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: {
        target: '085772654880',
        message: 'Tes koneksi WhatsApp Fonnte Teteth Laundry',
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.sent, true);
    assert.equal(capturedRequest.url, 'https://api.fonnte.com/send');
    assert.equal(capturedRequest.options.headers.Authorization, 'test_fonnte_token_dummy');
    assert.equal(capturedRequest.body.target, '6285772654880');
    assert.equal(capturedRequest.body.countryCode, '62');
  });

  it('Menolak request tanpa token JWT (401) dan mengembalikan 502 bila Fonnte gagal', async () => {
    const unauth = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/notifications/whatsapp',
      body: { target: '085772654880', message: 'Halo' },
    });
    assert.equal(unauth.status, 401);

    globalThis.fetch = async () => ({
      ok: false,
      status: 401,
      async json() {
        return { status: false, reason: 'invalid token' };
      },
    });

    const failedRes = await invokeApp(app, {
      method: 'POST',
      url: '/api/v1/notifications/whatsapp',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { target: '085772654880', message: 'Halo' },
    });
    assert.equal(failedRes.status, 502);
    assert.equal(failedRes.body.meta.code, 'WHATSAPP_SEND_FAILED');
  });
});
