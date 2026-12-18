/**
 * Detection data for store/trademarks: third-party marks, lookalike suffix rules,
 * other-platform patterns and Apple product names.
 *
 * Edit this file to add a mark; the engine does not change.
 * Names that collide with ordinary words are left out on purpose, because a false
 * alarm blocks a release. Examples: calm, uno, monopoly, zoom, notion, telegram,
 * frozen, sonic, mario, threes, stack, battleship, solitaire, sudoku, mahjong,
 * 2048, among us, two dots, township, twitch, bumble, tinder, marvel. Accent
 * folding would also make German "uber", Turkish "getir" and Czech "strava"
 * match real brands, so those are left out too. Review such names by hand.
 *
 * Matching rules (implemented in _shared/trademark-engine.ts):
 *  - `name` is matched case-insensitively, ignoring accents and the separators
 *    space, hyphen, dot and underscore. Digit and symbol substitutions inside a
 *    word ("t3tr1s") are also caught.
 *  - `patterns` are extra regex sources matched on the normalised text.
 *  - `scripts` are non-Latin spellings, matched as plain substrings.
 */

export interface Mark {
  name: string;
  owner: string;
  /** Short note on how often the rights holder enforces the mark. */
  risk?: string;
  patterns?: string[];
  scripts?: string[];
}

export interface SimilarRule {
  label: string;
  pattern: string;
  except?: string[];
}

