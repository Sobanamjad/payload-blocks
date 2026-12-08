#!/usr/bin/env node

/**
 * Load environment variables based on NODE_ENV
 * Usage: node scripts/load-env.js <environment>
 * Example: node scripts/load-env.js staging
 */

const fs = require('fs');
const path = require('path');

const env = process.argv[2] || 'development';
const envFile = `.env${env === 'development' ? '' : `.${env}`}`;

const envPath = path.resolve(process.cwd(), envFile);

if (!fs.existsSync(envPath)) {
  console.error(`❌ Environment file not found: ${envFile}`);
  console.log(`\nPlease create ${envFile} based on .env.example`);
  process.exit(1);
}

console.log(`✅ Loading environment: ${env}`);
console.log(`📄 Using file: ${envFile}`);
console.log(`\nTo apply these variables, run:\n`);
console.log(`  export $(cat ${envFile} | xargs)`);
console.log(`\nOr use dotenv in your application.`);
