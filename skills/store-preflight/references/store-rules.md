# Store Rules — Detection Patterns

Commands assume `ripgrep` (`rg`). Exclude `node_modules`, `build`, `Pods`.

**Policy changes. These notes reflect the rules as of the skill's writing.** When a threshold matters (target API level, SDK minimums, deadline dates), verify against the official page rather than trusting the number here:
- App Store Review Guidelines — `https://developer.apple.com/app-store/review/guidelines/`
- Play Developer Policy Center — `https://play.google.com/about/developer-content-policy/`

An admitted gap is fine. A confidently wrong policy claim is not.

---

## 1. Account deletion — the single highest-frequency blocker

Both stores require it for any app that lets users create an account. Apple under Guideline 5.1.1(v); Play under its account deletion policy, which also wants a **web-accessible** deletion URL, not only an in-app path.

```bash
rg -n -i 'delete.?account|account.?deletion|deleteUser|closeAccount|remove.?account|hesab.*sil' --type ts --type js --type tsx 2>/dev/null
rg -n -i 'deleteUser|admin\.auth\(\)\.deleteUser|auth\.currentUser' functions/ src/ 2>/dev/null
```

**Confirming step:** a match on a string is not a working flow. Open it and check that the path is reachable from the UI, that it deletes server-side data and not just the local session, and that it does not merely open an email composer. "Contact support to delete your account" does not satisfy either store.

Check:
- Reachable in-app without contacting support
- Deletes the auth record **and** associated user data
- A public web URL for Play, listed in the Play Console
- If deletion is partial (legal retention of transaction records), that is allowed but must be disclosed to the user at the moment of deletion
- Subscriptions: the flow should tell the user that deleting the account does not cancel a store subscription

**Sign in with Apple.** If the app offers any third-party or social login (Google, Facebook, X, Meta) as its *only* alternatives, Apple requires Sign in with Apple as an equivalent option. Apps using only their own email/password account system, or an enterprise/education login, are outside the requirement. A missing Sign in with Apple button next to a Google button is a reliable rejection.

```bash
rg -n 'signInWithApple|AppleAuthProvider|apple\.com|GoogleAuthProvider|FacebookAuthProvider|signInWith' --type ts --type js | head
```

---

## 2. Privacy declarations vs. what the code actually does

The most common silent failure. The developer fills the form honestly about their own code and forgets that an SDK collects more.

```bash
rg -n '"(firebase|@react-native-firebase|@capacitor-firebase|amplitude|mixpanel|posthog|segment|sentry|@sentry|appsflyer|adjust|facebook|react-native-fbsdk|google-mobile-ads|@capacitor-community/admob|onesignal|branch|smartlook|clarity)' package.json
rg -n -i 'analytics|logEvent|track\(|identify\(|setUserId|setUserProperty' src/ | head -30
rg -n -i 'getCurrentPosition|watchPosition|Geolocation|Contacts|Camera|PhotoLibrary|HealthKit' src/ | head -20
```

Build the actual list: for each SDK and each call site, what data category leaves the device? Compare that list against what the user says the store forms declare. Every mismatch is a finding — an undeclared collection is a rejection, and an over-declaration is a needless privacy label that hurts conversion.

Watch specifically for:
- Ads or attribution SDKs collecting device identifiers the developer never declared
- Crash reporting attaching user IDs, emails, or breadcrumbs containing personal data
- Analytics `identify()` calls carrying email addresses
- A "linked to identity" distinction: the same data category is declared differently depending on whether it is tied to a user account

The forms themselves cannot be inspected from the repo. Put them in the report's **"needs your confirmation"** section as explicit questions.

---

## 3. iOS privacy manifest and required-reason APIs

Apple requires a privacy manifest for apps and for many third-party SDKs, declaring collected data types, tracking domains, and a reason code for certain APIs.

```bash
find ios -name 'PrivacyInfo.xcprivacy' 2>/dev/null
rg -n 'UserDefaults|NSUserDefaults|Preferences' src/ ios/ 2>/dev/null | head
rg -n 'creationDate|modificationDate|fileModificationDate|systemUptime|mach_absolute|freeDiskSpace|volumeAvailableCapacity|activeInputModes' ios/ src/ 2>/dev/null | head
```

