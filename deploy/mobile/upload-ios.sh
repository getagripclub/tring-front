#!/usr/bin/env bash
set -euo pipefail
umask 077
tmp="$(mktemp -d "$RUNNER_TEMP/tring-ios.XXXXXX")"
keychain="$tmp/tring.keychain-db"
profile_dir="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
cleanup() {
  security delete-keychain "$keychain" >/dev/null 2>&1 || true
  if [[ -d "$tmp/profiles" ]]; then
    for path in "$tmp/profiles/"*.mobileprovision; do
      [[ -f "$path" ]] && rm -f "$profile_dir/$(basename "$path")"
    done
  fi
  rm -rf "$tmp"
}
trap cleanup EXIT
for key in ASC_KEY_ID ASC_ISSUER_ID ASC_TEAM_ID ASC_KEY_P8 IOS_CERT_P12_B64 IOS_CERT_PASSWORD IOS_APP_PROFILE_B64 IOS_WIDGET_PROFILE_B64; do
  if [[ -z "${!key}" ]]; then echo "Missing release setting: $key" >&2; exit 1; fi
done
[[ "$ASC_KEY_ID" =~ ^[A-Z0-9]+$ && "$ASC_TEAM_ID" =~ ^[A-Z0-9]+$ ]]
mkdir -p "$tmp/profiles" "$profile_dir" "$tmp/secrets"
printf '%s' "$ASC_KEY_P8" > "$tmp/secrets/AuthKey_${ASC_KEY_ID}.p8"
printf '%s' "$IOS_CERT_P12_B64" | base64 -D > "$tmp/signing.p12"
password="$(openssl rand -hex 24)"
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 7200 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security list-keychains -d user -s "$keychain"
security import "$tmp/signing.p12" -k "$keychain" -P "$IOS_CERT_PASSWORD" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple: -s -k "$password" "$keychain" >/dev/null
for target in app widget; do
  if [[ "$target" == app ]]; then data="$IOS_APP_PROFILE_B64"; else data="$IOS_WIDGET_PROFILE_B64"; fi
  printf '%s' "$data" | base64 -D > "$tmp/$target.mobileprovision"
  security cms -D -i "$tmp/$target.mobileprovision" > "$tmp/$target.plist"
  id="$(/usr/libexec/PlistBuddy -c 'Print UUID' "$tmp/$target.plist")"
  [[ "$id" =~ ^[A-Fa-f0-9-]{36}$ ]]
  [[ ! -e "$profile_dir/$id.mobileprovision" ]]
  cp "$tmp/$target.mobileprovision" "$tmp/profiles/$id.mobileprovision"
  cp "$tmp/profiles/$id.mobileprovision" "$profile_dir/"
done

project=mobile/ios/app.xcodeproj/project.pbxproj
cp "$project" "$tmp/project.pbxproj"
python3 - "$tmp" "$ASC_TEAM_ID" "$project" <<'PY'
import plistlib
import re
import sys
from pathlib import Path

tmp, team, project = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
profiles = {}
for target, bundle in (("app", "club.getagrip.tring"), ("widget", "club.getagrip.tring.DdayWidget")):
    with (tmp / f"{target}.plist").open("rb") as fp:
        info = plistlib.load(fp)
    if info["Entitlements"]["application-identifier"] != f"{team}.{bundle}":
        raise SystemExit(f"Wrong provisioning profile for {bundle}")
    profiles[bundle] = info["UUID"]

processed = set()
def sign(match):
    block = match[0]
    found = re.search(r'PRODUCT_BUNDLE_IDENTIFIER = "?([^";\s]+)"?;', block)
    if not found or found[1] not in profiles:
        return block
    bundle = found[1]
    if bundle in processed:
        raise SystemExit(f"Multiple Release configurations for {bundle}")
    processed.add(bundle)
    block = re.sub(r"(?m)^\s*(CODE_SIGN_STYLE|DEVELOPMENT_TEAM|CODE_SIGN_IDENTITY|PROVISIONING_PROFILE(?:_SPECIFIER)?)\s*=.*;\s*$", "", block)
    extra = f'\n\t\t\t\tCODE_SIGN_STYLE = Manual;\n\t\t\t\tDEVELOPMENT_TEAM = {team};\n\t\t\t\tCODE_SIGN_IDENTITY = "Apple Distribution";\n\t\t\t\tPROVISIONING_PROFILE_SPECIFIER = "{profiles[bundle]}";'
    return block.replace("buildSettings = {", "buildSettings = {" + extra, 1)

edited = re.sub(r"/\* Release \*/ = \{\s+isa = XCBuildConfiguration;[\s\S]*?\n\s*name = Release;\s*\};", sign, project.read_text())
if processed != set(profiles):
    raise SystemExit("Could not locate signing settings for both Release targets")
project.write_text(edited)
with (tmp / "ExportOptions.plist").open("wb") as fp:
    plistlib.dump(dict(method="app-store-connect", destination="export", signingStyle="manual",
        signingCertificate="Apple Distribution", teamID=team, provisioningProfiles=profiles,
        manageAppVersionAndBuildNumber=False), fp)
PY
xcodebuild -workspace mobile/ios/app.xcworkspace -scheme app -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$tmp/Tring.xcarchive" archive
cp "$tmp/project.pbxproj" "$project"
xcodebuild -exportArchive -archivePath "$tmp/Tring.xcarchive" \
  -exportPath "$tmp/export" -exportOptionsPlist "$tmp/ExportOptions.plist"
shopt -s nullglob
files=("$tmp/export/"*.ipa)
[[ "${#files[@]}" -eq 1 ]]
export API_PRIVATE_KEYS_DIR="$tmp/secrets"
xcrun altool --upload-app --type ios -f "${files[0]}" --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"