export const MARKS: Mark[] = [
  { name: "Tetris", owner: "The Tetris Company", risk: "High: the rights holder enforces this mark often", patterns: ["t[e3]tr[i1y!][sz5x]", "tetr[ia]m+[i1]no", "tetromino"], scripts: ["テトリス", "테트리스", "тетрис", "俄罗斯方块", "俄羅斯方塊", "تتريس", "טטריס", "τέτρις", "เตตริส", "टेट्रिस"] },
  { name: "Candy Crush", owner: "King", patterns: ["candy[\\s\\-_.]*crush", "crush[\\s\\-_.]*saga"], scripts: ["キャンディークラッシュ", "캔디크러쉬"] },
  { name: "Block Blast", owner: "Hungry Studio" },
  { name: "Woodoku", owner: "Tripledot" },
  { name: "Blockudoku", owner: "EasyBrain" },
  { name: "Bejeweled", owner: "EA" },
  { name: "Zuma", owner: "EA" },
  { name: "Toon Blast", owner: "Peak" },
  { name: "Toy Blast", owner: "Peak" },
  { name: "Royal Match", owner: "Dream Games" },
  { name: "Royal Kingdom", owner: "Dream Games" },
  { name: "Homescapes", owner: "Playrix" },
  { name: "Gardenscapes", owner: "Playrix" },
  { name: "Fishdom", owner: "Playrix" },
  { name: "Wordscapes", owner: "PeopleFun" },
  { name: "Wordle", owner: "The New York Times" },
  { name: "Words with Friends", owner: "Zynga" },
  { name: "Scrabble", owner: "Hasbro / Mattel" },
  { name: "Boggle", owner: "Hasbro" },
  { name: "Yahtzee", owner: "Hasbro" },
  { name: "Jenga", owner: "Hasbro" },
  { name: "Pictionary", owner: "Mattel" },
  { name: "Connect Four", owner: "Hasbro", patterns: ["connect[\\s\\-_.]*(four|4)"] },
  { name: "Monopoly Go", owner: "Hasbro / Scopely" },
  { name: "Rubik", owner: "Spin Master", patterns: ["rubik"] },
  { name: "Lego", owner: "LEGO Group" },
  { name: "Angry Birds", owner: "Rovio" },
  { name: "Cut the Rope", owner: "ZeptoLab" },
  { name: "Fruit Ninja", owner: "Halfbrick" },
  { name: "Subway Surfers", owner: "SYBO" },
  { name: "Temple Run", owner: "Imangi" },
  { name: "Clash of Clans", owner: "Supercell" },
  { name: "Clash Royale", owner: "Supercell" },
  { name: "Brawl Stars", owner: "Supercell" },
  { name: "Hay Day", owner: "Supercell" },
  { name: "Minecraft", owner: "Mojang / Microsoft", scripts: ["マインクラフト", "마인크래프트", "майнкрафт", "我的世界"] },
  { name: "Roblox", owner: "Roblox" },
  { name: "Fortnite", owner: "Epic Games" },
  { name: "PUBG", owner: "Krafton" },
  { name: "Free Fire", owner: "Garena" },
  { name: "Pokemon", owner: "Nintendo / The Pokémon Company", patterns: ["pok[e3]mon"], scripts: ["ポケモン", "포켓몬", "покемон", "宝可梦", "寶可夢"] },
  { name: "Pac-Man", owner: "Bandai Namco", patterns: ["pac[\\s\\-_.]*man"] },
  { name: "Space Invaders", owner: "Taito" },
  { name: "Flappy Bird", owner: "dotGEARS" },
  { name: "Geometry Dash", owner: "RobTop" },
  { name: "Doodle Jump", owner: "Lima Sky" },
  { name: "Plants vs Zombies", owner: "EA / PopCap", patterns: ["plants[\\s\\-_.]*(vs\\.?|versus)[\\s\\-_.]*zombies"] },
  { name: "Hill Climb Racing", owner: "Fingersoft" },
  { name: "Helix Jump", owner: "Voodoo" },
  { name: "Slither.io", owner: "Lowtech Studios", patterns: ["slither[\\s\\-_.]*io"] },
  { name: "Agar.io", owner: "Miniclip", patterns: ["agar[\\s\\-_.]*io"] },
  { name: "Paper.io", owner: "Voodoo", patterns: ["paper[\\s\\-_.]*io"] },
  { name: "Hole.io", owner: "Voodoo", patterns: ["hole[\\s\\-_.]*io"] },
  { name: "Coin Master", owner: "Moon Active" },
  { name: "Merge Mansion", owner: "Metacore" },
  { name: "Merge Dragons", owner: "Zynga" },
  { name: "Call of Duty", owner: "Activision" },
  { name: "FIFA", owner: "FIFA" },
  { name: "EA Sports", owner: "EA" },
  { name: "Genshin", owner: "HoYoverse" },
  { name: "Mobile Legends", owner: "Moonton" },
  { name: "The Sims", owner: "EA", patterns: ["the[\\s\\-_.]*sims"] },
  { name: "Chess.com", owner: "Chess.com", patterns: ["chess[\\s\\-_.]*com"] },
  { name: "Lichess", owner: "Lichess" },
  { name: "Duolingo", owner: "Duolingo" },
  { name: "MyFitnessPal", owner: "MyFitnessPal", patterns: ["my[\\s\\-_.]*fitness[\\s\\-_.]*pal"] },
  { name: "Noom", owner: "Noom" },
  { name: "Headspace", owner: "Headspace" },
  { name: "Fitbit", owner: "Google" },
  { name: "Garmin", owner: "Garmin" },
  { name: "Peloton", owner: "Peloton" },
  { name: "WeightWatchers", owner: "WW International", patterns: ["weight[\\s\\-_.]*watchers"] },
  { name: "Flo Health", owner: "Flo Health" },
  { name: "Instagram", owner: "Meta" },
  { name: "Facebook", owner: "Meta" },
  { name: "WhatsApp", owner: "Meta", patterns: ["whats[\\s\\-_.]*app"] },
  { name: "TikTok", owner: "ByteDance", patterns: ["tik[\\s\\-_.]*tok"] },
  { name: "YouTube", owner: "Google", patterns: ["you[\\s\\-_.]*tube"] },
  { name: "Snapchat", owner: "Snap" },
  { name: "Pinterest", owner: "Pinterest" },
  { name: "LinkedIn", owner: "Microsoft" },
  { name: "Reddit", owner: "Reddit" },
  { name: "Netflix", owner: "Netflix" },
  { name: "Spotify", owner: "Spotify" },
  { name: "Shazam", owner: "Apple" },
  { name: "Canva", owner: "Canva" },
  { name: "CapCut", owner: "ByteDance" },
  { name: "ChatGPT", owner: "OpenAI", patterns: ["chat[\\s\\-_.]*gpt"] },
  { name: "OpenAI", owner: "OpenAI" },
  { name: "Google", owner: "Google" },
  { name: "Gmail", owner: "Google" },
  { name: "Airbnb", owner: "Airbnb" },
  { name: "Disney", owner: "Disney" },
  { name: "Pixar", owner: "Disney" },
  { name: "Peppa Pig", owner: "Hasbro" },
  { name: "Paw Patrol", owner: "Spin Master" },
  { name: "Cocomelon", owner: "Moonbug" },
  { name: "Baby Shark", owner: "The Pinkfong Company" },
  { name: "Barbie", owner: "Mattel" },
  { name: "Hot Wheels", owner: "Mattel" },
  { name: "Bluey", owner: "Ludo Studio / BBC" },
  { name: "Spider-Man", owner: "Marvel", patterns: ["spider[\\s\\-_.]*man"] },
  { name: "Hello Kitty", owner: "Sanrio" },
  { name: "Toca Boca", owner: "Toca Boca" },
  { name: "Sesame Street", owner: "Sesame Workshop" },
  { name: "Trendyol", owner: "Trendyol" },
  { name: "Yemeksepeti", owner: "Delivery Hero" },
  { name: "Hepsiburada", owner: "D-Market" },
];