Check:
- Does `PrivacyInfo.xcprivacy` exist in the app target?
- Do the required-reason API categories used by the app appear with a reason code — file timestamp, system boot time, disk space, active keyboard, and user defaults are the categories that catch people
- Capacitor and its plugins touch `UserDefaults` through `Preferences`; that counts
- Third-party SDKs must ship their own manifests and signatures — an outdated SDK version without one blocks the upload
- If the app tracks: `NSPrivacyTracking` true plus the tracking domains listed, and ATT actually requested before any tracking begins

The manifest is validated at upload, so a gap here fails before a human ever reviews it.

---

## 4. Permissions and purpose strings

```bash
cat android/app/src/main/AndroidManifest.xml 2>/dev/null | rg -n 'uses-permission|uses-feature'
rg -n 'NS.*UsageDescription' ios/App/App/Info.plist 2>/dev/null
```

Three separate failure modes, and all three are common:

**Declared but unused.** A permission in the manifest that no code path uses. Frequent with Capacitor, where installing a plugin injects permissions you never call. Reviewers ask why you want it; the honest answer is that you do not. Remove it.

**Used but undeclared.** Runtime crash or silently broken feature.

**Generic purpose strings.** `NSCameraUsageDescription` set to "This app uses the camera" is a rejection under 5.1.1. It must say what for, in user terms: "Photos you take are attached to your report and visible to your building's management."

Also check:
- Android media permissions on modern API levels: the granular `READ_MEDIA_IMAGES` / `READ_MEDIA_VIDEO` / photo picker path rather than blanket storage access
- `QUERY_ALL_PACKAGES` — restricted; needs a qualifying use case or it blocks the release
- Foreground services need a declared type and a policy justification
- Advertising ID: on Android it needs a permission declaration and a Play Console answer; if the app is child-directed it must not be used at all
- SMS and call log permissions are restricted and require a declaration form; if a plugin dragged one in, remove it
- Background location triggers a separate, slow review — is it genuinely needed?

---

## 5. Minimum functionality — the webview wrapper trap

Apple Guideline 4.2. **The highest-risk area for a Capacitor or wrapper app**, and the hardest to fix late, because the fix is product work rather than configuration.

```bash
cat capacitor.config.* 2>/dev/null
rg -n 'server:|url:|allowNavigation' capacitor.config.* 2>/dev/null
rg -n '@capacitor/' package.json
```

Signals that raise the risk:
- `server.url` pointing at a remote site — the app is loading a website rather than bundling an app. This is the classic 4.2 / 4.2.2 rejection.
- No native plugins at all beyond the defaults: no push, no camera, no biometrics, no share, no haptics, no offline behavior. If everything works identically in mobile Safari, the reviewer asks why it is an app.
- Content that is only a feed of a website, or a repackaged blog

What to check and recommend: does the app do at least a few things a website cannot — push notifications, offline use, native share, camera or biometrics, home-screen widgets, background sync? At least one substantive native capability, working and discoverable, is what moves a build out of 4.2 risk.

**Do not suggest disguising a wrapper.** If the app is genuinely a website in a shell, say so directly; the fix is to add real native value, not to hide the shell.

---

## 5b. Completeness and originality — 2.1 and 4.3

Two of the most common rejections, and neither is a code bug. Both are judgments a reviewer makes in the first two minutes.

**Incomplete (Guideline 2.1).** The build must be finished, not a preview:
- **Crash on launch** ends the review immediately. Test a *release* build on a clean device — no dev server, no cached login, airplane mode for one run. Most launch crashes in review are a missing config in the release scheme, not a logic bug.
- **"Coming soon" screens, placeholder text, greyed-out tabs, lorem ipsum, dead buttons.** Ship the app without the unfinished section rather than showing a stub of it.
- **A feature the reviewer cannot find.** If a feature needs a specific region, hardware, a second account, or a non-obvious path, the reviewer will conclude it does not exist. Put the exact steps in review notes.
- Broken links, empty states that look like errors, and anything that requires a backend you have not deployed yet.

