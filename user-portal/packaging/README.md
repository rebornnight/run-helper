# 栖迹安装包

这是独立的本地记录客户端。安装后无需启动 Python、Node.js 或本机 HTTP 服务。网页版本仍按仓库根目录的说明运行，两者的数据相互独立。

## 开始使用

- 在「跑步记录」中选择自己的 SQLite 文件或 JSON 文件，只读导入本地记录。若原数据库正在使用，请先通过原应用导出一致的副本。客户端不读取配置表，不改写源文件。相同时间和里程的记录会合并。清空记录只影响当前设备中的副本。
- SQLite 文件需包含 `run_logs` 表的 `created_at`、`distance`、`status`、`reason` 列。JSON 可用记录数组或包含 `runs` 数组的对象。时间使用 Unix 秒数。每次最多读取 32 MiB 和 5,000 条记录。
- 「查寝提醒」只在应用运行时有效。到点后进入学校官方页面，由本人确认和操作。系统休眠、限制后台活动或退出应用可能导致错过提醒。移动端建议另设系统闹钟。客户端不保存学校密码，不代签，不向学校提交跑步数据。
- 说明页里的「网页版图解」供对照原网页。本地导入和提醒不需要配置网络代理或安装证书。
- 版本号和「检查更新」位于页面底部。启动检查可以关闭。检查时只请求 [GitHub 正式版本信息](https://api.github.com/repos/rebornnight/run-helper/releases/latest)，不会附带本地记录或登录信息。收到更新提示后可打开对应平台的下载链接、忽略该版本或稍后处理。应用不会自动下载安装。

## 安装

先核对来源与随包的 `SHA256SUMS.txt`。确认发行者可信后再运行。没有可信发布者签名时，系统可能提示无法识别发布者。请保留系统安全防护。

| 平台 | 安装方式 | 运行限制 |
| --- | --- | --- |
| Windows 10 / 11 x64 | 推荐双击 `setup.exe` 按当前用户安装。需要 MSI 的环境选 `.msi`，同一设备只选一种。 | 依赖 [Microsoft Edge WebView2](https://developer.microsoft.com/microsoft-edge/webview2/)，缺少运行时时安装程序可能联网。测试包无 Authenticode 发布者签名。 |
| macOS Apple Silicon | 打开 DMG，拖动「栖迹」到「应用程序」。本地包面向 macOS 12 及以上。 | 本地测试包只有 ad hoc 签名，没有 Developer ID 和 Apple 公证。遇到拦截请先核实来源，参阅 [Apple 关于未知开发者应用的说明](https://support.apple.com/zh-cn/guide/mac-help/mh40616/mac)。 |
| Linux x86_64 | Debian 12 或兼容系统优先使用 DEB。AppImage 需先赋予执行权限。 | 本地两个包使用系统 WebKitGTK 4.1、GTK 3 和桌面组件。AppImage 仍需相关系统库。 |
| Android ARM64 | 在 64 位 ARM 设备上打开签名的 APK，按系统提示安装。 | 最低 API 24，建议使用近期版本的 Android System WebView。覆盖升级需要相同的应用签名。 |
| iOS / iPadOS ARM64 | 未签名的 IPA 供开发测试。需要匹配的 App ID、签名和设备授权，或在 Mac 上用 Xcode 以自己的开发团队重新构建签名。 | 最低系统版本 16。不能直接点开未签名 IPA 安装。参阅 [Apple 开发设备分发说明](https://developer.apple.com/documentation/xcode/distributing-apps-to-your-development-devices)。 |

Windows 与 macOS 在托盘或菜单栏创建成功时，关闭窗口会保留进程。点击图标或重新启动程序可以恢复窗口，菜单中可设置登录时启动或完全退出。Linux 的关闭按钮会退出程序，需驻留时可最小化窗口。

在下载目录执行对应的 Linux 安装命令，按实际文件名调整。缺少 [FUSE](https://docs.appimage.org/user-guide/troubleshooting/fuse.html) 时可使用最后一条命令启动 AppImage。

```sh
sudo apt install ./Qiji-*-linux-x86_64.deb
# 或者
chmod +x ./Qiji-*-linux-x86_64.AppImage
./Qiji-*-linux-x86_64.AppImage
# 无 FUSE 时
APPIMAGE_EXTRACT_AND_RUN=1 ./Qiji-*-linux-x86_64.AppImage
```

## 从源码构建

桌面端与 Android 用 Rust 和 Tauri 2，iOS 使用精简的 WKWebView 宿主。所有平台共用 `client/` 和 `src-tauri/Cargo.toml` 的版本号。图形界面复用现有组件，未单独调整帧率、像素比和动效参数。WebGL 支持取决于设备、驱动和系统 WebView。

从 `user-portal` 目录开始，安装 Node.js 24、稳定版 Rust 及 [Tauri 平台依赖](https://v2.tauri.app/start/prerequisites/)。运行 `npm ci`。Windows PowerShell 中可用 `npm.cmd`。网页用 `npm run build`，独立客户端页面用 `npm run build:app`，产物分别进入 `dist` 与 `dist-app`。

| 在目标系统构建 | 命令 |
| --- | --- |
| Windows x64 | `npm run tauri -- build --ci --bundles nsis,msi` |
| Apple Silicon Mac | `npm run tauri -- build --ci --bundles dmg` |
| Linux x86_64 | `npm run tauri -- build --ci --bundles deb,appimage` |

桌面安装包默认位于 `src-tauri/target/release/bundle/`。构建环境的工具链、系统库和签名会影响最终二进制文件，跨机器构建的校验值可能不同。

### Android

准备 JDK 21、Android SDK 36、Build Tools 36.0.0 和 NDK 28.2.13676358，设置 `ANDROID_HOME` 和 `NDK_HOME`。首次生成工程时执行 `android init`。生成目录和密钥不提交到 Git。

```sh
rustup target add aarch64-linux-android
npm run tauri -- android init --ci --skip-targets-install
node packaging/android/prepare.mjs
npm run tauri -- android build --ci --target aarch64 --apk
```

生成的 APK 位于 `src-tauri/gen/android/app/build/outputs/apk/`。本地发布前使用同一把密钥，按 [Android 签名文档](https://developer.android.com/tools/apksigner) 先对齐、再签名、最后验签。密钥应独立备份，不能放进安装包或仓库。

### iOS

在已安装 Xcode 和 Python 3.11 以上版本的 Mac 上执行以下步骤，生成未签名的真机包。它不适用于 iOS 模拟器或直接上架。

```sh
npm run build:app
xcrun --sdk iphoneos clang -arch arm64 -miphoneos-version-min=16.0 -fobjc-arc -fblocks -Os \
  -framework UIKit -framework Foundation -framework WebKit -Wl,-no_adhoc_codesign \
  packaging/ios/main.m -o "$TMPDIR/Qiji"
python3 packaging/ios/pack.py "$TMPDIR/Qiji" ../_release/iOS
```

## 构建流程

[GitHub Actions](../../.github/workflows/packages.yml) 分别在 Windows、Ubuntu 和 [Apple Silicon macOS 运行器](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) 构建。PR 和手动运行只有读取仓库的权限，Android 测试产物未签名。只有推送与项目版本相符的 `v*` 标签才会创建发布草稿，公开前需人工验收。

标签构建需要在仓库 Secrets 中提供 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEY_ALIAS`、`ANDROID_STORE_PASSWORD` 和 `ANDROID_KEY_PASSWORD`。不要把开发者签名文件或设备授权信息随代码提交。