/** Suffix and word-pair rules that catch names which imitate a known mark. */
export const SIMILAR: SimilarRule[] = [
  { label: "\"-tris\" suffix: lookalike of Tetris", pattern: "\\b[a-z]{2,}tris\\b", except: ["^matris", "^lustris", "^eqtris"] },
  { label: "\"-udoku\" suffix: lookalike of Woodoku and Blockudoku", pattern: "\\b(?!sudoku\\b)[a-z]+[uo]doku\\b" },
  { label: "\"saga\" after a candy or fruit word: lookalike of Candy Crush Saga", pattern: "\\b(candy|sweet|sugar|jelly|fruit|seker|meyve)[\\s\\-_.]*saga\\b" },
  { label: "\"-scapes\" after word, home or garden: lookalike of Homescapes, Gardenscapes and Wordscapes", pattern: "\\b(word|home|garden|kelime|bahce)[\\s\\-_.]*scapes?\\b" },
  { label: "\"-craft\" after mine or block: lookalike of Minecraft", pattern: "\\b(mine|block|blok|maden)[\\s\\-_.]*craft\\b" },
];

/** Naming another store or platform in store text (App Store 2.3.10; Google Play metadata policy). */
export const PLATFORM: Record<'ios' | 'play', { label: string; pattern: string }> = {
  ios: { label: "Another platform named in App Store text (App Store 2.3.10)", pattern: "\\bandroid\\b|google[\\s\\-_.]*play|play[\\s\\-_.]*store|galaxy[\\s\\-_.]*store|app[\\s\\-_.]*gallery" },
  play: { label: "Another platform named in Google Play text", pattern: "\\bios\\b|\\biphone\\b|\\bipad\\b|app[\\s\\-_.]*store|apple[\\s\\-_.]*watch|\\bwatchos\\b" },
};

/**
 * Apple product names (App Store 5.2.5, 2.3.7).
 * In strict fields no Apple name may appear at all. In other fields only a
 * referential use is allowed ("for iPhone", "works with Apple Watch") and the
 * spelling must be exact. Plural and possessive forms are checked in English only.
 * "Find My" is left out on purpose: the plain phrase ("find my photos") would false-alarm.
 */
export const APPLE_TERMS = {
  strictFields: ["name", "title", "subtitle", "keywords"],
  names: [
    "AirPods Max", "AirPods Pro", "AirPods", "AirTag", "AirDrop", "AirPlay", "Apple Vision Pro", "Apple Watch", "Apple TV", "Apple Pencil", "Apple Music", "Apple Pay", "Apple Wallet", "App Store", "FaceTime", "HomePod", "iCloud", "iPad Air", "iPad mini", "iPad Pro", "iPad", "iPhone Air", "iPhone", "iPod touch", "iMac", "Mac mini", "Mac Pro", "Mac Studio", "MacBook Air", "MacBook Pro", "MacBook", "Mac", "Siri", "iPadOS", "macOS", "tvOS", "visionOS", "watchOS"
  ],
};