```bash
rg -n -i 'coming soon|çok yakında|yakında|placeholder|lorem ipsum|TODO|Under construction|Beta' src/ | head -20
```

**Spam / template (Guideline 4.3).** Apple rejects apps that read as one of many near-identical builds:
- The same codebase reskinned and submitted repeatedly, or an app built from an unmodified template.
- **This is the trap for a solo developer with a large portfolio**: several apps sharing a template, similar names, and similar screenshots can trip 4.3(b) even when each app is genuinely different. Each submission needs a distinct purpose, its own UI, and metadata that does not read as a series.
- Duplicate functionality with an app already on the store under a different name.

The fix is product-level, not cosmetic — and this is exactly the case where the appeal (below) matters, because a real differentiator often exists and simply was not stated.

---

## 6. Payments

```bash
rg -n -i 'stripe|paypal|iyzico|paddle|lemonsqueezy|checkout|payment' src/ | head -20
rg -n '@capgo/native-purchases|react-native-iap|@revenuecat|purchases' package.json
rg -n -i 'subscription|premium|upgrade|pro plan' src/ | head -20
```

- Digital goods and in-app features consumed inside the app must use the platform's in-app purchase, both stores. Physical goods and real-world services use external payment — and must **not** use IAP.
- Any external purchase link is a hard rejection outside the narrow, region-specific exceptions and their entitlements. If the app links out to a web checkout for a digital subscription, that is a blocker.
- Subscription screens must show, before purchase: title, length, price per period, what is included, and links to the terms and privacy policy. Missing these is a routine rejection.
- Restore purchases must exist and work on iOS.
- **Subscription legal links live in three places, and Apple checks all three (Guideline 3.1.2).** This is one of the most repeated rejections, and developers usually have two of the three. Check each: (1) the paywall itself must show title, length, price, and *tappable* links to the Terms of Use (EULA) and privacy policy; (2) App Store Connect's Privacy Policy field must hold the privacy URL; (3) the Terms of Use link must be in the App Description, or a custom EULA must be entered in App Store Connect's License Agreement field. Using Apple's standard EULA is fine, but then the link belongs in the description — setting the License Agreement field alone does not satisfy it.
- Receipt validation should happen server-side. Client-only validation is a fraud finding rather than a store one, but it belongs in the report.
- Free trials must state exactly when billing begins.
- **Every IAP product must be submitted for review together with the binary (Guideline 2.1(b)).** Apple may respond: *"We are unable to complete the review of the app because one or more of the In-App Purchase products have not been submitted for review."* Creating the products in App Store Connect is not enough; a product left in **Ready to Submit** was never submitted, and review stops before it starts. Two requirements are routinely missed: (1) each product needs an **App Review Screenshot** — without it the product *cannot* be submitted at all; (2) the products must be attached to that version's submission, not merely exist in the account. Verify every product id in the code resolves to a product whose state is `WAITING_FOR_REVIEW`, `IN_REVIEW` or `APPROVED` — never `READY_TO_SUBMIT`. Also confirm code ids match the store ids byte-for-byte; a mismatch ships a paywall that cannot purchase.
- **Do not declare the Apple Pay (PassKit) entitlement for in-app purchases.** IAP uses StoreKit and needs no payment entitlement. `com.apple.developer.in-app-payments` is for Apple Pay on physical goods and real-world services; declaring it without a PassKit integration triggers Guideline 2.1 (see §8).

---

## 7. User-generated content

If users can post, message, or upload anything visible to another user, Apple 1.2 and Play's UGC policy both apply. This is a hard requirement set, not a suggestion.

```bash
rg -n -i 'report|block.?user|moderat|flag.?content|abuse' src/ | head -20
rg -n -i 'terms|eula|agree' src/ | head -10
```

