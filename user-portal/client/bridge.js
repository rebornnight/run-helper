import { invoke, isTauri } from '@tauri-apps/api/core';
import { showMsg } from '../src/utils/api';

export const SCHOOL = 'https://ehallxgdt.swu.edu.cn/xsfwdt/sys/xggzptapp/index.do';
const releases = 'https://github.com/rebornnight/run-helper/releases/';
export const platform = /Android/i.test(navigator.userAgent) ? 'Android'
  : /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iOS'
    : /Macintosh|Mac OS X/i.test(navigator.userAgent) ? 'macOS'
      : /Windows/i.test(navigator.userAgent) ? 'Windows' : 'Linux';

export function matchAppearance(mode, dark) {
  if (isTauri()) invoke('appearance', { mode, dark }).catch(() => {});
}

export function openLink(url) {
  if (url !== SCHOOL && !url.startsWith(releases)) return;
  if (isTauri()) {
    invoke('open_link', { url }).catch(() => showMsg('无法打开系统浏览器', 'error'));
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.rel = 'noreferrer noopener';
    link.click();
  }
}

export function notify() {
  if (isTauri()) invoke('remind').catch(() => {});
}

export async function latest() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch('https://api.github.com/repos/rebornnight/run-helper/releases/latest', {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    });
    if (!response.ok) throw new Error('检查失败');
    const data = await response.json();
    const version = String(data.tag_name).replace(/^v/, '');
    if (!/^\d+\.\d+\.\d+$/.test(version) || data.prerelease || data.draft) return null;
    const local = __CLIENT_VERSION__.split('.').map(Number);
    const index = version.split('.').map(Number).findIndex((v, i) => v !== local[i]);
    if (index < 0 || Number(version.split('.')[index]) < local[index]) return null;
    const ext = { Windows: /\.(exe|msi)$/i, macOS: /\.dmg$/i, Linux: /\.(appimage|deb)$/i, Android: /\.apk$/i, iOS: /\.ipa$/i };
    const assets = (data.assets || []).filter(a => /^qiji|^栖迹/i.test(a.name) && ext[platform].test(a.name)
      && a.browser_download_url?.startsWith(releases + 'download/' + data.tag_name + '/'));
    return { version, body: String(data.body || '').slice(0, 1200), assets, page: releases + 'tag/' + data.tag_name };
  } finally {
    clearTimeout(timeout);
  }
}
