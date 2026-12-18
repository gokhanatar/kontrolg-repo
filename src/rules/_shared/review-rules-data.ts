/**
 * App Review detection data: rules, feature detectors and safeguard patterns.
 * Patterns are stored as regex source strings and are compiled case-insensitively
 * by the review engine. BLOCK findings are reported as errors, CONFIRM as warnings.
 */

export type ReviewScope = 'src' | 'build' | 'config' | 'i18n' | 'capacitor' | 'build-meta';

export interface ReviewRuleDef {
  /** Check code shown at the start of every message. */
  id: string;
  /** BLOCK: must not ship. CONFIRM: usually a problem; suppress with a reason when it is legitimate. */
  class: 'BLOCK' | 'CONFIRM';
  guideline: string;
  scope: ReviewScope[];
  pattern?: string;
  /** The file must also match this to count. */
  requireInFile?: string;
  /** A file that matches this is exempt (for example a timeout next to the request). */
  unlessInFile?: string;
  title: string;
  fix: string;
}

/** A line inside one of these guards only runs in development builds. */
export const DEV_GUARD = "import\\.meta\\.env\\.DEV|import\\.meta\\.env\\.MODE\\s*===?\\s*['\"]development|process\\.env\\.NODE_ENV\\s*!==?\\s*['\"]production|process\\.env\\.NODE_ENV\\s*===?\\s*['\"]development|__DEV__|#if\\s+DEBUG|BuildConfig\\.DEBUG|kDebugMode|isDevMode\\(\\)";