Required, all four:
- A way to report objectionable content
- A way to block an abusive user
- A published means of contacting the developer about reports
- A stated commitment to act on reports, with an EULA the user accepts

Plus: filtering of objectionable content (automated, manual, or both), and removal of the reporting user's exposure quickly. Apps with chat or profiles that lack a block function get rejected reliably.

---

## 8. Build configuration

```bash
rg -n 'compileSdk|targetSdk|minSdk|versionCode|versionName' android/app/build.gradle 2>/dev/null
rg -n 'MARKETING_VERSION|CURRENT_PROJECT_VERSION|IPHONEOS_DEPLOYMENT_TARGET' ios/App/App.xcodeproj/project.pbxproj 2>/dev/null | head
rg -n 'billing|com.android.billingclient' android/app/build.gradle 2>/dev/null
```

- Play enforces a rolling **target API level** minimum for new releases and updates; existing apps that fall behind stop being discoverable. Verify the current requirement and deadline on the policy page rather than assuming.
- Android needs 64-bit support and the App Bundle format.
- The Play Billing Library also has a rolling minimum version — check it if the app sells anything.
- iOS builds must be made with a recent SDK; Apple enforces a minimum.
- Version code must exceed the last uploaded build. A duplicate version is a rejected upload, not a rejected review — cheap to catch here.
- Debug flags, test endpoints, and staging URLs must not be in the release configuration.

### Declared capabilities with no implementation

```bash
# What the binary claims
plutil -p ios/App/App/App.entitlements 2>/dev/null
# What the code actually does
rg -n 'PassKit|PKPayment|ApplePay' ios/ src/ | head
rg -n 'HealthKit|HKHealthStore' ios/ src/ | head
rg -n 'INIntent|SiriKit' ios/ src/ | head
# After a build, the ground truth:
# otool -L "<App>.app/<App>" | grep -E 'PassKit|HealthKit|Intents'
```

Apple may reject with: *"The app binary includes the PassKit framework for implementing Apple Pay, but we were unable to verify any integration of Apple Pay within the app."* (Guideline 2.1 — Information Needed). Review halts and a round trip is lost.

An entitlement is a claim about what the app does. If the code has no matching implementation, the reviewer asks where it is. The usual cause is an entitlement added during setup — or inherited from a template — and never removed. Check each declared capability against real usage: `in-app-payments` (Apple Pay), `healthkit`, `siri`, `associated-domains`, `networking.vpn.api`. The same logic applies to `Info.plist` purpose strings for permissions the code never requests.

The trap worth naming: **StoreKit and PassKit get confused.** Selling digital content means StoreKit, which requires no payment entitlement at all. Apple Pay is for physical goods and services. Adding `in-app-payments` "for purchases" declares a capability the app does not have.

Resolution: delete the entitlement and rebuild — this is the preferred fix, since it removes the claim at the source. If a third-party SDK links the framework and it cannot be removed, say so explicitly in Review Notes, naming the SDK and stating where payments actually go.

---

## 9. Store listing

**First, check whether a deployment pipeline already owns this.** If the project already runs a release pipeline that talks to the store APIs (a `fastlane/` directory, a CI store-upload job, or similar), then field-level completeness (is the metadata uploaded, are all screenshot sizes present, is the age questionnaire filled, are prices set per territory) is already verified against the store API by that pipeline, with its own report. Do not re-check field presence — you cannot see the store account from the repo anyway, and duplicating it produces a worse answer than the API check.

```bash
ls fastlane/ .github/workflows/ 2>/dev/null
```

What stays yours in either case is the part an API check cannot judge: **whether the value that was uploaded is consistent with what the app actually is.** A field can be filled and still be a rejection.

