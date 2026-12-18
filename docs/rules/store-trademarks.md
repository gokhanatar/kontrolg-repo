# store/trademarks

Severity: error. Applies when the project has an app name, locale files or store metadata to read.

## What it catches

| Kind | Check |
| --- | --- |
| Third-party trademark | A known brand or game name (about 100 are listed) in the app name, in store metadata or, with a block list, in in-app text. Matching ignores case, accents and the separators space, hyphen, dot and underscore. Digit tricks such as `t3tr1s` and non-Latin spellings are caught. |
| Lookalike | A name that imitates a known mark by suffix or word pair, for example `-tris`, `-udoku`, `candy saga`, `home scapes`, `mine craft`. |
| Other platform | Android, Google Play or Galaxy Store in App Store text; the App Store, iPhone, iPad or watchOS in Google Play text. |
| Apple product name | Any Apple product name in `name`, `subtitle` or `keywords`. Elsewhere only a referential use is allowed, spelled exactly (`iPhone`, not `Iphone`), without plural or possessive forms in English. |
| Reference app | A name listed in `trademarks.block` in `.kontrolg.json`. It must not appear anywhere shipped. |

Texts that are read:

- App name: `capacitor.config.*`, `app.json`, `package.json`, `CFBundleDisplayName` and `CFBundleName` in `Info.plist`, `app_name` in `strings.xml`.
- Store metadata: `fastlane/metadata/<locale>/*.txt` (App Store) and `fastlane/metadata/android/<locale>/*.txt` with `changelogs/` (Google Play). The same layout under `metadata/` is read too.
- In-app text (locale JSON files and other `strings.xml` entries): only against `trademarks.block`, because ordinary app text may name brands legitimately.

## Why it matters

App Store 2.3.7 (metadata), 4.1 (copycats), 5.2.1 (proprietary rights), 5.2.5 (Apple products) and 2.3.10 (other platforms), and the Google Play Metadata and Intellectual Property policies. A listing that uses someone else's mark, or imitates it, is rejected on review or removed after a rights-holder complaint.

## Example

Bad (`fastlane/metadata/en-US/subtitle.txt`):

```text
Best on iPhone
```

Good:

```text
A relaxing number puzzle
```

and in `description.txt`: `Made for iPhone and iPad.`

## How to fix

Rename or remove the text. For a mark you own or license, add it to `trademarks.allow`. For an app you were inspired by, add its name to `trademarks.block` so it is never named in the shipped text.

## Suppressing

Allow a mark you own, or block a reference app, in `.kontrolg.json`:

```json
{
  "trademarks": { "allow": ["Lego"], "block": ["Acme Quest", { "name": "Other Quest", "aliases": ["OQ"], "scripts": ["アクメ"] }] },
  "suppress": [
    { "rule": "store/trademarks", "path": "fastlane/metadata/en-US/description.txt", "reason": "The description names a partner product with written permission from the owner" }
  ]
}
```

## Limits

- The mark list is a fixed sample, not a trademark search. A name that is not in the list is not checked, and names that are also ordinary words are left out on purpose.
- Matching is textual. It does not know whether a name is used descriptively or with permission.
- Only text kept in the repository is read. Metadata that lives only in App Store Connect or Play Console is not seen.
- Binary plists and localized `InfoPlist.strings` app names are not read.