export const REVIEW_RULES: ReviewRuleDef[] = [
  {
    id: "ENV-FORCE-UNLOCK",
    class: "BLOCK",
    guideline: "2.5.19 + 3.1.1",
    scope: ["src"],
    pattern: "(import\\.meta\\.env|process\\.env)\\.\\w*(FORCE|UNLOCK|BYPASS|FAKE|MOCK|FREE)_?\\w*(PREMIUM|PRO|PURCHASE|PAYWALL|IAP|SUB|PLAN|VIP)\\w*",
    title: "Premium or unlock switched by an environment variable",
    fix: "Wrap the branch in `import.meta.env.DEV` (Swift: `#if DEBUG`) or delete it. A production build must not contain an unlock path that bypasses the store.",
  },
  {
    id: "REVIEW-DETECTION",
    class: "BLOCK",
    guideline: "2.5.19 + 2.3.1",
    scope: ["src","build"],
    pattern: "\\b(is_?App_?Review|isAppStoreReview|isReviewer|reviewerMode|reviewMode|isInReview|inReview|appReviewMode|isTestFlightReview)\\b",
    title: "Code that behaves differently for App Review",
    fix: "Remove every branch that treats reviewers differently. Reviewers must see the same app as users; use a demo account and the review notes instead.",
  },
  {
    id: "JS-OBFUSCATION",
    class: "BLOCK",
    guideline: "2.5.19",
    scope: ["config"],
    pattern: "javascript-obfuscator|vite-plugin-javascript-obfuscator|webpack-obfuscator|rollup-plugin-obfuscator|rollup-obfuscator|jscrambler|@babel/plugin-obfuscat|js-confuser",
    title: "JavaScript obfuscation tool in the build configuration",
    fix: "Remove the obfuscator from the build. Guideline 2.5.19 treats obfuscation as hiding features from review. Plain minification is fine; Android R8 is not affected.",
  },
  {
    id: "BUNDLE-OBFUSCATED",
    class: "BLOCK",
    guideline: "2.5.19",
    scope: ["build-meta"],
    title: "Built bundle looks obfuscated (dense `_0x…` identifiers)",
    fix: "Remove the obfuscation step from the build pipeline and rebuild.",
  },
  {
    id: "REMOTE-APP-URL",
    class: "BLOCK",
    guideline: "2.5.2 + 2.5.19",
    scope: ["capacitor"],
    title: "Capacitor `server.url` makes the app load a remote site",
    fix: "Remove `server.url` from the Capacitor config (live reload belongs in development only). A store build must open its own bundled content; a UI that changes remotely is an unreviewed feature.",
  },
  {
    id: "QUERY-MODE",
    class: "BLOCK",
    guideline: "2.5.19",
    scope: ["src","build"],
    pattern: "(searchParams|URLSearchParams\\([^)]*\\)|query|params|search)\\s*\\.\\s*(get|has)\\(\\s*['\"](debug|demo|dev|devmode|admin|unlock|cheat|cheats|premium|pro|god|godmode|screenshot|__screenshot__|test|testmode|review)['\"]|\\b\\w+\\.(get|has)\\(\\s*['\"](debug|devmode|unlock|cheat|cheats|godmode|__screenshot__|unlockall|unlock_all)['\"]\\s*\\)|[?&](debug|devmode|unlock|cheat|godmode|premium|admin)=",
    title: "Hidden mode switched on by a URL parameter",
    fix: "Wrap the code that reads the parameter in `import.meta.env.DEV` or remove it. Production code must not expose debug, unlock or demo modes through the URL.",
  },
  {
    id: "STAFF-GRANT",
    class: "BLOCK",
    guideline: "5.6 + 3.1.1 + 2.5.19",
    scope: ["src"],
    pattern: "\\b(mod|admin|staff|superadmin|super_admin|owner|support|ops)_?(grant|give|gift|comp|award|setpremium|addpremium|additem|additems|addcoins|addgems|unlock)\\w*\\b",
    title: "Staff or admin function that grants Premium or items without a payment",
    fix: "Delete the function everywhere (server, client and the deployed copy) and clean up its i18n keys; a hidden grant path counts as an undocumented feature. Delivering a purchase the store already recorded is fine: name it so it does not read as a grant and tie it to a store transaction. For promotions use App Store offer codes or Play promo codes.",
  },
  {
    id: "VARIANT-LEAK",
    class: "BLOCK",
    guideline: "5.6 + 3.1.1 + 2.5.19",
    scope: ["build"],
    pattern: "telegram-web-app\\.js|Telegram\\.WebApp|initDataUnsafe|tgWebAppData|openInvoice\\(|createStarsInvoice|telegramSignIn|Telegram Stars",
    title: "Code for another platform build (Telegram Mini App / web payment) inside the store bundle",
    fix: "Build other platforms separately (own source folder, own bundler config that aliases the variant file). Do not branch on a mode flag in shared files: the code still ships in the store bundle and counts as a hidden feature or an external payment. Add a build check that fails on these markers.",
  },
  {
    id: "DEBUG-MENU",
    class: "CONFIRM",
    guideline: "2.5.19",
    scope: ["src"],
    pattern: "\\b(debugMenu|DebugMenu|devMenu|DevMenu|DeveloperMenu|developerMenu|debugPanel|DebugPanel|devSettings|DevSettings|secretMenu|SecretMenu|cheatMenu|CheatMenu|godMode|GodMode|devTools|DevTools)\\b",
    title: "Debug / developer menu",
    fix: "If it is not visible in production, wrap it in `import.meta.env.DEV` / `#if DEBUG`. If users can open it, suppress this finding with a reason and describe the menu in the review notes.",
  },
  {
    id: "LOCAL-ENTITLEMENT",
    class: "CONFIRM",
    guideline: "3.1.1 + 2.5.19",
    scope: ["src"],
    pattern: "(localStorage|sessionStorage|AsyncStorage|Preferences|UserDefaults[^\\n]{0,40}|SharedPreferences|storage)\\s*\\.\\s*(getItem|get|bool|object|string)\\w*\\(\\s*(\\{\\s*key:\\s*|forKey:\\s*|key:\\s*)?['\"`][^'\"`]*(premium|pro[_-]|unlock|purchased|entitle|subscri|vip|plan)[^'\"`]*['\"`]",
    title: "Premium state read from local storage",
    fix: "A local flag may only cache a store-verified result and must be re-verified with StoreKit / Play Billing at launch. If the flag alone unlocks Premium, remove it. If it is a verified cache, suppress this finding with a reason.",
  },
  {
    id: "STAFF-ENTITLEMENT-WRITE",
    class: "CONFIRM",
    guideline: "5.6 + 3.1.1",
    scope: ["src"],
    pattern: "\\b(isPremium|isPro|isVip|hasPremium)\\s*:\\s*true\\b|\\bpremium(ExpiresAt|Until|Expiry)\\s*:\\s*[^,}\\n]*\\+",
    requireInFile: "customClaims|token\\.(admin|role|moderator|staff)\\b|\\b(requireRole|assertRole|requireMod|requireAdmin|requireStaff|assertAdmin|assertStaff|checkRole|hasRole|actorFrom)\\s*\\(|role\\s*===\\s*['\\\"](admin|moderator|superadmin|staff|owner)['\\\"]",
    unlessInFile: "verifyReceipt|signedTransactionInfo|signedRenewalInfo|appStoreServer|AppStoreServerAPI|androidpublisher|purchases\\.subscriptions|purchases\\.products|verifyPurchase|decodeTransaction|JWSTransaction|successful_payment|telegram_payment_charge_id|payment_intent|checkout\\.session",
    title: "Premium written in a file that has role checks but no purchase verification",
    fix: "Write Premium or items only after a verified store purchase. Code that lets a staff role write Premium is a hidden grant path: remove it. If the write happens after receipt verification, suppress this finding with a reason that names the verification.",
  },
  {
    id: "EXTERNAL-PURCHASE",
    class: "CONFIRM",
    guideline: "3.1.1(a) / 3.1.3",
    scope: ["src","i18n","config"],
    pattern: "https?://[^\\s'\"`)]*(checkout|/buy|/purchase|/pricing|/subscribe|/billing|stripe\\.com|buy\\.stripe|paypal\\.com|gumroad\\.com|lemonsqueezy|paddle\\.com|patreon\\.com|ko-fi\\.com|buymeacoffee)|@stripe/stripe-js|@stripe/stripe-react-native|react-native-paypal|@paypal/",
    title: "Link to an external purchase or web checkout",
    fix: "Linking from the app to a web checkout for digital content or features is not allowed on iOS unless Apple grants an entitlement for it. Remove the link or use in-app purchase. For physical goods or real-world services (3.1.3(e)) suppress this finding with a reason and say so in the review notes.",
  },
  {
    id: "LIVE-UPDATE",
    class: "CONFIRM",
    guideline: "2.5.2 + 2.5.19",
    scope: ["config"],
    pattern: "@capgo/capacitor-updater|@capacitor/live-updates|@ionic/appflow|cordova-plugin-ionic|expo-updates|react-native-code-push|@revopush|hot-updater",
    title: "Remote code update (live update) dependency",
    fix: "Live updates may only ship bug fixes and content; after review they must not add features or change the main purpose of the app. Suppress this finding with a reason and state the limit in the review notes.",
  },
  {
    id: "PERMISSION-WAIT-NATIVE",
    class: "CONFIRM",
    guideline: "5.1.5 + 5.1.1 + 2.1",
    scope: ["src"],
    pattern: "\\bpending\\w*(Call|Continuation|Completion|Callback|Resolver)\\w*\\s*=\\s*(call|continuation|completion|resolve\\w*)\\b|\\bbridge\\??\\.saveCall\\(|\\bsaveCall\\(|\\bwith(Checked|Unsafe)(Throwing)?Continuation\\b",
    requireInFile: "request(WhenInUse|Always|TemporaryFullAccuracy\\w*)?Authorization\\b|requestAccess\\b|requestRecordPermission|requestFullAccessTo|ActivityCompat\\.requestPermissions",
    unlessInFile: "asyncAfter|scheduledTimer|Timer\\.|timeout|DispatchTime|Task\\.sleep|postDelayed|withTimeout",
    title: "Permission request waits for an answer but has no timeout or fallback path (risk of waiting forever)",
    fix: "If the permission delegate or callback never fires, the JS side waits forever and the screen hangs. Reviewers test with permissions denied and Location Services off. Settle every pending call on every path: add a timeout (resolve with the current state), return \"denied/unavailable\" at once when the service is off, and let the app continue without the permission. If every path already settles, suppress this finding with a reason that names the path.",
  },
  {
    id: "LOCATION-NO-FAILURE",
    class: "CONFIRM",
    guideline: "5.1.5 + 2.1",
    scope: ["src"],
    pattern: "\\.requestLocation\\(\\)|\\.startUpdatingLocation\\(\\)",
    unlessInFile: "didFailWithError",
    title: "Location is requested but there is no failure path (`didFailWithError`)",
    fix: "When location cannot be obtained (service off, no permission, no signal) a request without an error path never completes. Implement `locationManager(_:didFailWithError:)`, settle the pending call there and continue without location. If another path settles the request, suppress this finding with a reason.",
  },
  {
    id: "GEOLOCATION-NO-TIMEOUT",
    class: "CONFIRM",
    guideline: "5.1.5 + 2.1",
    scope: ["src"],
    pattern: "\\bnavigator\\.geolocation\\.(getCurrentPosition|watchPosition)\\(",
    unlessInFile: "timeout",
    title: "Browser geolocation requested without a timeout",
    fix: "Pass `{ timeout: 10000 }` and an error callback to `navigator.geolocation`, and continue without location on error or timeout so the spinner closes. If that is not needed, suppress this finding with a reason.",
  },
  {
    id: "REVIEW-GATING",
    class: "CONFIRM",
    guideline: "5.6.1 + Google Play In-App Review",
    scope: ["src"],
    pattern: "\\b(stars?|rating|score|puan|yildiz|selectedStars|userRating)\\w*\\s*(>=|>|===?)\\s*[345]\\b|\\b[345]\\s*(<=|<)\\s*(stars?|rating|score|puan)\\b|\\b(StarRating|RatingStars|RatePrompt|RateUs|EnjoyingApp|LikeTheApp|ReviewFunnel|PrePrompt|prePrompt)\\b",
    requireInFile: "requestReview|SKStoreReviewController|RequestReviewAction|InAppReview|in-app-review|ReviewManager|launchReviewFlow|AppRate|RateApp|capacitor-rate|native-review",
    title: "Custom rating screen before the store review prompt (review gating)",
    fix: "A custom 1-5 star screen that sends only high ratings to the store and low ones to a support form is not allowed. Call only the system review API (iOS `requestReview`, Android `ReviewManager.launchReviewFlow`) with no pre-question, at a success moment (never at launch, from a button or mid-task), at most once per version, and offer a separate, always visible \"Send feedback\" entry in Settings that is unrelated to the rating. If the star or score comparison serves another purpose, suppress this finding with a reason.",
  },
];