- **Screenshots must show the actual current app.** A pipeline confirms the 6.9" set exists; it cannot tell that those frames are from an older build, are marketing mockups, or show a feature that was cut. Compare against what the code renders.
- **No other companies' brands or trademarks** in the name, subtitle, description, or keywords — including "for X", "like X", or a competitor's name used for search traffic, and logos visible inside screenshots.
- **No cross-platform references in App Store metadata (Guideline 2.3.10).** Apple may respond: *"The app or metadata includes information about third-party platforms that may not be relevant for App Store users... Revise the app's description to remove Android references."* The usual cause is one description written once and shipped to both stores, producing a line as innocuous as "optimized for iOS and Android". Remove the other platform, keep the sentence: "optimized for iOS". The rule runs one way per store — strip iOS/App Store mentions from the Play listing by the same logic. Scan **every localization**, not just English: the word sits inside non-Latin text (`iOSとAndroid向けに`, `iOS 및 Android에`, `لنظامي iOS وAndroid`) and a language-by-language eyeball misses it.

```bash
grep -ril -E 'android|google play|play store|huawei|galaxy store' \
  fastlane/metadata/ metadata/ src/i18n/ 2>/dev/null
```

  Screenshots count as metadata too: an Android device frame or Material-styled UI in an App Store screenshot is the same finding.
- **Do not promise what the build does not do.** A description mentioning a feature not in this binary is misleading even if it ships next month. Read the description against the actual routes and features in the code.
- **Age rating must match the content.** The questionnaire being answered is not the same as it being answered correctly. If the code has chat, user profiles, UGC, or purchase mechanics, check the rating reflects them. An 18+ social app rated 4+ is both a rejection and a regulatory problem.
- **A working demo account**, if content sits behind a login — including a second-factor workaround and a note for region-locked content. The reviewer being unable to get in is the most common avoidable delay.
- **Review notes** explaining anything non-obvious: permissions, expected hardware, region requirements, and the exact path to any feature that is hard to find.
- Privacy policy and support URLs that are **live and reachable**, not merely present as strings. If you cannot fetch them, put them in "needs your confirmation" rather than assuming.

## 10. Children and families

If children could plausibly use the app, or it is declared child-directed, an extra and stricter set applies: Play's Families policy, Apple's Kids Category rules, plus COPPA and GDPR-K.

Check for: no behavioral advertising, no advertising identifier collection, certified ad SDKs only, no external links or purchases outside a parental gate, age screening where appropriate, and a privacy policy addressing children's data.

Misdeclaring a child-directed app is one of the few store issues that carries regulatory consequences beyond a rejection. If the audience is ambiguous, say so and recommend the user resolve it deliberately rather than defaulting.

---

## 10b. Health and medical information — citations are mandatory

```bash
# Does this app show health information at all?
rg -n -i 'bmr|tdee|\bbmi\b|calorie|macro|nutrient|hormone|vitamin|dosage|heart.?rate|blood.?(pressure|sugar|glucose)|spo2|cycle|fertility|symptom' src/ | head -20
# Are there citations, and are they linked?
rg -n 'doi\.org|pubmed\.ncbi|iris\.who\.int' src/ | head -20
# Is there a disclaimer, and is it localized?
rg -n -i 'medical advice|not a substitute|consult (a|your) (physician|doctor)' src/i18n/ src/ | head
```

A health app without sources may be rejected with: *"The app includes medical information but does not include citations for the medical information. All apps with medical and health information should include citations to ensure users are provided accurate information."* (Guideline 1.4.1 — Safety, Physical Harm).

**Scope is set by content, not by store category.** An app listed under Productivity still falls under this rule if it computes a calorie target. Treat the rule as active whenever the app shows: BMR/TDEE/BMI/body-fat figures, calorie or macro targets, diet or weight-change advice, exercise prescriptions, hormone/sleep/circadian interpretation, supplement recommendations, cycle or fertility tracking, or any reading of heart rate, blood pressure, glucose or SpO2. Anything phrased as "eat this / avoid that / sleep this long" counts.

Three things are required, and all three are checked:

- **A citation for each medical claim or formula.** Which study does the BMR equation come from? Which guideline backs the exercise prescription? Naming the source in text is not sufficient — Apple asks for "links to those sources," so the citation must be tappable.
- **Links that are permanent and academic.** Prefer `https://doi.org/<doi>`; `https://pubmed.ncbi.nlm.nih.gov/<PMID>/` is good and free to read; official institutional pages (WHO IRIS, EFSA, ACSM, NIH, CDC) are fine for guidelines and reports. Blogs, wikis, news articles and the developer's own "sources" page are not primary sources.
- **A medical disclaimer** stating the content is not medical advice, visible on every screen that presents health information, and pulled from the localization files rather than hardcoded.

