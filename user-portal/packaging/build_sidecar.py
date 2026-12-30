#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""用 PyInstaller 打包完整版后端（qiji_server），放到 Tauri externalBin 期望的位置。

在任意平台（Windows / macOS / Linux）运行：
    python packaging/build_sidecar.py
要求：先 `npm run build` 生成 user-portal/dist，且 python 已装好 requirements.txt 的依赖。
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent   # user-portal
REPO = ROOT.parent                               # 仓库根目录
BUILD = REPO / 'build' / 'sidecar'
DIST = BUILD / 'dist'


def rust_host():
    """当前主机目标三元组（rustc 默认 target），用于 sidecar 文件名。"""
    try:
        out = subprocess.check_output(['rustc', '-vV'], text=True)
    except Exception:
        return 'x86_64-pc-windows-msvc' if os.name == 'nt' else (
            'aarch64-apple-darwin' if sys.platform == 'darwin' else 'x86_64-unknown-linux-gnu')
    for line in out.splitlines():
        if line.startswith('host: '):
            return line.split(':', 1)[1].strip()
    raise RuntimeError('rustc -vV 里没找到 host')


def main():
    exe = '.exe' if os.name == 'nt' else ''
    data_sep = ';' if os.name == 'nt' else ':'
    dist_dir = ROOT / 'dist'
    if not dist_dir.is_dir():
        raise SystemExit('先运行 `npm run build` 生成 user-portal/dist')

    args = [
        sys.executable, '-m', 'PyInstaller',
        '--noconfirm', '--clean', '--onefile',
        '--name', 'qiji_server',
        '--distpath', str(DIST),
        '--workpath', str(BUILD / 'work'),
        '--specpath', str(BUILD),
        '--add-data', '%s%sdist' % (dist_dir, data_sep),
    ]
    for name in ('_first_field_route.json', '_second_field_route.json', '_third_field_route.json'):
        args += ['--add-data', '%s%s.' % (REPO / name, data_sep)]
    for pkg in ('ddddocr', 'onnxruntime', 'curl_cffi'):
        args += ['--collect-all', pkg]
    args += ['--hidden-import', 'websocket']
    if os.name == 'nt':
        args += ['--hidden-import', 'win32crypt']
    args.append(str(REPO / 'app.py'))

    subprocess.check_call(args, cwd=str(REPO))

    src = DIST / ('qiji_server' + exe)
    dst_dir = ROOT / 'src-tauri' / 'binaries'
    dst_dir.mkdir(parents=True, exist_ok=True)
    dst = dst_dir / ('qiji_server-%s%s' % (rust_host(), exe))
    shutil.copy2(src, dst)
    print('sidecar ->', dst)


if __name__ == '__main__':
    main()