/** Detects generated-content (AI) features; feeds the AI-CONTENT safeguard requirement. */
export const AI_GENERATION_PATTERN = "['\"]openai['\"]|@anthropic-ai/sdk|@google/generative-ai|@google/genai|replicate\\.com|api\\.replicate|image\\.pollinations\\.ai|text\\.pollinations\\.ai|api\\.stability\\.ai|api\\.openai\\.com|generativelanguage\\.googleapis|api\\.anthropic\\.com|fal\\.ai|together\\.xyz|groq\\.com";

export type Safeguard = 'report' | 'block' | 'filter' | 'contact' | 'terms' | 'ageGate';

/** What a safeguard looks like in source or i18n files. Includes multilingual UI words. */
export const SAFEGUARDS: Record<Safeguard, string> = {
  report: "\\b(report(User|Post|Content|Message|Comment|Abuse)?|flag(Content|Post|Message)|şikayet\\w*|şikâyet\\w*|signaler|melden|denunciar|reportar)\\b",
  block: "\\b(block(User|ed|List|Account)?|unblock|mute(User)?|engelle\\w*|bloquer|blockieren|bloquear)\\b",
  filter: "\\b(profanity|badwords|bad-words|leo-profanity|obscenity|moderat\\w*|contentFilter|filterText|toxicity|perspectiveapi|safetySettings|safety_settings|HarmCategory|omni-moderation|moderations)\\b",
  contact: "mailto:|support@|contactSupport|contact(Us|_us)|bize ulaş|iletişim",
  terms: "\\b(terms(OfUse|OfService|_of_use)?|eula|EULA|kullanım koşulları|agreeToTerms|acceptTerms|community ?guidelines|topluluk kuralları)\\b",
  ageGate: "\\b(ageGate|age_gate|ageVerification|verifyAge|isAdult|isOver18|over18|confirmAge|minAge|dateOfBirth|birthDate|birthdate|doğum tarihi)\\b|18\\+|17\\+"
};

