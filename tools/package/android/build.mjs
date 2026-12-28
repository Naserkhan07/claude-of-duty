/**
 * Builds release/ClaudeOfDuty.apk without Gradle or Android Studio. Needs a JDK
 * and two folders from Google's Android SDK:
 *   node tools/package/android/build.mjs <build-tools folder> <platform folder>
 * The signing key is made on the first run in release/android-signing. Keep it:
 * phones only accept an update signed with the same key.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'vite';
import { icons } from '../icon.mjs';

const [tools, platform] = process.argv.slice(2).map((p) => path.resolve(p));
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const rel = path.join(root, 'release');
const work = path.join(rel, 'android-build');
const jar = path.join(platform, 'android.jar');
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
const java = (lib, args) => run('java', ['-cp', path.join(tools, 'lib', lib), ...args]);

rmSync(work, { recursive: true, force: true });
await build({ root, logLevel: 'warn', build: { outDir: path.join(work, 'assets/game'), emptyOutDir: true, sourcemap: false } });
const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const pngs = await icons(Object.values(dens));
Object.keys(dens).forEach((d, i) => {
  mkdirSync(path.join(work, `res/mipmap-${d}`), { recursive: true });
  writeFileSync(path.join(work, `res/mipmap-${d}/icon.png`), pngs[i]);
});
const aapt = path.join(tools, 'aapt2.exe');
run(aapt, ['compile', '--dir', path.join(work, 'res'), '-o', path.join(work, 'res.zip')]);
run(aapt, ['link', '-I', jar, '--manifest', path.join(here, 'AndroidManifest.xml'), '-A', path.join(work, 'assets'), '-o', path.join(work, 'raw.apk'), path.join(work, 'res.zip')]);
mkdirSync(path.join(work, 'classes'));
run('javac', ['-source', '8', '-target', '8', '-Xlint:-options', '-nowarn', '-classpath', jar, '-d', path.join(work, 'classes'), path.join(here, 'MainActivity.java')]);
const cls = path.join(work, 'classes/game/claudeofduty');
java('d8.jar', ['com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', jar, '--output', work, ...readdirSync(cls).map((f) => path.join(cls, f))]);
run('jar', ['uf', path.join(work, 'raw.apk'), '-C', work, 'classes.dex']);
run(path.join(tools, 'zipalign.exe'), ['-f', '4', path.join(work, 'raw.apk'), path.join(work, 'aligned.apk')]);

const sign = path.join(rel, 'android-signing');
const key = path.join(sign, 'key.jks');
const pass = path.join(sign, 'password.txt');
if (!existsSync(key)) {
  mkdirSync(sign, { recursive: true });
  writeFileSync(pass, randomBytes(18).toString('hex'));
  run('keytool', ['-genkeypair', '-keystore', key, '-storepass:file', pass, '-alias', 'game', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000', '-dname', 'CN=Claude of Duty']);
}
const apk = path.join(rel, 'ClaudeOfDuty.apk');
java('apksigner.jar', ['com.android.apksigner.ApkSignerTool', 'sign', '--ks', key, '--ks-pass', `file:${pass}`, '--out', apk, path.join(work, 'aligned.apk')]);
java('apksigner.jar', ['com.android.apksigner.ApkSignerTool', 'verify', '--min-sdk-version', '26', apk]);
rmSync(work, { recursive: true, force: true });
console.log('built', apk, (readFileSync(apk).length / 1e6).toFixed(1), 'MB');
