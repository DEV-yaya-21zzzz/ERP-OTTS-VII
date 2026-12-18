'use strict';

const { execSync } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const electronPkg = require(path.join(rootDir, 'node_modules', 'electron', 'package.json'));
const sqliteDir = path.join(rootDir, 'server', 'node_modules', 'better-sqlite3');
const version = electronPkg.version;

try {
  console.log(`[electron:rebuild] Trying official prebuild for electron v${version}...`);
  execSync(`npx --no-install prebuild-install -r electron -t ${version}`, {
    cwd: sqliteDir,
    stdio: 'inherit',
  });
  console.log(`[electron:rebuild] Prebuilt better-sqlite3 ready for Electron v${version}.`);
} catch {
  console.log('[electron:rebuild] Prebuild unavailable, falling back to @electron/rebuild...');
  execSync('npx --no-install electron-rebuild -m server -o better-sqlite3', {
    cwd: rootDir,
    stdio: 'inherit',
  });
}
