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

const userscript = fs.readFileSync(srcUserscript, 'utf8');
const verMatch = userscript.match(/^\/\/\s*@version\s+([0-9.]+)/m);
if (!verMatch) {
  throw new Error('Cannot find @version in threads-report-block-pro.user.js');
}
const version = verMatch[1];

// 1. Sync userscript to extension/content.js (shared single source of truth)
fs.writeFileSync(extContent, userscript, 'utf8');

// 2. Sync version to extension/manifest.json and package.json
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.version = version;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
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
