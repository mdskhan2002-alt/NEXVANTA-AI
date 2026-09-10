const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('=== VERIFYING VERCEL HOSTING CONFIGURATION ===\n');

// 1. Check vercel.json
const vercelJsonPath = path.join(__dirname, '../vercel.json');
assert(fs.existsSync(vercelJsonPath), 'vercel.json must exist');
const vercelConfig = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf8'));
assert(Array.isArray(vercelConfig.rewrites), 'vercel.json must contain rewrites array');
const hasWebhookRewrite = vercelConfig.rewrites.some(r => r.source.includes('/webhook') && r.destination === '/api/index.js');
const hasApiRewrite = vercelConfig.rewrites.some(r => r.source.includes('/api') && r.destination === '/api/index.js');
const hasHealthRewrite = vercelConfig.rewrites.some(r => r.source.includes('/health') && r.destination === '/api/index.js');
assert(hasWebhookRewrite, 'vercel.json must route /webhook to /api/index.js');
assert(hasApiRewrite, 'vercel.json must route /api to /api/index.js');
assert(hasHealthRewrite, 'vercel.json must route /health to /api/index.js');
console.log('[✓] vercel.json configuration and routing rules: PASS');

// 2. Check .vercelignore
const vercelIgnorePath = path.join(__dirname, '../.vercelignore');
assert(fs.existsSync(vercelIgnorePath), '.vercelignore must exist');
const vercelIgnore = fs.readFileSync(vercelIgnorePath, 'utf8');
assert(vercelIgnore.includes('tests/'), '.vercelignore must exclude tests/');
console.log('[✓] .vercelignore bundle exclusion rules: PASS');

// 3. Check api/index.js (Vercel Serverless Function entry point)
const apiIndex = require('../api/index');
assert(typeof apiIndex === 'function', 'api/index.js must export an Express application function');
assert(typeof apiIndex.handle === 'function', 'api/index.js must be a valid Express instance with .handle');
console.log('[✓] api/index.js serverless function export: PASS');

// 4. Check root index.js export
const rootIndex = require('../index');
assert(typeof rootIndex === 'function', 'Root index.js must export an Express application function');
assert(typeof rootIndex.handle === 'function', 'Root index.js must be a valid Express instance with .handle');
console.log('[✓] Root index.js zero-config export: PASS');

// 5. Check src/app.js export
const app = require('../src/app');
assert(typeof app === 'function', 'src/app.js must export an Express application');
console.log('[✓] src/app.js modular architecture: PASS');

// 6. Check src/server.js export
const serverModule = require('../src/server');
assert(serverModule.app, 'src/server.js must export app');
assert(serverModule.server, 'src/server.js must export HTTP server');
console.log('[✓] src/server.js backwards compatibility & exports: PASS');

// 7. Check Static public files for CDN delivery
const publicIndex = path.join(__dirname, '../public/index.html');
const publicAdmin = path.join(__dirname, '../public/admin.html');
const publicCss = path.join(__dirname, '../public/css/styles.css');
assert(fs.existsSync(publicIndex), 'public/index.html must exist');
assert(fs.existsSync(publicAdmin), 'public/admin.html must exist');
assert(fs.existsSync(publicCss), 'public/css/styles.css must exist');
console.log('[✓] Public static assets prepared for Vercel CDN: PASS');

console.log('\n🌟 ALL VERCEL DEPLOYMENT CONFIGURATIONS VERIFIED SUCCESSFULLY!\n');
