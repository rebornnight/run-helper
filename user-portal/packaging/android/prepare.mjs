import { cpSync, readFileSync, writeFileSync } from 'node:fs';

const tauri = new URL('../../src-tauri/', import.meta.url);
const app = new URL('gen/android/app/', tauri);
const gradle = new URL('build.gradle.kts', app);
const manifest = new URL('src/main/AndroidManifest.xml', app);

// Tauri 会重新生成 Android 工程，保持本机构建和 CI 使用相同的 SDK。
const source = readFileSync(gradle, 'utf8').replace(/(compileSdk|targetSdk) = \d+/g, '$1 = 36');
if (!source.includes('compileSdk = 36') || !source.includes('targetSdk = 36')) {
  throw new Error('请核对生成工程的 Android SDK 配置');
}
writeFileSync(gradle, source);

// 未指定 tauri.conf.json 的 version 时，Android 模板会回退到 1.0。
const cargo = readFileSync(new URL('Cargo.toml', tauri), 'utf8');
const version = cargo.match(/^version = "(\d+\.\d+\.\d+)"$/m)[1];
const [major, minor, patch] = version.split('.').map(Number);
const versionCode = major * 1_000_000 + minor * 1_000 + patch;
writeFileSync(new URL('tauri.properties', app),
  `tauri.android.versionName=${version}\ntauri.android.versionCode=${versionCode}\n`);
cpSync(new URL('icons/android/', tauri), new URL('src/main/res/', app), { recursive: true });
cpSync(new URL('MainActivity.kt', import.meta.url),
  new URL('src/main/java/com/rebornnight/qiji/MainActivity.kt', app));

const xml = readFileSync(manifest, 'utf8');
if (!xml.includes('android:allowBackup=')) {
  writeFileSync(manifest, xml.replace('<application', '<application\n        android:allowBackup="false"'));
}
