// Every word on the screen of Mahjong Three, and its version (design-v2_14.md,
// sections 2, 6 and 8). app.js puts them into the page with textContent, never
// as markup. The pictures' names, which a tile carries as its label, are in
// tiles.js (section 6). The data is frozen, so no code can change a word by
// mistake. Nothing is imported. screenLines, at the end, picks the lines of
// How to play and the how-tos of the menu for where the game runs
// (design-v2_6.md, section 8; task 17).

function freeze(value) {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

// The line that tells an iPhone player where the game is kept (section 8; the
// owner's "Yes, add it", 26 November 2026). It is written once: the iPhone help
// ends with it, and on an iPhone or an iPad in the browser How to play ends with
// it as a fifth line (app.js), so that the two cannot drift apart.
const homeKept = "Play from the home screen: your game is kept there, even after a week away.";

export const texts = freeze({
  name: "Mahjong Three",
  version: "1.0.0",

  // the header and the helpers
  stage: "Stage",
  menu: "Menu",
  undo: "Undo",
  setAside: "Set aside",
  shuffle: "Shuffle",

  // the label of a tile that hides its picture while it is covered (section 6)
  hiddenTile: "Hidden tile",

  // the menu (section 8)
  restart: "Restart stage",
  startOver: "Start over",
  howToPlay: "How to play",
  howToPlayLines: [
    "Tap a light tile to move it into the tray.",
    "Three the same in the tray disappear.",
    "Clear the board before the tray fills up.",
    "From stage 3 some tiles hide their picture until they are free.",
  ],
  // the fifth line of How to play on an iPhone or an iPad in the browser
  homeKept,
  homeScreen: "Add to home screen",
  homeAndroid: "Android: open the browser’s menu and tap “Add to Home screen” or “Install app”.",
  homeIphone: `iPhone: in Safari, tap the Share button, then “Add to Home Screen”. ${homeKept}`,
  sound: "Sound",
  vibration: "Vibration",
  vibrationNote: "Android",
  darkLook: "Dark look",
  // The privacy text (section 8, "The pages"): the menu's last row, since both
  // stores want it inside the app too, and word for word on privacy.html, the
  // page they link to (test/pages.test.js holds the two together).
  privacy: "Privacy",
  privacyLines: [
    "Mahjong Three keeps your game on your device: the stage you have reached, the board in play and your settings.",
    "It sends nothing to us or to anyone else. It has no accounts, no ads and no tracking.",
    "To remove what it keeps, remove the app from your phone, or clear this site’s data in your browser. For a game downloaded to a computer, see the help page.",
    "The store or website you get the game from keeps its own records, under its own privacy policy.",
    "Mahjong Three is made by Scroll End Games. Questions? Write to scrollendgames@gmail.com.",
  ],

  // the panels (section 6)
  cleared: "Stage cleared",
  clearedText: "The board is empty. Well played.",
  nextStage: "Next stage",
  trayFull: "Tray full",
  trayFullText: "No three the same fit in. A helper can make room, or try the stage again.",
  tryAgain: "Try again",
  play: "Play",
  // the question Start over opens (section 6; the owner's "Yes, build it",
  // 11 December 2026), and the word of the best in the header
  startOverAsk: "Start over?",
  startOverText: "Back to stage 1 with a fresh board. Your best stays.",
  cancel: "Cancel",
  best: "Best",
  // before the number on the tag of matches that follow one another quickly (move 23)
  run: "×",

  // the line in place of the board when it has too little room (section 6, "Board")
  turnUpright: "Turn your phone upright to play.",
  zoomOut: "Zoom out to make room for this stage.",
});

// The lines of How to play and the how-tos of the menu's "Add to home screen"
// for where the game runs (design-v2_6.md, section 8). `where` says whether it
// runs on an iPhone or an iPad (iphone), from the home screen (standalone),
// inside another site's frame (framed), or inside one of the apps (app). How to
// play is the four lines, and on an iPhone or an iPad in the browser, not
// inside a frame or the iPhone app, homeKept fifth. The how-tos are the two of
// today, the iPhone's first on an iPhone; or null inside a frame or an app,
// where adding to the home screen would add another site's page or the app has
// its own icon already, so the menu leaves the row out (decisions 23 and 27).
// The words are given, never changed.
export function screenLines(words, { iphone = false, standalone = false, framed = false, app = false } = {}) {
  const howto = iphone && !standalone && !framed && !app ? [...words.howToPlayLines, words.homeKept] : [...words.howToPlayLines];
  const home = framed || app ? null : iphone ? [words.homeIphone, words.homeAndroid] : [words.homeAndroid, words.homeIphone];
  return { howto, home };
}

// The best in the header (design-v2_14.md, section 6; the brief's rule 10):
// the highest stage cleared, which is the stage reached less 1, as "Best 25";
// or null while no stage has been cleared, when reached is 1, or when reached
// is not a whole number from 1. The word is given, never changed.
export function bestLine(words, reached) {
  return Number.isSafeInteger(reached) && reached >= 2 ? `${words.best} ${reached - 1}` : null;
}

// Whether the game runs inside the iPhone app (design-v2_14.md, sections 8 and
// 10.5), which shows it from the app's own files at mahjongthree://game/. The
// protocol alone says it: a web engine may give the origin of such an address
// as "null". There the menu leaves out the switch Vibration (app.js).
const IPHONE_APP = "mahjongthree:";
export function iphoneAppAt({ protocol = "" } = {}) {
  return protocol === IPHONE_APP;
}

// Whether the game runs inside one of its apps (design-v2_14.md, sections 8 and
// 10): the Android app, which shows it from Android's address for an app's own
// files; the iPhone app; the download files for Windows and Linux, which serve
// it themselves at port 58175 of the computer (Slatefall's files use 58174); and
// the Windows app, an installed app (standalone) on a computer, neither an
// Android phone nor an iPhone or iPad. `origin` and `protocol` are the page's
// own; nothing else is read.
const APP_ORIGINS = Object.freeze(["https://appassets.androidplatform.net", "http://127.0.0.1:58175", "http://localhost:58175"]);
export function inAppAt({ origin = "", protocol = "", computer = false, standalone = false } = {}) {
  return APP_ORIGINS.includes(origin) || iphoneAppAt({ protocol }) || (computer && standalone);
}
