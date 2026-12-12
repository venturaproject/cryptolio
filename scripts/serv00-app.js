'use strict';

const path = require('node:path');

process.chdir(__dirname);
process.env.NODE_ENV = 'production';
process.env.SERV00_STATIC_FRONTEND = 'true';
process.env.PORT ||= '3000';

require('./backend/node_modules/dotenv').config({
  path: path.join(__dirname, 'backend', '.env'),
});
delete process.env.BACKUP_ENCRYPTION_KEY;
require('./backend/dist/main.js');
