#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const srcUserscript = path.join(root, 'threads-report-block-pro.user.js');
const extDir = path.join(root, 'extension');
const extContent = path.join(extDir, 'content.js');
const manifestPath = path.join(extDir, 'manifest.json');
const pkgPath = path.join(root, 'package.json');
const distDir = path.join(root, 'dist');

const checkOnly = process.argv.includes('--check');

const userscript = fs.readFileSync(srcUserscript, 'utf8');
const verMatch = userscript.match(/^\/\/\s*@version\s+([0-9.]+)/m);
if (!verMatch) {
  throw new Error('Cannot find @version in threads-report-block-pro.user.js');
}
const version = verMatch[1];

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

if (checkOnly) {
  const mismatches = [];
  const currentContent = fs.existsSync(extContent) ? fs.readFileSync(extContent, 'utf8') : '';
  if (currentContent !== userscript) {
    mismatches.push('extension/content.js 與 threads-report-block-pro.user.js 不同步');
  }
  if (manifest.version !== version) {
    mismatches.push(`extension/manifest.json 版本 (${manifest.version}) 與 @version (${version}) 不同步`);
  }
  if (pkg.version !== version) {
    mismatches.push(`package.json 版本 (${pkg.version}) 與 @version (${version}) 不同步`);
  }
  if (mismatches.length > 0) {
    console.error('產物不同步，請先執行 npm run build:ext 並提交更新：\n- ' + mismatches.join('\n- '));
    process.exit(1);
  }
  console.log(`Sync check passed for v${version}.`);
  process.exit(0);
}

// 1. Sync userscript to extension/content.js (shared single source of truth)
fs.writeFileSync(extContent, userscript, 'utf8');

// 2. Sync version to extension/manifest.json and package.json
manifest.version = version;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

if (pkg.version !== version) {
  pkg.version = version;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
}

// 3. Validate syntax of generated content.js, popup.js & background.js
execFileSync(process.execPath, ['--check', extContent], { stdio: 'inherit' });
execFileSync(process.execPath, ['--check', path.join(extDir, 'popup.js')], { stdio: 'inherit' });
execFileSync(process.execPath, ['--check', path.join(extDir, 'background.js')], { stdio: 'inherit' });

// 4. Cross-platform ZIP packaging (Linux/macOS zip, Windows PowerShell Compress-Archive)
function buildZip(sourceDir, outZip) {
  if (fs.existsSync(outZip)) fs.unlinkSync(outZip);
  if (process.platform === 'win32') {
    const psCmd = `Compress-Archive -Path '${sourceDir}\\*' -DestinationPath '${outZip}' -Force`;
    execFileSync('powershell.exe', ['-NoProfile', '-Command', psCmd], { stdio: 'inherit' });
  } else {
    execFileSync('zip', ['-r', '-q', outZip, '.'], { cwd: sourceDir, stdio: 'inherit' });
  }
}

fs.mkdirSync(distDir, { recursive: true });
const versionedName = `threads-report-block-pro-v${version}.zip`;
const stableName = 'threads-report-block-pro-extension.zip';
const versionedPath = path.join(distDir, versionedName);
const stablePath = path.join(distDir, stableName);

buildZip(extDir, versionedPath);
fs.copyFileSync(versionedPath, stablePath);

const sizeKb = (fs.statSync(versionedPath).size / 1024).toFixed(1);
console.log(`Built extension v${version}: dist/${versionedName} & dist/${stableName} (${sizeKb} KB)`);
