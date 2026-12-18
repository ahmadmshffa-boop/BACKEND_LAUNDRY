const app = require('../src/app');
const { validateEnv } = require('../src/config/env');

validateEnv();

module.exports = app;
