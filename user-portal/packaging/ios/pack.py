"""Package the arm64 WKWebView build for signing with an iOS developer profile."""
import json
import plistlib
import struct
import sys
import tomllib
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[2]
app = json.loads((root / "src-tauri/tauri.conf.json").read_text("utf-8"))
version = tomllib.loads((root / "src-tauri/Cargo.toml").read_text("utf-8"))["package"]["version"]
binary, output = map(Path, sys.argv[1:3])
icons = root / "src-tauri/icons/ios"
web = root / "dist-app"
assert (web / "index.html").is_file()
assert struct.unpack_from("<II", binary.read_bytes()) == (0xFEEDFACF, 0x0100000C)

info = {
    "CFBundleIdentifier": app["identifier"],
    "CFBundleDisplayName": app["productName"],
    "CFBundleName": app["productName"],
    "CFBundleExecutable": "Qiji",
    "CFBundleShortVersionString": version,
    "CFBundleVersion": version,
    "CFBundleInfoDictionaryVersion": "6.0",
    "CFBundlePackageType": "APPL",
    "CFBundleDevelopmentRegion": "zh_CN",
    "CFBundleSupportedPlatforms": ["iPhoneOS"],
    "CFBundleIcons": {"CFBundlePrimaryIcon": {"CFBundleIconFiles": ["AppIcon60x60"]}},
    "CFBundleIcons~ipad": {"CFBundlePrimaryIcon": {"CFBundleIconFiles": ["AppIcon76x76", "AppIcon83.5x83.5"]}},
    "UIDeviceFamily": [1, 2],
    "UIRequiredDeviceCapabilities": ["arm64"],
    "MinimumOSVersion": "16.0",
    "LSRequiresIPhoneOS": True,
    "UILaunchScreen": {},
    "UIApplicationSceneManifest": {
        "UIApplicationSupportsMultipleScenes": False,
        "UISceneConfigurations": {
            "UIWindowSceneSessionRoleApplication": [
                {"UISceneConfigurationName": "Qiji", "UISceneDelegateClassName": "QijiScene"}
            ],
        },
    },
    "UISupportedInterfaceOrientations": [
        "UIInterfaceOrientationPortrait",
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
        "UIInterfaceOrientationPortraitUpsideDown",
    ],
}

output.mkdir(parents=True, exist_ok=True)
dest = output / f"Qiji-{version}-iOS-arm64-unsigned.ipa"
prefix = "Payload/Qiji.app/"
with zipfile.ZipFile(dest, "w") as archive:
    def add(name, data, mode=0o644):
        entry = zipfile.ZipInfo(prefix + name)
        entry.create_system = 3
        entry.external_attr = (0o100000 | mode) << 16
        archive.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)

    add("Qiji", binary.read_bytes(), 0o755)
    add("Info.plist", plistlib.dumps(info))
    for size in ["60x60@2x", "60x60@3x", "76x76@1x", "76x76@2x", "83.5x83.5@2x"]:
        add("AppIcon" + size.replace("@1x", "") + ".png", (icons / f"AppIcon-{size}.png").read_bytes())
    for file in sorted(web.rglob("*")):
        if file.is_file():
            add("web/" + file.relative_to(web).as_posix(), file.read_bytes())

with zipfile.ZipFile(dest) as archive:
    assert archive.testzip() is None
    assert archive.read(prefix + "Qiji") == binary.read_bytes()
    assert (archive.getinfo(prefix + "Qiji").external_attr >> 16) & 0o111 == 0o111
    assert plistlib.loads(archive.read(prefix + "Info.plist")) == info
print(dest)
