// Builds the Android APK on this computer (no EAS, no cloud, no login).
//   npm run build:android:local            release APK  -> android/app/build/outputs/apk/release/app-release.apk
//   npm run build:android:local -- --debug debug APK
// Needs the JDK (JAVA_HOME) and the Android SDK (ANDROID_HOME, default %LOCALAPPDATA%\Android\Sdk). The release APK is
// signed with the debug key: fine for installing on your own phone, NOT for the Play Store (use build:android:release).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const debug = process.argv.includes('--debug');
const win = process.platform === 'win32';

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (win ? join(process.env.LOCALAPPDATA ?? homedir(), 'Android', 'Sdk') : join(homedir(), 'Android', 'Sdk'));
if (!existsSync(sdk)) {
  console.error(`Android SDK not found at ${sdk}. Install Android Studio or set ANDROID_HOME.`);
  process.exit(1);
}
const env = { ...process.env, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, NODE_ENV: 'production' };
const run = (cmd, args, cwd) => {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: win });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

// the native android/ folder is generated: make it when it is missing
if (!existsSync(join(root, 'android', 'gradlew' + (win ? '.bat' : '')))) run('npx', ['expo', 'prebuild', '-p', 'android'], root);

run(win ? '.\\gradlew.bat' : './gradlew', [debug ? 'assembleDebug' : 'assembleRelease'], join(root, 'android'));

const apk = join(root, 'android', 'app', 'build', 'outputs', 'apk', debug ? 'debug' : 'release', debug ? 'app-debug.apk' : 'app-release.apk');
console.log(existsSync(apk) ? `\nDone: ${apk}` : '\nBuild finished but the APK was not found where expected.');
