/**
 * Builds release/ClaudeOfDuty-Windows: the game plus a small .exe that opens it.
 * Uses the C# compiler that is part of Windows; nothing is downloaded.
 *   node tools/package/windows.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'vite';
import { icons, ico } from './icon.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const out = path.join(root, 'release', 'ClaudeOfDuty-Windows');
await build({ root, logLevel: 'warn', build: { outDir: path.join(out, 'game'), emptyOutDir: true, sourcemap: false } });
mkdirSync(out, { recursive: true });
const sizes = [16, 32, 48, 256];
const icon = path.join(out, 'app.ico');
writeFileSync(icon, ico(await icons(sizes), sizes));
execFileSync(path.join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'), ['/nologo', '/target:winexe', '/optimize+', '/r:System.Windows.Forms.dll', `/win32icon:${icon}`, `/out:${path.join(out, 'ClaudeOfDuty.exe')}`, path.join(here, 'Launcher.cs')], { stdio: 'inherit' });
rmSync(icon);
console.log('built', out);