export interface FeatureDef {
  id: string;
  guideline: string;
  title: string;
  /** Source pattern, or 'ai-generation' to reuse AI_GENERATION_PATTERN. */
  pattern: string;
  requires: Safeguard[];
}

export const FEATURES: FeatureDef[] = [
  {
    id: "UGC",
    guideline: "1.2",
    title: "User-generated content (posts, comments, chat, profiles, uploads)",
    pattern: "\\b(createPost|addPost|newPost|publishPost|submitPost|addComment|postComment|createComment|sendMessage|sendChat|chatRoom|ChatRoom|messageThread|uploadImage|uploadPhoto|uploadMedia|createProfile|publicProfile|userProfile|followUser|likePost|addReview|writeReview|shareStory|createStory|postConfession|anonymousPost)\\b|collection\\(\\s*\\w+\\s*,\\s*['\"](posts|comments|messages|chats|stories|confessions|reviews)['\"]|from\\(['\"](posts|comments|messages|chats|stories|confessions)['\"]\\)",
    requires: ["report","block","filter","contact","terms"],
  },
  {
    id: "AI-CONTENT",
    guideline: "1.2 (AI content creation)",
    title: "AI content generation",
    pattern: "ai-generation",
    requires: ["filter","report"],
  },
  {
    id: "DATING-ANON",
    guideline: "1.2 + 5",
    title: "Dating, anonymous chat or matching with strangers",
    pattern: "\\b(dating|swipeRight|swipeLeft|matchmaking|findMatch|randomChat|chatWithStrangers|anonymousChat|anonChat|nearbyUsers|confession\\w*)\\b",
    requires: ["ageGate","report","block","filter","contact","terms"],
  },
];
