const app = require('./src/app');
const { validateEnv } = require('./src/config/env');
const { closePool } = require('./src/config/db');

const env = validateEnv();

const server = app.listen(env.port, () => {
  console.log(`Teteth Laundry API berjalan di http://localhost:${env.port}/api/v1 (${env.nodeEnv})`);
});

async function shutdown(signal) {
  console.log(`Menerima sinyal ${signal}, menutup server...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