**Where this usually fails is placement.** The citations exist, but they live on a separate About or Info page while the numbers appear elsewhere. Apple's wording is "easy for the user to find" — the source has to be reachable from the screen showing the claim, typically through an (i) affordance next to the metric.

### Verify the citations themselves — a wrong link is worse than none

Generated or copied reference lists often contain a wrong journal, a wrong year, or a paper that does not exist. A reviewer who taps a DOI and lands on an unrelated paper reads that as inaccurate medical information, which is a worse finding than a missing link.

Resolve every DOI through `https://api.crossref.org/works/<doi>` and confirm the returned title, authors, journal and year match the citation; confirm PMIDs through `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=<PMID>&retmode=json`. If a citation cannot be verified, it must be replaced or removed — never shipped with a guessed link. Note that `doi.org` returns 403 to command-line clients for some publishers; that is bot protection, not a dead link, so judge resolution by the Crossref lookup rather than the HTTP status.

Finally, state in Review Notes where the citations are, naming the exact path. A reviewer who cannot find them asks again, and that costs a review cycle.

---

## 11. Encryption export compliance

```bash
rg -n 'ITSAppUsesNonExemptEncryption' ios/App/App/Info.plist 2>/dev/null
```

Missing the key means every upload stops to ask. Nearly all apps qualify for the standard exemption (HTTPS and platform crypto only), but the declaration still has to be present and correct. If the app ships custom or non-standard cryptography, the exemption does not apply and further documentation is required — flag it rather than guessing.

---

## 12. OTA updates and live updates

If the project uses Capacitor Live Update, CodePush, or similar:

```bash
rg -n 'live-update|codepush|@capgo/capacitor-updater' package.json
```

Pushing JavaScript over the air is permitted within limits: the update must not change the app's primary purpose or add features the reviewed build did not have. A wrapper that swaps its entire content remotely violates that, and it is also how apps get removed rather than merely rejected. Check what the update channel is actually allowed to replace, and note it.

---

## 13. After a rejection — the appeal

A rejection is the start of a conversation, not a verdict, and **not replying is itself a common failure**. Many rejections — especially 4.3 (spam/template) and 2.1 (incomplete) — are reversed by a clear reply in Resolution Center, because the reviewer simply could not see what makes the app different or could not reach the feature.

If the user arrives with a rejection already in hand, help them respond:

- **Read the actual guideline number** they cited and address *that*, not the general topic. 4.3(b) is about design similarity; 4.3(a) is about duplicate apps. They need different answers.
- **State the differentiator in one concrete sentence.** Not "our app is unique" — rather what it does that the comparable apps do not, in user terms.
- **Give the reviewer a path.** Exact steps, a working demo account, region or hardware requirements, and a short screen recording if a feature is hard to reach.
- **Attach evidence of the change** if a fix was made: what was changed, in which build number.
- **Stay factual and brief.** Arguing about fairness does not help; the reviewer's job is to check a rule against a build.
- If the rejection is genuinely wrong on the facts, an appeal to the App Review Board is available separately from the Resolution Center reply.

Claude drafts the reply for the user to review and send — it does not submit anything. And if the app genuinely violates the guideline, say so plainly: the answer is to change the app, not to word the appeal more cleverly.

---

## What not to flag

Keep the report credible by leaving these alone unless there is a real signal:
- Cosmetic UI issues that are not accessibility or policy problems
- Performance, unless it is bad enough to read as "app is broken" to a reviewer (that is 2.1)
- Architectural opinions — that is `kontrolg`'s job, not this skill's
- Speculative "the reviewer might not like" items with no rule behind them. Every risk entry should be traceable to a policy area; if it is only a hunch, leave it out.
