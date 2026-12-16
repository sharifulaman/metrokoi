import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';

/** The public GitHub repo whose Releases carry the installable APK (published by .github/workflows/android-apk.yml). */
const REPO = 'sharifulaman/metrokoi';
const LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
/** Release tags look like `build-123`: the number is the app's Android versionCode. */
const TAG_PREFIX = 'build-';
const FLAG_GRANT_READ_URI_PERMISSION = 1;

export interface AppUpdate {
  /** versionCode of the new build */
  build: number;
  /** human readable name, e.g. "Metro Koi 1.0.0 (build 12)" */
  name: string;
  notes: string;
  apkUrl: string;
  sizeBytes: number;
}

/** Self-updating only exists for the sideloaded Android build (the web app updates itself, there is no iOS APK). */
export const canSelfUpdate = Platform.OS === 'android' && !__DEV__;

/** The build number of the APK that is running (its Android versionCode). */
export function installedBuild(): number {
  const n = Number(Application.nativeBuildVersion);
  return Number.isFinite(n) ? n : 0;
}

export function installedVersionLabel(): string {
  return `${Application.nativeApplicationVersion ?? '?'} (${installedBuild()})`;
}

/** Asks GitHub for the newest release; returns it only when it is newer than the installed build. Null = up to date. Throws when offline. */
export async function checkForUpdate(): Promise<AppUpdate | null> {
  const res = await fetch(LATEST_URL, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`update check failed: ${res.status}`);
  const rel = (await res.json()) as {
    tag_name?: string;
    name?: string;
    body?: string;
    assets?: { name: string; size: number; browser_download_url: string }[];
  };
  const tag = rel.tag_name ?? '';
  if (!tag.startsWith(TAG_PREFIX)) return null;
  const build = Number(tag.slice(TAG_PREFIX.length));
  const apk = rel.assets?.find((a) => a.name.endsWith('.apk'));
  if (!Number.isFinite(build) || !apk || build <= installedBuild()) return null;
  return { build, name: rel.name ?? tag, notes: (rel.body ?? '').trim(), apkUrl: apk.browser_download_url, sizeBytes: apk.size };
}

/** Downloads the APK into the cache and opens Android's installer on it (the person taps Install; Android never allows a silent install). */
export async function downloadAndInstall(update: AppUpdate, onProgress: (fraction: number) => void): Promise<void> {
  const dest = new File(Paths.cache, 'metro-koi-update.apk');
  if (dest.exists) dest.delete();
  const file = await File.downloadFileAsync(update.apkUrl, dest, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      const total = totalBytes > 0 ? totalBytes : update.sizeBytes;
      if (total > 0) onProgress(Math.min(1, bytesWritten / total));
    },
  });
  onProgress(1);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    // shareable content:// address of the file (the installer cannot read file:// paths)
    data: (file as unknown as { contentUri: string }).contentUri,
    flags: FLAG_GRANT_READ_URI_PERMISSION,
    type: 'application/vnd.android.package-archive',
  });
}
