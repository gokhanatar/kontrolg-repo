# i18n/permission-strings

Severity: error (unused permission and short text are warnings). Applies when `ios/**/Info.plist` declares at least one `NS*UsageDescription` key.

## What it catches

| Code | Check |
| --- | --- |
| EMPTY-PURPOSE | A usage description is empty. |
| SHORT-PURPOSE | A usage description is shorter than 15 characters (warning). |
| WRONG-LANGUAGE | The text looks like another language than `CFBundleDevelopmentRegion`. |
| NO-LOCALIZATIONS | `CFBundleLocalizations` is not set (warning). |
| MISSING-STRINGS-FILE | A declared language has no `<lang>.lproj/InfoPlist.strings` and no entry in `InfoPlist.xcstrings`. |
| BAD-STRINGS-FILE | An `InfoPlist.strings` file has a syntax error. |
| MISSING-KEYS | A declared language does not translate every permission key, so those keys fall back to the development text. |
| UNUSED-PERMISSION | A known permission key is declared but no matching API use is found in `src/`, `www/`, `app/` or the native sources (warning). |
| WEB-LANG-MISMATCH | `<html lang>`, `og:locale` in `index.html` or the web manifest `lang` differs from the development language. |

The development language needs no strings file: `Info.plist` already holds its text. `$(DEVELOPMENT_LANGUAGE)` is resolved from `project.pbxproj`, with `en` as the default.

## Why it matters

App Store 4.0 (Design): permission requests must be written in the same language as the app. A missing translation falls back to the development text, so a reviewer on another language sees the wrong language in the permission dialog. App Store 5.1.1: a permission the app never uses is rejected.

## Example

Bad (`Info.plist`, development region `en`):

```xml
<key>NSCameraUsageDescription</key>
<string>Die Kamera wird verwendet, damit Ihre Bilder gespeichert werden.</string>
```

Good: write the `Info.plist` text in English and put the German text in `de.lproj/InfoPlist.strings`:

```text
"NSCameraUsageDescription" = "Die Kamera scannt einen Barcode.";
```

## How to fix

Write each purpose string as one concrete sentence in the development language. For every language in `CFBundleLocalizations`, provide all permission keys in `InfoPlist.strings` or `InfoPlist.xcstrings`. Remove permissions the app does not use.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "i18n/permission-strings", "path": "ios/App/App/Info.plist", "reason": "Camera access is used by a native plugin; the key is needed although no JS call matches" }
  ]
}
```

## Limits

- Language detection is a heuristic over word and letter lists for 26 languages. Short strings and mixed text can be missed or misjudged.
- Only the XML form of `Info.plist` is read. A binary plist is skipped. Keys set through `INFOPLIST_KEY_*` build settings are not seen.
- A UTF-16 `InfoPlist.strings` file is read for its keys only.
- The unused-permission check knows eight common permission keys. Use of an API through a plugin that lives in `node_modules` is not seen.
