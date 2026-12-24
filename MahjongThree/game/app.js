// The screen of Mahjong Three (design-v1_5.md, section 6): it draws the state
// of the game, passes taps to the rules, moves the tiles, and keeps what the
// player chose. The rules live in core.js; this file only shows them.
//
// So far (tasks 07 to 11b): the header with its line, the board, the aside
// row, the tray and the three helpers; the panels "Stage cleared" and "Tray
// full"; the menu with Restart stage, the two helps, the switches Sound,
// Vibration and Dark look, and the version; at the first start How to play
// with the first-tap ring; saving on the phone (store.js), so that a reload
// or a closed browser brings everything back; the moves of section 6, each
// with its time from style.css; the sounds and the short vibrations of
// section 9 at their moments, made by sound.js and never waited for; the
// fourteen pictures drawn once as bitmaps, in the look on screen and at the
// size of a tile, which every tile of their kind shows (section 7); and the
// worker sw.js, registered at the end, which keeps the game for playing
// without internet. Since task 13e (design-v2_2.md, sections 6 and 8): a page
// takes over what another page of the game has kept (takeOver), and a touch
// that lands too soon on a screen that has just changed under the finger takes
// no tile (heldBack, in core.js). Since task 28 (design-v2_14.md, sections 6
// and 8): the menu's Start over, which asks first and then deals stage 1 with
// the stage reached kept, and the best in the header (bestLine, texts.js).
// Since task 31 the menu's last row, Privacy, and the iPhone app known by its
// address (iphoneAppAt, texts.js).
//
// Each tile is one <button>, made once per deal and kept by its id. It is
// only ever moved with its transform: nothing is drawn again from scratch.
// The state changes at once on every tap and is drawn at once; a movement
// only shows the way to it, so a second tap during a movement counts at once.

import { ART, CLASSES, HUES as LIT, TILE, bitmapSize, tileSvg } from "./bitmaps.js";
import {
  CALM,
  GAP,
  TRAY_SIZE,
  cellFor,
  covers,
  deal,
  extentOf,
  fitsStage,
  freeTiles,
  heldBack,
  isHidden,
  makeRandom,
  newGame,
  originOf,
  setAside,
  shuffle,
  slotsFromBlocks,
  tap,
  undo,
} from "./core.js";
import { buzz, setSwitches, sfx, wake } from "./sound.js";
import { stageFor } from "./stages.js";
import { KEY, load, save } from "./store.js";
import { bestLine, inAppAt, iphoneAppAt, screenLines, texts } from "./texts.js";
import { tiles } from "./tiles.js";

// Sizes of section 6, in CSS pixels. The cell of the board is core.js's cellFor.
const PLACE_GAPS = 12; // the six gaps of 2 px between the tray's places
const ASIDE_IN = 6; // the first set-aside place, in from the outline's left and top
const ASIDE_GAP = 10; // between two set-aside places
const RING_OUT = 6; // the first-tap ring lies this far out from its tile's face

// The moves of section 6: their shapes here, their times in style.css (ms()).
const ARC = 46; // px: a flight to the tray arcs this far above its higher end (move 2)
const ARC_LOW = 26; // px: the arc of Undo and of Set aside (moves 9 and 10)
const LEAN = 7; // degrees a flying tile leans toward where it goes
const GROW = 0.12; // how much larger a flying tile is halfway
const DROP = 30; // px: a dealt tile drops into its place from this far above (move 1)
const SNAP = 1.08; // three the same snap together this much larger (move 5) ...
const SNAP_UP = 5; // ... and this many px above the middle one's place
const BURST = 1.32; // then they burst, growing to this ...
const BURST_UP = 12; // ... and rising to this many px above the middle place
const CLIMB = 2600; // ms: a match this soon after the one before climbs a step (section 9)
const KNOCK = 2.5; // px: the tray tiles beside a landing one give way this far, and come back
const RING_FROM = 0.5; // the ring of light behind three the same opens from this share of a tile ...
const RING_TO = 2.1; // ... to this
const TAG_UP = 46; // px: the tag of a run of matches rises this far above the tray
const CONFETTI = 18; // pieces from three the same, 4 more for each step up to step 4 (move 6)
const CONFETTI_MORE = 320; // ms: each piece flies up to this much longer, at random
const RAIN = 70; // pieces that rain down when a stage is cleared (move 14)
const RAIN_FALL = 380; // px a piece has fallen halfway
const RAIN_BELOW = 40; // px below the column where a piece ends
const RAIN_MORE = 900; // ms: each piece falls up to this much longer, at random

const WOBBLE = [0, -1.4, 1.1, -0.6, 0].map((d) => ({ transform: `rotate(${d}deg)` })); // move 12
const TRAY_SHAKE = [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })); // move 13
const SAYS_NO = [0, -2.5, 2.5, -1.5, 0].map((x) => ({ transform: `translateX(${x}px)` })); // move 8

// Each picture's colour and second colour (section 7, the table of kinds),
// which its confetti takes; a picture without a second colour gives gold.
const HUES = [
  ["green"], ["yellow"], ["black", "yellow"], ["blue"], ["red", "yellow"], ["yellow"], ["red", "yellow"],
  ["black", "green"], ["blue"], ["yellow"], ["blue", "yellow"], ["black"], ["red", "yellow"], ["green"],
];
const LIGHTER = new Set(["red", "blue", "yellow", "green"]); // hues with a lighter confetti (black has none)
const RAIN_HUES = ["red", "blue", "yellow", "green", "gold", "face"];
const RAIN_LIGHTER = new Set(["red", "blue", "green"]);

const root = document.documentElement;
const rootStyle = getComputedStyle(root);
const byId = (id) => document.getElementById(id);
const column = byId("game");
const layer = byId("tiles");
const fx = byId("fx");
const boardEl = byId("board");
const guideEl = byId("asideGuide");
const trayEl = byId("tray");
const slotEls = Array.from(trayEl.querySelectorAll(".slot"));
const lineFill = byId("lineFill");
const stageTitle = byId("stageTitle");
const bestEl = byId("best");
const helperEls = { undo: byId("hUndo"), aside: byId("hAside"), shuffle: byId("hShuffle") };
const ringEl = byId("ring");
const scrim = byId("scrim");
const menuBtn = byId("menuBtn");
const menuEl = byId("menu");
const panels = { howto: byId("howtoPanel"), ask: byId("askPanel"), won: byId("wonPanel"), lost: byId("lostPanel"), room: byId("roomPanel") };
const starEls = Array.from(panels.won.querySelectorAll(".stars svg"));
const lostUndo = byId("pUndo");
const lostAside = byId("pAside");
const switches = { sound: byId("swSound"), vibration: byId("swVibration"), dark: byId("swDark") };
const themeTags = Array.from(document.querySelectorAll('meta[name="theme-color"]'));
// a phone or a tablet held sideways: wider than high, with a touch screen as its pointer
const sidewaysQuery = window.matchMedia("(orientation: landscape) and (pointer: coarse)");

// The tiles, drawn once as bitmaps (section 7, "Drawn once, as bitmaps"), each
// whole: its face, its edge, its soft shadow and its picture, and the back
// that hidden tiles show. What the browser draws itself it draws again
// whenever a move changes the part of the board it lies in; a bitmap is drawn
// once, and after that the browser only copies it. A run
// makes the fifteen drawings in the look on screen and at the size of a
// tile: first as SVG images, then, while the game goes on, as bitmaps; the
// newest run wins, and a tile takes a new image once it has loaded, so that
// nothing flashes. The pictures are our own and ship with the game
// (test/tiles.test.js proves that they hold no script, handler, link or
// style); bitmaps.js writes in the colours of the variables of style.css and
// the filter of index.html. Nothing from a save, the address or the player
// goes into them, and no picture goes into the page as markup: its SVG text
// becomes an image. A run writes nothing to the console (section 1, point 7):
// when its bitmaps cannot be made it is dropped and the tiles keep what they
// show, and SVG images that cannot be loaded are shown all the same, so that
// the tiles keep to the look on screen (drawBitmaps).
const GIVE_BACK = 5000; // ms: an object URL that no tile can be given any more is given back this much later
const BACK = tiles.length; // the back of a hidden tile, drawn after the fourteen kinds
const pictureUrls = { svg: null, bitmap: null }; // kind -> object URL: its SVG image, and its bitmap once ready
let pictureRun = 0; // the newest run
let pictureSize = 0; // the size the newest run draws at: sizeNow()
let lookChanged = false; // the look changed: the bitmaps go once the newest run's SVG images have loaded

// The phone's storage. Asking for it can itself throw, in a browser that
// blocks storage; then nothing is kept, and the game still plays.
function phoneStorage() {
  try {
    return window.localStorage;
  } catch (error) {
    return null;
  }
}
const storage = phoneStorage();

// What the phone kept (section 8): store.js gives each field its default when
// it is missing or of the wrong kind, and a game only when the rules could
// have made it.
const saved = load(storage);

// What the player has reached and chosen. The look comes from <html>: the
// inline script in index.html set it from the same saved field before the
// page was drawn (section 7), so the switch shows the look on screen.
let reached = saved.reached; // the highest stage reached
let look = ["light", "dark"].includes(root.getAttribute("data-look")) ? root.getAttribute("data-look") : null; // null: none chosen, so light
let sound = saved.sound;
let vibration = saved.vibration;
setSwitches(sound, vibration); // sound.js follows both switches from the start (section 9)

// The game and what is open on the screen.
let game = null; // the state of the game, as core.js makes it
let extent = null; // the stage's slots: their smallest and largest x, y and z, and how many
let geom = null; // where everything lies in the column, from measure()
let measured = 0; // how often the column was measured: a flight that outlives a new size lands at its new place at once
let menuOpen = false;
let howtoOpen = false; // How to play at the first start
let askOpen = false; // the question "Start over?", opened from the menu; never kept
let endHeld = false; // an end panel whose wait ended while the question was open: it rises once Cancel closes the question
let endOpen = null; // "won" or "lost" once its end panel has opened, after the wait of moves 13 and 14
let cramped = null; // "turn" or "zoom" while the room line shows in place of the board (section 6, "Board"), else null
let ringId = null; // the tile the first-tap ring shows, or null
let overlaid = false; // whether a panel or the menu was open when the overlays were last drawn
let calmUntil = 0; // performance.now() until which the board takes no touch: CALM after a panel or the menu has closed
let took = null; // the last touch on the board that took a tile, { x, y, at }, or null
let warned = false; // move 12 has fired for the tray as it is now
let step = 0; // the climbing chime's step (section 9): it grows the confetti of move 6
let lastMatch = -Infinity; // performance.now() when the last three the same landed
const els = new Map(); // tile id -> its <button>
const placed = new Map(); // tile id -> the place it was last given: x, y, s, z and its transform
const groups = []; // three the same, from the tap that made them until they have burst (moves 2 to 5)
const traySlotOf = new Map(); // tile id -> the tray place it was last drawn at
const flipping = new Map(); // tile id -> its <button>, while Shuffle has not swapped its picture yet
const turning = new Map(); // tile id -> its <button>, while a hidden tile turns over and has not taken its new side yet
const running = new WeakMap(); // element -> the Web Animations it runs itself (a deal, a flight, a snap)
const sliding = new WeakMap(); // element -> performance.now() until which it may still slide to its place (move 3)
const settling = new Set(); // elements that have just landed and get their class "move" back two frames on
const stirring = new WeakMap(); // a tile's body -> the one move it makes now (a squash, a swell, a wobble)
const times = new Map(); // the times of the moves, by their name in style.css, each read once (ms)

const newSeed = () => Date.now() % 2147483647;

// ---------- words ----------

// A word from texts.js. A key it does not hold is a mistake in the code, so it
// stops here with a message in the console instead of showing "undefined".
function word(key) {
  const text = texts[key];
  if (typeof text !== "string") throw new Error(`texts.js holds no word "${key}"`);
  return text;
}

function fillLines(list, lines) {
  list.textContent = "";
  lines.forEach((line) => {
    const item = document.createElement("li");
    item.textContent = line;
    list.appendChild(item);
  });
}

// iPhones and iPads; an iPad says it is a Mac, but it has touch.
function onIphone() {
  const agent = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
}

// Inside another site's frame, as itch.io shows the game (section 8): the
// page's window is not the top one. The other site is only compared, never
// read; a browser that refuses the question counts as no frame.
function inFrame() {
  try {
    return window.self !== window.top;
  } catch (error) {
    return false;
  }
}

// Inside one of the apps (section 10): the Android app and the download files
// for Windows and Linux, known by the page's own origin; the iPhone app, by its
// protocol; the Windows app, an installed app on a computer, neither an Android
// phone nor an iPhone or iPad (inAppAt, texts.js).
function inApp() {
  const computer = !/Android/i.test(navigator.userAgent) && !onIphone();
  return inAppAt({ origin: location.origin, protocol: location.protocol, computer, standalone: window.matchMedia("(display-mode: standalone)").matches });
}

// Puts every word into the page, once, with textContent.
function fillWords() {
  document.querySelectorAll("[data-text]").forEach((el) => {
    el.textContent = word(el.dataset.text);
  });
  document.querySelectorAll("[data-label]").forEach((el) => {
    el.setAttribute("aria-label", word(el.dataset.label));
  });
  // How to play, at the first start and in the menu: four lines, and on an
  // iPhone or an iPad in the browser a fifth that says the game is kept on the
  // home screen (section 8). Safari deletes a site's saved data after a week of
  // Safari use without a visit, while the copy on the home screen, the only
  // place where navigator.standalone is true, keeps its own. Inside another
  // site's frame that fifth line is left out, and inside a frame or an app the
  // menu's "Add to home screen" and its how-tos too (screenLines, texts.js).
  const lines = screenLines(texts, { iphone: onIphone(), standalone: navigator.standalone === true, framed: inFrame(), app: inApp() });
  fillLines(byId("howtoLines"), lines.howto);
  fillLines(byId("howtoPanelLines"), lines.howto);
  // The help that fits the phone comes first (section 8); where it has no
  // place, the row and its list are hidden.
  if (lines.home) fillLines(byId("homeLines"), lines.home);
  else {
    byId("mHome").hidden = true;
    byId("homeLines").hidden = true;
  }
  // At the very start that brings an update, the page can still be the older
  // version's: 0.5.0's has no row Privacy (section 8, "Playing without internet").
  if (byId("privacyLines")) fillLines(byId("privacyLines"), texts.privacyLines);
  // Inside the iPhone app the switch Vibration would do nothing: no row (section 8).
  if (iphoneAppAt({ protocol: location.protocol })) switches.vibration.hidden = true;
  byId("version").textContent = `${word("name")} ${word("version")}`;
}

// ---------- the board ----------

// Measures the column the phone gives (section 6, "Board"): the cell, the
// face, the lift, where the stage starts so that it lies centred in the
// board, and the places of the tray and the aside row. All of it is in the
// tile layer's own pixels, since the tiles lie in that layer. A wobble or a
// shake of the tray (moves 12 and 13) stops first, so its places are measured
// where they rest.
function measure() {
  halt(trayEl);
  // A small tile is --most wide: 44 px, or 50 on a tall screen (style.css). The
  // tray's seven places are as wide, or narrower where seven do not fit in the
  // tray, on a narrow or zoomed page (section 6, "Tray").
  const small = parseFloat(rootStyle.getPropertyValue("--most")) || 44;
  const place = Math.min(small, Math.floor((trayEl.clientWidth - PLACE_GAPS) / TRAY_SIZE));
  column.style.setProperty("--place", `${place}px`);
  const origin = layer.getBoundingClientRect();
  const board = boardEl.getBoundingClientRect();
  const guide = guideEl.getBoundingClientRect();

  // The cell, a whole number of pixels, so that a face and its picture are a
  // whole number of pixels too: the cell the room gives wherever the stage
  // fits at it, else the largest at which it fits, never under 22 px. Held
  // sideways on a phone, a stage that does not fit at the cell the room gives
  // waits under the line "Turn your phone upright to play."; upright, a stage
  // that does not fit even at 22 px waits under "Zoom out to make room for
  // this stage." (section 6, "Board").
  const fit = cellFor(extent, board.width, board.height);
  cramped = sidewaysQuery.matches && fit.cell !== fit.room ? "turn" : fit.cell === 0 ? "zoom" : null;
  const cell = cramped ? fit.room : fit.cell;
  const face = cell - GAP;
  const lift = cell / 8;
  const { x0, y0 } = originOf(extent, board.width, board.height, cell);

  measured += 1;
  geom = {
    width: board.width,
    height: board.height,
    cell,
    face,
    lift,
    place,
    small,
    x0: board.left - origin.left + x0,
    y0: board.top - origin.top + y0,
    tray: slotEls.map((slot) => {
      const r = slot.getBoundingClientRect();
      return { x: r.left - origin.left, y: r.top - origin.top };
    }),
    aside: [0, 1, 2].map((j) => ({
      x: guide.left - origin.left + ASIDE_IN + (small + ASIDE_GAP) * j,
      y: guide.top - origin.top + ASIDE_IN,
    })),
    middle: { x: board.left - origin.left + board.width / 2, y: board.top - origin.top + board.height / 2 },
  };
  column.style.setProperty("--cell", `${cell}px`);
  column.style.setProperty("--tile", `${face}px`);
  // The pictures are drawn at the size of a tile, or of a tile set aside
  // where the face is smaller: the first measure, a new size or a new number
  // of device pixels per CSS pixel makes them (again).
  if (sizeNow() !== pictureSize) makePictures(false);
}

// A tile's place: where its top left lies, its scale, and its z-index in the
// tile layer (a higher layer lies above; within a layer a lower row lies above
// the row behind it).
function boardPlace(tile) {
  return {
    x: geom.x0 + (tile.x / 2) * geom.cell + 1,
    y: geom.y0 + (tile.y / 2) * geom.cell + 1 - tile.z * geom.lift,
    s: 1,
    z: 10 + tile.z * 100 + tile.y * 2,
  };
}
function trayPlace(i) {
  return { x: geom.tray[i].x, y: geom.tray[i].y, s: geom.place / geom.face, z: 1000 + i };
}
function asidePlace(j) {
  return { x: geom.aside[j].x, y: geom.aside[j].y, s: geom.small / geom.face, z: 900 + j };
}

const round = (n, places) => Math.round(n * 10 ** places) / 10 ** places;
const px = (n) => `${round(n, 2)}px`;
const transformOf = (p) => `translate(${px(p.x)}, ${px(p.y)}) scale(${round(p.s, 4)})`;

// The same place, grown k times around the face's centre and raised by up px.
function around(p, k, up) {
  const half = (geom.face * p.s) / 2;
  return { x: p.x + half * (1 - k), y: p.y + half * (1 - k) - up, s: p.s * k };
}

// Puts an element at a place; with the class "move" it slides there, and one
// that has only just landed gets that class back first, so that it slides too.
function slideTo(el, transform) {
  if (settling.delete(el)) {
    void el.offsetWidth; // its landing place is drawn before "move" comes back
    el.classList.add("move");
  }
  el.style.transform = transform;
  if (el.isConnected && el.classList.contains("move")) sliding.set(el, performance.now() + ms("--t-slide") + 50);
}

// Gives a tile its place, if that changed: only its transform and z-index.
// With the class "move" it slides there (move 3); a tile in flight keeps its
// z-index until it lands.
function setPlace(el, id, p) {
  const transform = transformOf(p);
  const last = placed.get(id);
  if (last && last.transform === transform && last.z === p.z) return;
  if (!last || last.transform !== transform) slideTo(el, transform);
  if (!el.classList.contains("fly")) el.style.zIndex = String(p.z);
  placed.set(id, { x: p.x, y: p.y, s: p.s, z: p.z, transform });
}

// One tile: a button holding its body; setKind puts the picture in.
function makeTile(tile) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "tile move";
  el.dataset.id = String(tile.id);
  const body = document.createElement("span");
  body.className = "body";
  el.appendChild(body);
  els.set(tile.id, el);
  return el;
}
const bodyOf = (el) => el.firstChild;

// A tile's label: "Hidden tile" while it shows its back, else its picture's
// name (section 6, "Hidden tiles").
function setLabel(el) {
  if (el.dataset.kind === undefined) return;
  el.setAttribute("aria-label", el.classList.contains("hidden") ? word("hiddenTile") : tiles[Number(el.dataset.kind)].name);
}

// Shows a tile's back, or its picture: with the class "hidden" (never the
// attribute, which style.css turns into display: none) its image is the back's,
// and the label follows.
function setBack(el, back) {
  if (el.classList.contains("hidden") === back) return;
  el.classList.toggle("hidden", back);
  setLabel(el);
  showSide(el);
}

// A tile's image takes the drawing of the side it shows, once there is one.
function showSide(el) {
  const img = bodyOf(el).firstChild;
  const src = img ? pictureSrc(el.classList.contains("hidden") ? BACK : Number(el.dataset.kind)) : "";
  if (src && img.getAttribute("src") !== src) img.src = src;
}

// Whether the tile with this id shows its back as the game stands now: it lies
// covered on the board, and it is one the stage hides (section 4).
function wantsBack(id) {
  const tile = game.board.find((t) => t.id === id);
  if (!tile || !game.board.some((other) => covers(other, tile))) return false;
  return isHidden(game.seed, id, stageFor(game.stage).hidden);
}

// Puts a tile's picture into its body and its name into its label, when they
// changed: a new tile, or a tile whose picture Shuffle swapped. The tile is
// drawn by one image, which reaches past the face for its edge and its shadow
// and takes no taps (style.css); alt is empty, since the label names the
// picture, and "sync" decoding keeps the browser from showing the tile bare
// while it decodes one. While the tile shows its back, the label stays "Hidden
// tile" and the image is the back's.
function setKind(el, kind) {
  if (el.dataset.kind === String(kind)) return;
  el.dataset.kind = String(kind);
  setLabel(el);
  const body = bodyOf(el);
  if (!body.firstChild) {
    const img = document.createElement("img");
    img.className = "pic";
    img.alt = "";
    img.draggable = false;
    img.decoding = "sync";
    body.appendChild(img);
  }
  showSide(el);
}

// ---------- the pictures (section 7, "Drawn once, as bitmaps") ----------

// Where a drawing lies around its face, for style.css.
column.style.setProperty("--art-left", `${-ART.left * 100}%`);
column.style.setProperty("--art-top", `${-ART.top * 100}%`);
column.style.setProperty("--art-size", `${ART.size * 100}%`);

const pixelRatio = () => (window.devicePixelRatio > 0 ? window.devicePixelRatio : 1);

// What a tile of this kind shows now: the bitmap of its kind, or its SVG image
// while the bitmaps are not ready.
function pictureSrc(kind) {
  const urls = pictureUrls.bitmap || pictureUrls.svg;
  return urls ? urls[kind] : "";
}

// Every tile's image takes what its side shows now; three the same on their
// way out too, and a tile that Shuffle has not flipped yet keeps its kind.
function showPictures() {
  layer.querySelectorAll(".tile").forEach(showSide);
}

// Object URLs that no tile can be given any more go back to the browser a
// moment later, so that old pictures do not stay in memory.
function giveBack(urls) {
  if (urls) setTimeout(() => urls.forEach((url) => URL.revokeObjectURL(url)), GIVE_BACK);
}

// A run: at the first measure(), when the look changes (relook is true), and
// when measure() finds a new size. It reads the colours from the variables of
// style.css and the filter from index.html and makes the fifteen SVG images
// now. At the first run no tile shows a picture yet, so the tiles take them
// at once; the rest is done while the game goes on (drawBitmaps).
// The face the tiles are drawn for: the face, or a small tile's where the face
// is smaller, so that a tile set aside or in the tray stays sharp (section 7);
// and the size of a drawing, which reaches past the face (ART, bitmaps.js).
const drawnAt = () => Math.max(geom.face, geom.small);
const sizeNow = () => bitmapSize(drawnAt() * ART.size, pixelRatio());

function makePictures(relook) {
  const run = (pictureRun += 1);
  if (relook) lookChanged = true;
  let svg;
  let size;
  try {
    size = sizeNow();
    pictureSize = size;
    const colours = {};
    [CLASSES, LIT, TILE].forEach((table) => Object.values(table).forEach((name) => {
      colours[name] = rootStyle.getPropertyValue(name).trim();
    }));
    const filter = byId("paper").outerHTML;
    const sources = [...tiles.map((picture) => picture.svg), null].map((svgText) => tileSvg(svgText, colours, filter, size)); // the back last
    svg = sources.map((source) => URL.createObjectURL(new Blob([source], { type: "image/svg+xml" })));
  } catch (error) {
    return; // dropped: the tiles keep what they show
  }
  if (!pictureUrls.svg) pictureUrls.svg = svg;
  drawBitmaps(run, svg, size).catch(() => {});
}

// Loads images from object URLs, all at the same time; gives them once every
// one of them can be shown.
async function loadAll(urls) {
  const images = urls.map((url) => {
    const image = new Image();
    image.src = url;
    return image;
  });
  await Promise.all(images.map((image) => image.decode()));
  return images;
}

// The rest of a run, while the game goes on. A tile takes a new image only
// once that image has loaded, so that no tile shows its face without its
// picture for a moment (the brief: nothing flashes). First the SVG images:
// after a change of the look they take the place of the old look's bitmaps;
// when only the size changed, the tiles keep their bitmaps. Then each SVG
// image is drawn into a canvas of its size in a task of its own, so that no
// task of the page is long and a tap never waits, and each canvas is kept as
// a PNG while the next is drawn, since the browser makes a PNG only in its
// spare time, and on a page that has none it waits up to a second. The canvas
// is one the browser keeps in memory ("willReadFrequently"): one kept on the
// graphics card makes the page wait, up to 0.1 s for each picture, for the
// card to hand its pixels back while it is busy drawing the board. When all
// fifteen bitmaps have loaded, every tile's image takes the bitmap of its
// side. A run that a newer one overtakes is dropped. If the SVG images cannot
// be loaded, the tiles take them all the same, so that they show the look on
// screen, but no bitmaps are drawn from them; if the bitmaps cannot be drawn,
// kept or loaded, the run is dropped and the tiles keep what they show.
async function drawBitmaps(run, svg, size) {
  let images = null;
  try {
    images = await loadAll(svg);
  } catch (error) {
    // the tiles take the SVG images all the same, below; no bitmaps
  }
  if (run !== pictureRun) {
    if (pictureUrls.svg !== svg) giveBack(svg);
    return;
  }
  if (pictureUrls.svg !== svg) {
    giveBack(pictureUrls.svg);
    pictureUrls.svg = svg;
  }
  if (lookChanged) {
    lookChanged = false;
    giveBack(pictureUrls.bitmap);
    pictureUrls.bitmap = null;
  }
  if (!pictureUrls.bitmap) showPictures();
  if (images) layer.classList.add("drawn"); // the plain faces that stood in for the drawings go (style.css)
  if (!images) return;
  const kept = [];
  try {
    for (const image of images) {
      await new Promise((done) => setTimeout(done)); // each picture in a task of its own
      if (run !== pictureRun) return;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      canvas.getContext("2d", { willReadFrequently: true }).drawImage(image, 0, 0, size, size);
      kept.push(new Promise((done) => canvas.toBlob(done, "image/png")).catch(() => null));
    }
  } catch (error) {
    return;
  }
  const pngs = await Promise.all(kept);
  if (run !== pictureRun || pngs.some((png) => !png)) return;
  const bitmap = pngs.map((png) => URL.createObjectURL(png));
  let loaded = null;
  try {
    loaded = await loadAll(bitmap);
  } catch (error) {
    // dropped below
  }
  if (!loaded || run !== pictureRun) {
    giveBack(bitmap);
    return;
  }
  giveBack(pictureUrls.bitmap);
  pictureUrls.bitmap = bitmap;
  showPictures();
}

// ---------- the tray's places ----------

// Where a tapped tile goes in the tray, by the rule of tap (core.js, section
// 3): right after the last tile of its kind, or at the end.
function landingIndex(tray, kind) {
  for (let i = tray.length - 1; i >= 0; i -= 1) {
    if (tray[i].kind === kind) return i + 1;
  }
  return tray.length;
}

// The places of the tray's tiles, in order: the tray's seven, less those that
// three the same still hold, since the tray closes up only after they have
// burst (move 5). A three gives up its places, and bursts where it is, above
// the others, when too few places are left (the oldest first), when it would
// lie between two tiles of one picture (they sit side by side), or when a
// tile would have to cross it to reach its new place; the tray then closes
// up at once, as on looks-v1_2.html.
function traySlots(tray) {
  for (;;) {
    const holding = groups.filter((group) => group.holding);
    const held = new Set();
    holding.forEach((group) => group.slots.forEach((slot) => held.add(slot)));
    const free = slotEls.map((slot, i) => i).filter((i) => !held.has(i));
    let release = free.length < tray.length ? holding[0] : null;
    for (let g = 0; g < holding.length && !release; g += 1) {
      const lo = Math.min(...holding[g].slots);
      const hi = Math.max(...holding[g].slots);
      const across = (a, b) => (a < lo && b > hi) || (a > hi && b < lo);
      for (let i = 0; i < tray.length && !release; i += 1) {
        const was = traySlotOf.get(tray[i].id);
        if (was !== undefined && across(was, free[i])) release = holding[g];
        if (i > 0 && tray[i].kind === tray[i - 1].kind && across(free[i - 1], free[i])) release = holding[g];
      }
    }
    if (!release) return free.slice(0, tray.length);
    release.holding = false;
    release.els.forEach((el) => {
      if (!el.classList.contains("fly")) el.style.zIndex = "2500";
    });
  }
}

// ---------- the helpers ----------

// Whether each helper can act now: it has a use left and something to do,
// as core.js decides it (section 6, "Helpers").
const canUndo = () => game.helpers.undo >= 1 && game.last !== null && game.status !== "won";
const canAside = () => game.helpers.aside >= 1 && game.tray.length > 0 && game.status !== "won";
const canShuffle = () =>
  game.helpers.shuffle >= 1 && game.status === "playing" && new Set(game.board.map((tile) => tile.kind)).size >= 2;

// A helper shows its uses left, and is switched off when it cannot act.
// Only what changed is written, since every write makes the browser lay the
// button out again.
function setHelper(button, uses, canAct) {
  if (button.disabled !== !canAct) button.disabled = !canAct;
  if (button.disabled) button.classList.remove("press");
  const badge = button.lastElementChild;
  if (badge.textContent !== String(uses)) badge.textContent = String(uses);
}

// ---------- drawing ----------

// Shows the state: every tile whose place changed gets its new transform at
// once (and slides there), a tile that came back with Undo gets a new
// element, covered tiles get their veil (it fades, through style.css), and the
// title, the line, the helpers and the aside outline follow. Tiles that left
// with three the same are no longer drawn here: they burst on their own.
// A covered tile that the stage hides shows its back (section 6, "Hidden
// tiles"): a new tile shows its side at once, so a deal or a game brought
// back is simply drawn with its backs; a tile that a tap freed, or that Undo
// covered again, turns over, unless a flip is already under way, which gives
// it its side at the turn. Shuffle covers and frees nothing, so a hidden tile
// keeps showing its back through it.
function draw() {
  const free = new Set(freeTiles(game.board).map((tile) => tile.id));
  const share = stageFor(game.stage).hidden;
  const slots = traySlots(game.tray);
  // Move 12 fires again only after the count has changed: a tray that no
  // longer holds 6, even for a moment between two checks, arms it again.
  if (!(game.status === "playing" && game.tray.length === TRAY_SIZE - 1)) warned = false;
  const where = new Map(); // id -> { tile, place, covered }
  game.board.forEach((tile) => where.set(tile.id, { tile, place: boardPlace(tile), covered: !free.has(tile.id) }));
  traySlotOf.clear();
  game.tray.forEach((tile, i) => {
    where.set(tile.id, { tile, place: trayPlace(slots[i]), covered: false });
    traySlotOf.set(tile.id, slots[i]);
  });
  game.aside.forEach((tile, j) => where.set(tile.id, { tile, place: asidePlace(j), covered: false }));

  els.forEach((el, id) => {
    if (where.has(id)) return;
    halt(el);
    el.remove();
    els.delete(id);
    placed.delete(id);
  });

  where.forEach(({ tile, place, covered }, id) => {
    const known = els.get(id);
    const el = known || makeTile(tile);
    if (!flipping.has(id)) setKind(el, tile.kind);
    setPlace(el, id, place);
    if (!known || el.classList.contains("covered") !== covered) {
      el.classList.toggle("covered", covered);
      el.setAttribute("aria-disabled", covered ? "true" : "false");
    }
    const back = covered && isHidden(game.seed, id, share);
    if (!known) setBack(el, back);
    else if (el.classList.contains("hidden") !== back && !flipping.has(id) && !turning.has(id)) turnOver(el, id);
    // A new tile goes into the page only now, with its place, veil and side
    // set, so it neither slides nor fades in, and a hidden one never shows
    // its picture.
    if (!known) layer.appendChild(el);
  });

  const title = `${word("stage")} ${game.stage}`;
  if (stageTitle.textContent !== title) stageTitle.textContent = title;
  drawBest();
  lineFill.style.transform = `scaleX(${(extent.count - game.board.length) / extent.count})`;
  guideEl.classList.toggle("on", game.aside.length > 0);
  setHelper(helperEls.undo, game.helpers.undo, canUndo());
  setHelper(helperEls.aside, game.helpers.aside, canAside());
  setHelper(helperEls.shuffle, game.helpers.shuffle, canShuffle());
}

// The first-tap ring, around its tile while it shows.
function drawRing() {
  const tile = ringId === null ? undefined : game.board.find((t) => t.id === ringId);
  ringEl.hidden = !tile;
  if (!tile) return;
  const p = boardPlace(tile);
  ringEl.style.left = `${round(p.x - RING_OUT, 2)}px`;
  ringEl.style.top = `${round(p.y - RING_OUT, 2)}px`;
}

// The panel that shows: the room line, else How to play at the first start,
// else the question "Start over?", else "Stage cleared" or "Tray full" once
// it has opened after its wait, else none. An end panel whose wait ends while
// the question is open opens once the question is closed.
function openPanel() {
  if (cramped) return "room";
  if (howtoOpen) return "howto";
  if (askOpen) return "ask";
  return endOpen;
}

// The panels, the menu and the dimming. An end panel closes as soon as the
// stage is no longer won or lost (Undo, Set aside, a new deal), and while a
// panel is open, the menu is shut.
function drawOverlays() {
  if (endOpen && game.status !== endOpen) endOpen = null;
  const panel = openPanel();
  if (panel) menuOpen = false;
  Object.keys(panels).forEach((name) => {
    panels[name].hidden = panel !== name;
  });
  if (panel === "lost") {
    lostUndo.hidden = !canUndo();
    lostAside.hidden = !canAside();
    byId("pRetry").classList.toggle("main", lostUndo.hidden && lostAside.hidden); // the green button is the best way on
  }
  if (cramped) byId("roomLine").textContent = word(cramped === "turn" ? "turnUpright" : "zoomOut");
  column.classList.toggle("cramped", cramped !== null);
  // A touch that lands too soon (section 6, "Touch"): once a panel or the
  // menu has closed, the board takes no touch for CALM, so the second touch of
  // a double tap on its button or on the dimming takes no tile under it.
  const shown = menuOpen || panel !== null;
  if (overlaid && !shown) calmUntil = performance.now() + CALM;
  overlaid = shown;
  menuEl.hidden = !menuOpen;
  menuBtn.setAttribute("aria-expanded", menuOpen ? "true" : "false");
  scrim.classList.toggle("on", menuOpen || panel !== null);
}

// The best in the header (section 6): the highest stage cleared, the stage
// reached less 1, or hidden while no stage has been cleared.
function drawBest() {
  const line = bestLine(texts, reached);
  bestEl.hidden = line === null;
  if (line !== null && bestEl.textContent !== line) bestEl.textContent = line;
}

// The look on screen: the one chosen, or else the light look, also on a phone
// in dark mode (design-v2_9.md, section 7).
const lookOnScreen = () => look || "light";

function drawSwitches() {
  switches.sound.setAttribute("aria-checked", String(sound));
  switches.vibration.setAttribute("aria-checked", String(vibration));
  switches.dark.setAttribute("aria-checked", String(lookOnScreen() === "dark"));
}

function render() {
  draw();
  drawRing();
  drawOverlays();
}

// ---------- times ----------

const calmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
let calm = calmQuery.matches; // the setting the times were read with

// A time of section 6 in ms, from style.css. Each is read once and then kept:
// asking the page for a style in the middle of a tap makes the browser work
// out every tile's style again there and then, about ten times a tap, which
// was most of the wait on a slower phone. With "reduce motion" every time is 0
// (style.css), and a move whose time is 0 is not made: what it would move is
// at its end at once; when that setting changes, the times are read again.
function ms(name) {
  if (calmQuery.matches !== calm) {
    calm = calmQuery.matches;
    times.clear();
  }
  let time = times.get(name);
  if (time === undefined) {
    const text = rootStyle.getPropertyValue(name).trim();
    const n = parseFloat(text);
    time = !(n > 0) ? 0 : /[^m]s$/i.test(text) ? n * 1000 : n;
    times.set(name, time);
  }
  return time;
}

// ---------- movements ----------

// Settles when an animation has run to its end, and is refused when it is
// stopped: its own promise, or its two events on an Android phone whose web
// view was never updated and does not have that promise yet (before 84).
const over = (animation) => animation.finished || new Promise((done, stopped) => {
  animation.addEventListener("finish", done);
  animation.addEventListener("cancel", stopped);
});

// Runs a Web Animation on an element and remembers it, so that the element
// can be stopped where it is (halt) when it is tapped, undone or set aside
// in the middle of a move.
function play(el, frames, options) {
  const animation = el.animate(frames, options);
  let mine = running.get(el);
  if (!mine) running.set(el, (mine = new Set()));
  mine.add(animation);
  const forget = () => mine.delete(animation);
  over(animation).then(forget, forget);
  return animation;
}

// Stops an element's own moves (not its body's).
function halt(el) {
  const mine = running.get(el);
  if (mine) Array.from(mine).forEach((animation) => animation.cancel());
}

// true when an animation ran to its end, false when it was stopped; it never rejects.
const ended = (animation) => over(animation).then(() => true, () => false);

// Whether an element may be on its way now, by a move of its own or a slide.
function moving(el) {
  const mine = running.get(el);
  return (mine !== undefined && mine.size > 0) || (sliding.get(el) || 0) > performance.now();
}

// Where a tile shows now, in the middle of a move too. One at rest is where it
// was last put, so the browser need not be asked.
function shownAt(el) {
  const rest = placed.get(Number(el.dataset.id));
  if (rest && els.get(Number(el.dataset.id)) === el && !moving(el)) return { x: rest.x, y: rest.y, s: rest.s };
  const matrix = /^matrix\(([^)]*)\)$/.exec(getComputedStyle(el).transform);
  if (!matrix) return null;
  const [a, b, , , e, f] = matrix[1].split(",").map(Number);
  return { x: e, y: f, s: Math.hypot(a, b) };
}

// A tile about to fly: it stops where it shows now and lies above all others.
// Its resting transform is then set without "move", so it does not slide.
// One flying into the tray (move 2) is a tray tile already and takes no taps
// ("to-tray"): a quick tap meant for a tile under its path goes there, so
// quick taps all count. One flying back to the board or to the aside row is
// free, and a tap takes it at once. Gives back where it was.
function takeOff(el, toTray) {
  const from = shownAt(el);
  halt(el);
  settling.delete(el);
  el.classList.remove("move", "waiting");
  el.classList.add("fly");
  el.classList.toggle("to-tray", toTray);
  el.style.zIndex = "3000";
  return from;
}

// Move 2: a tile flies from a to b in a short arc, growing a little on the
// way and leaning toward where it goes. Its resting transform is already b.
// It lands with "move" back on and the z-index of its place. If a later tap
// moved its place while it flew, it lands where it was going and slides on
// (move 3), one of three the same too; if the window's size changed, it is
// simply at its new place. Gives true once it has landed, false when it was
// stopped.
function fly(el, a, b, { arc = ARC, time = ms("--t-fly"), delay = 0 } = {}) {
  const measuredThen = measured;
  const land = () => {
    el.classList.remove("fly", "to-tray");
    const rest = el.style.transform; // where the state puts it now
    const target = transformOf(b);
    settling.add(el); // "move" comes back two frames on, once the place is drawn, so it does not slide there
    if (rest !== target && measured === measuredThen) {
      el.style.transform = target;
      slideTo(el, rest); // a later tap moved its place: it slides on from here
    } else {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (settling.delete(el)) el.classList.add("move");
      }));
    }
    const id = Number(el.dataset.id);
    const now = els.get(id) === el ? placed.get(id) : null;
    // one of three the same that has given up its places lies above the tray tiles now there, as it will burst
    const released = el.classList.contains("leaving") && groups.some((group) => !group.holding && group.els.includes(el));
    el.style.zIndex = String(now ? now.z : released ? 2500 : b.z);
  };
  if (!a || time <= 0) {
    land();
    return Promise.resolve(true);
  }
  const dir = Math.sign(b.x - a.x) || 1;
  const cx = (a.x + b.x) / 2;
  const cy = Math.min(a.y, b.y) - arc;
  const frames = [];
  for (let i = 0; i <= 10; i += 1) {
    const e = 1 - (1 - i / 10) ** 2.1;
    const x = (1 - e) ** 2 * a.x + 2 * (1 - e) * e * cx + e * e * b.x;
    const y = (1 - e) ** 2 * a.y + 2 * (1 - e) * e * cy + e * e * b.y;
    const s = a.s + (b.s - a.s) * e + GROW * Math.sin(Math.PI * e);
    const turn = round(Math.sin(Math.PI * e) * LEAN * dir, 2);
    frames.push({ transform: `translate(${px(x)}, ${px(y)}) scale(${round(s, 4)}) rotate(${turn}deg)` });
  }
  const flight = play(el, frames, { duration: time, delay, easing: "linear", fill: delay > 0 ? "backwards" : "none" });
  return ended(flight).then((done) => {
    if (done) land();
    return done;
  });
}

// A move of a tile's body, in place of the one it may still be making: two at
// once on one element cannot be handed to the phone's graphics chip, and the
// page would have to draw every frame of them itself.
function stir(el, frames, options) {
  const body = bodyOf(el);
  const last = stirring.get(body);
  if (last) last.cancel();
  stirring.set(body, body.animate(frames, options));
}

// Move 4: as a tile lands in the tray, its body squashes and springs back.
function squash(el) {
  const time = ms("--t-squash");
  if (time > 0) {
    stir(el, [{ transform: "scale(1.08, .9)" }, { transform: "scale(.97, 1.03)" }, { transform: "scale(1)" }], {
      duration: time,
      easing: "ease-out",
    });
  }
}

// Move 4 too: the tray tiles right beside a landing one give way a little and
// come back, so that the landing has weight. Those of a three on its way out
// lie still.
function knock(id) {
  const time = ms("--t-squash");
  const i = game.tray.findIndex((tile) => tile.id === id);
  if (time <= 0 || i < 0) return;
  [[i - 1, -1], [i + 1, 1]].forEach(([j, side]) => {
    const el = j >= 0 && j < game.tray.length ? els.get(game.tray[j].id) : undefined;
    if (!el || el.classList.contains("fly")) return;
    stir(el, [{ transform: "none" }, { transform: `translate(${side * KNOCK}px, ${KNOCK / 2}px)` }, { transform: "none" }], {
      duration: time,
      easing: "ease-out",
    });
  });
}

// Move 7: a tile a tap has freed swells once, while its veil fades (style.css).
function swell(el) {
  const time = ms("--t-pulse");
  if (time > 0) {
    stir(el, [{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], {
      duration: time,
      easing: "ease-out",
    });
  }
}

// Move 8: a covered tile, or a tile in the tray, says no: its body shakes.
function shake(el) {
  const time = ms("--t-shake");
  if (time > 0) stir(el, SAYS_NO, { duration: time, easing: "ease-in-out" });
}

// Move 9: a tile that comes back with Undo pops in.
function pop(el) {
  const time = ms("--t-pop");
  if (time > 0) {
    stir(el, [{ transform: "scale(.3)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], {
      duration: time,
      easing: "cubic-bezier(.3, 1.4, .5, 1)",
    });
  }
}

// Moves 12 and 13: the tray and the body of every tile in it wobble or shake.
function trayMove(frames, time) {
  if (time <= 0) return;
  const options = { duration: time, easing: "ease-in-out" };
  halt(trayEl);
  play(trayEl, frames, options);
  game.tray.forEach((tile) => {
    const el = els.get(tile.id);
    if (el) stir(el, frames, options);
  });
}

// Move 12: while the stage is being played and the tray holds 6 tiles, its
// seventh place shows red (the colour fades through style.css). When that
// comes on, the tray and its tiles wobble once, with the sound "warn" and its
// buzz (section 9); again only after the count has changed. A game brought
// back is simply drawn (fire is false), without a sound.
function drawWarn(fire) {
  const on = game.status === "playing" && game.tray.length === TRAY_SIZE - 1;
  slotEls[TRAY_SIZE - 1].classList.toggle("warn", on);
  if (on && !warned && fire) {
    trayMove(WOBBLE, ms("--t-wobble"));
    sfx("warn");
    buzz(16);
  }
  warned = on;
}

// Move 13: a tile has landed as the seventh and no three are the same. The
// red place goes back, since it shows only while the stage is being played;
// the tray and its tiles shake, with the sound "full" and its buzz; after the
// wait "Tray full" opens.
function trayFull() {
  drawWarn(true);
  trayMove(TRAY_SHAKE, ms("--t-full"));
  sfx("full");
  buzz([30, 60, 30]);
  endAfterWait("lost");
}

// A piece of paper in the confetti layer, in one of the colour classes of
// style.css, so it takes the look's own colours.
function paper(hue, lite, width, height) {
  const piece = document.createElement("i");
  piece.className = `conf c-${hue}${lite ? " lite" : ""}`;
  piece.style.width = px(width);
  piece.style.height = px(height);
  fx.appendChild(piece);
  return piece;
}

// Move 6: paper confetti flies out from just above the middle tile of three
// the same, in the picture's colours, more of it as the step climbs.
function confetti(mid, kind, climb) {
  const time = ms("--t-confetti");
  if (time <= 0) return;
  const half = (geom.face * mid.s) / 2;
  const cx = mid.x + half;
  const cy = mid.y + half - SNAP_UP;
  const hues = [HUES[kind][0], HUES[kind][1] || "gold", "face"];
  const count = CONFETTI + 4 * Math.min(climb, 4);
  for (let i = 0; i < count; i += 1) {
    const hue = hues[i % 3];
    const piece = paper(hue, i % 2 === 1 && LIGHTER.has(hue), 4 + Math.random() * 4, 6 + Math.random() * 5);
    const a = Math.random() * Math.PI * 2;
    const d = 28 + Math.random() * 48;
    const x1 = cx + Math.cos(a) * d;
    const y1 = cy + Math.sin(a) * d - 16;
    const x2 = x1 + Math.cos(a) * 10;
    const y2 = y1 + 30 + Math.random() * 24;
    const r = (Math.random() * 2 - 1) * 560;
    const flight = piece.animate(
      [
        { transform: `translate(${px(cx)}, ${px(cy)}) rotate(0deg) scale(.5)`, opacity: 1 },
        { transform: `translate(${px(x1)}, ${px(y1)}) rotate(${round(r * 0.6, 1)}deg) scale(1)`, opacity: 1, offset: 0.42 },
        { transform: `translate(${px(x2)}, ${px(y2)}) rotate(${round(r, 1)}deg) scale(.85)`, opacity: 0 },
      ],
      { duration: time + Math.random() * CONFETTI_MORE, easing: "cubic-bezier(.2, .7, .35, 1)", fill: "forwards" },
    );
    ended(flight).then(() => piece.remove());
  }
}

// Move 6 too: a ring of light in the picture's colour opens behind the burst.
function glow(mid, kind) {
  const time = ms("--t-glow");
  if (time <= 0) return;
  const size = geom.face * mid.s;
  const ring = document.createElement("i");
  ring.className = `glow c-${HUES[kind][0]}`;
  ring.style.width = px(size);
  ring.style.height = px(size);
  fx.appendChild(ring);
  const at = `translate(${px(mid.x)}, ${px(mid.y - SNAP_UP)})`;
  const opening = ring.animate(
    [{ transform: `${at} scale(${RING_FROM})`, opacity: 0.85 }, { transform: `${at} scale(${RING_TO})`, opacity: 0 }],
    { duration: time, easing: "cubic-bezier(.15, .7, .3, 1)", fill: "forwards" },
  );
  ended(opening).then(() => ring.remove());
}

// Move 23: matches that follow one another quickly, as the chime climbs with
// them (section 9), show how many as a small gold tag that rises from the
// burst: ×2, ×3 and so on. It only shows; nothing is counted or kept.
function tag(mid, count) {
  const time = ms("--t-tag");
  if (time <= 0) return;
  const el = document.createElement("b");
  el.className = "run";
  el.textContent = `${word("run")}${count}`;
  fx.appendChild(el);
  const x = mid.x + (geom.face * mid.s) / 2;
  const at = (up, scale) => `translate(${px(x)}, ${px(mid.y - up)}) translate(-50%, -50%) scale(${scale})`;
  const rising = el.animate(
    [
      { transform: at(4, 0.4), opacity: 0 },
      { transform: at(TAG_UP * 0.7, 1.18), opacity: 1, offset: 0.24 },
      { transform: at(TAG_UP * 0.8, 1), opacity: 1, offset: 0.4 },
      { transform: at(TAG_UP * 0.9, 1), opacity: 1, offset: 0.75 },
      { transform: at(TAG_UP * 1.25, 0.94), opacity: 0 },
    ],
    { duration: time, easing: "ease-out", fill: "forwards" },
  );
  ended(rising).then(() => el.remove());
}

// Move 14: paper rains down over the whole column; it falls behind the
// dimming once "Stage cleared" opens.
function rain() {
  const time = ms("--t-rain");
  if (time <= 0) return;
  const late = ms("--t-rain-wait");
  const width = fx.clientWidth;
  const bottom = fx.clientHeight + RAIN_BELOW;
  for (let i = 0; i < RAIN; i += 1) {
    const hue = RAIN_HUES[i % RAIN_HUES.length];
    const piece = paper(hue, i % 2 === 1 && RAIN_LIGHTER.has(hue), 5 + Math.random() * 4, 7 + Math.random() * 6);
    const x = Math.random() * width;
    const y = -24 - Math.random() * 60;
    const drift = (Math.random() * 2 - 1) * 70;
    const turn = (Math.random() * 2 - 1) * 900;
    const fall = piece.animate(
      [
        { transform: `translate(${px(x)}, ${px(y)}) rotate(0deg) scaleX(1)` },
        { transform: `translate(${px(x + drift / 2)}, ${px(y + RAIN_FALL)}) rotate(${round(turn / 2, 1)}deg) scaleX(-1)`, offset: 0.5 },
        { transform: `translate(${px(x + drift)}, ${px(bottom)}) rotate(${round(turn, 1)}deg) scaleX(1)` },
      ],
      {
        duration: time + Math.random() * RAIN_MORE,
        delay: Math.random() * late,
        easing: "cubic-bezier(.3, .3, .6, 1)",
        fill: "backwards",
      },
    );
    ended(fall).then(() => piece.remove());
  }
}

// Move 5: the tile that makes three has landed. The three snap together over
// the middle one's place, then burst as the confetti flies (6); then the tray
// closes up (3), the check for one place left is made (12), and when the
// board is empty the stage is cleared (14). Undo or a new deal in the
// meantime stops all of it (discard).
async function burst(group) {
  group.bursting = true;
  const now = performance.now();
  step = now - lastMatch < CLIMB ? step + 1 : 0;
  lastMatch = now;
  const climb = step; // this match's own step: another match may land before its confetti flies
  sfx("match", climb); // the climbing chime at this step, besides "land" (section 9)
  buzz([12, 30, 12]);
  const mid = trayPlace(group.slots[Math.floor(group.slots.length / 2)]);
  const snapped = transformOf(around(mid, SNAP, SNAP_UP));
  const starts = group.els.map((el) => (moving(el) ? getComputedStyle(el).transform : el.style.transform));
  group.els.forEach((el) => {
    halt(el);
    settling.delete(el);
    el.classList.remove("move");
    el.style.zIndex = "2500";
  });
  const snap = ms("--t-snap");
  if (snap > 0) {
    const done = await Promise.all(
      group.els.map((el, i) =>
        ended(play(el, [{ transform: starts[i] }, { transform: snapped }], { duration: snap, easing: "cubic-bezier(.55, 0, .8, .3)", fill: "forwards" })),
      ),
    );
    if (group.dead || done.includes(false)) return;
  } else {
    group.els.forEach((el) => {
      el.style.transform = snapped;
    });
  }
  confetti(mid, group.kind, climb);
  glow(mid, group.kind);
  if (climb > 0) tag(mid, climb + 1);
  const time = ms("--t-burst");
  if (time > 0) {
    const gone = transformOf(around(mid, BURST, BURST_UP));
    const done = await Promise.all(
      group.els.map((el) =>
        ended(play(el, [{ transform: snapped, opacity: 1 }, { transform: gone, opacity: 0 }], { duration: time, easing: "ease-out", fill: "forwards" })),
      ),
    );
    if (group.dead || done.includes(false)) return;
  }
  if (group.dead) return;
  group.els.forEach((el) => el.remove());
  groups.splice(groups.indexOf(group), 1);
  draw(); // the tray closes up
  drawWarn(true);
  if (group.winning && game.status === "won") celebrate();
}

// Three the same that will not burst after all: Undo took their tap back, or
// a new deal came. They go at once.
function discard(group) {
  group.dead = true;
  group.els.forEach((el) => {
    halt(el);
    el.remove();
  });
  const i = groups.indexOf(group);
  if (i >= 0) groups.splice(i, 1);
}

// Move 14: the last three have burst and the board is empty. The sound "win"
// and its buzz come with reduced motion too, without the rain.
function celebrate() {
  sfx("win");
  buzz([20, 40, 20, 40, 60]);
  rain();
  endAfterWait("won");
}

// Moves 13 and 14: an end panel opens after a short wait, but only if the
// game is still as it was then: a helper or a new deal keeps it shut.
function endAfterWait(kind) {
  const state = game;
  const open = () => {
    if (game === state && game.status === kind) openEnd(kind);
  };
  const wait = ms("--t-end-wait");
  if (wait > 0) setTimeout(open, wait);
  else open();
}

// While the question "Start over?" is open, the end panel waits under it and
// rises, with its stars and their notes, only once Cancel has closed it
// (showEnd), so that nothing of it sounds under the question (section 6,
// "End panels"). endHeld marks that wait, so that a game taken over from
// another page meanwhile, whose panel comes back without moves or sounds
// (bringBack), is never made to rise by Cancel.
function openEnd(kind) {
  endOpen = kind;
  drawOverlays();
  if (askOpen) {
    endHeld = true;
    return;
  }
  showEnd(kind);
}
function showEnd(kind) {
  rise(panels[kind]);
  if (kind === "won") popStars();
}

// Move 15: a panel rises into its place while the dimming fades in (style.css).
function rise(panel) {
  const time = ms("--t-panel");
  if (time > 0) {
    panel.animate([{ transform: "translateY(18px) scale(.94)", opacity: 0 }, { transform: "none", opacity: 1 }], {
      duration: time,
      easing: "cubic-bezier(.3, 1.3, .5, 1)",
    });
  }
}

// Move 14: as "Stage cleared" opens, its three stars pop in one after another,
// each with its note, "star" 0, 1 and 2 (section 9), while the panel still
// shows. With reduced motion the stars are simply there, and their notes go
// with their pop-in.
function popStars() {
  const time = ms("--t-star");
  if (time <= 0) return;
  const wait = ms("--t-star-wait");
  const gap = ms("--t-star-step");
  const state = game;
  starEls.forEach((star, i) => {
    star.animate(
      [
        { transform: "scale(0) rotate(-40deg)", opacity: 0 },
        { transform: "scale(1.25) rotate(8deg)", opacity: 1, offset: 0.7 },
        { transform: "scale(1) rotate(0deg)", opacity: 1 },
      ],
      { duration: time, delay: wait + i * gap, easing: "ease-out", fill: "backwards" },
    );
    setTimeout(() => {
      if (game === state && endOpen === "won") sfx("star", i);
    }, wait + i * gap);
  });
}

// Move 16: the menu grows from its top right while the dimming fades in.
function grow(el) {
  const time = ms("--t-menu");
  if (time > 0) {
    el.animate([{ transform: "scale(.9)", opacity: 0 }, { transform: "none", opacity: 1 }], {
      duration: time,
      easing: "cubic-bezier(.3, 1.2, .5, 1)",
    });
  }
}

// The picture of the tile with this id as the game stands now, wherever it
// lies; or `kind` once it has left the game.
function kindNow(id, kind) {
  const tile = game.board.find((t) => t.id === id) || game.tray.find((t) => t.id === id) || game.aside.find((t) => t.id === id);
  return tile ? tile.kind : kind;
}

// Move 11: a board tile flips over: its body turns away, its picture and name
// are swapped, and it turns back. At the turn it takes the picture and the
// side the game now gives it, its back or its picture (section 6, "Hidden
// tiles"), so a Shuffle that comes while a hidden tile turns over is not
// undone by that turn. `marks` is the list that holds the tile until its
// turn: `flipping` for a Shuffle, `turning` for a hidden tile turning over;
// each flip lets go of its own mark only.
function flip(el, id, kind, time, back, delay, marks = flipping) {
  const body = bodyOf(el);
  const away = body.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(90deg)" }], {
    duration: time,
    delay,
    easing: "ease-in",
    fill: "forwards",
  });
  ended(away).then(() => {
    if (marks.get(id) === el) marks.delete(id);
    setKind(el, kindNow(id, kind));
    setBack(el, wantsBack(id));
    if (back > 0) {
      body.animate([{ transform: "rotateY(-90deg)" }, { transform: "rotateY(0deg)" }], {
        duration: back,
        easing: "cubic-bezier(.3, 1.3, .5, 1)",
      });
    }
    away.cancel();
  });
}

// A hidden tile turns over (section 6, "Hidden tiles"): freed by a tap, it
// shows its picture; covered again by Undo, its back. It is the flip of move
// 11 on this tile alone, which takes the place of move 7's swell, while its
// veil fades. A tile turning over takes a tap as any other. With reduced
// motion it simply shows its new side.
function turnOver(el, id) {
  const time = ms("--t-flip");
  if (time <= 0) {
    setBack(el, wantsBack(id));
    return;
  }
  turning.set(id, el);
  flip(el, id, Number(el.dataset.kind), time, ms("--t-flip-back"), 0, turning);
}

// Move 1: a new board. Every tile, lowest layer first, then row by row from
// the top, then from the left, drops into its place while it appears. Taps
// count during the deal. A tile still waiting for its drop is unseen, 30 px
// above its place, so until its drop starts it takes no taps ("waiting"):
// a tap there goes to the tile the player sees. The sound "deal" comes with
// every new deal, with reduced motion too.
function dealIn() {
  sfx("deal");
  const time = ms("--t-deal");
  if (time <= 0) return;
  const order = game.board.slice().sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  const wait = ms("--t-deal-wait");
  const gap = Math.min(ms("--t-deal-step"), ms("--t-deal-all") / Math.max(1, order.length));
  order.forEach((tile, i) => {
    const el = els.get(tile.id);
    const p = placed.get(tile.id);
    const delay = wait + i * gap;
    play(el, [{ transform: transformOf({ x: p.x, y: p.y - DROP, s: p.s }), opacity: 0 }, { transform: p.transform, opacity: 1 }], {
      duration: time,
      delay,
      easing: "cubic-bezier(.3, 1.3, .5, 1)",
      fill: "backwards",
    });
    if (delay > 0) {
      el.classList.add("waiting");
      setTimeout(() => el.classList.remove("waiting"), delay);
    }
  });
}

// ---------- keeping ----------

// Keeps what the player has reached and chosen on the phone (section 8). It
// runs after every change of the state, once the change is drawn, and after
// every use of a switch, so a reload, a call or a closed browser loses
// nothing. A storage that is missing or full changes nothing on the screen.
function keep() {
  save(storage, { reached, game, look, sound, vibration });
}

// ---------- playing ----------

// While the menu or a panel is open, the tiles and the helpers wait. The
// dimming already keeps a finger off them; this keeps the keyboard off too.
const waiting = () => menuOpen || openPanel() !== null;

// A tap on a tile. The state changes at once and is drawn at once; the
// flight only follows it (moves 2 to 5, 7, 12 and 13). A covered tile, a tile
// in the tray, or a stage that is over changes nothing. The sounds and buzzes
// of section 9 come at the tap ("lift") and at the landing ("land", and
// "match" for three the same). Gives true when the tap moved a tile.
function onTile(el) {
  if (waiting()) return false;
  const id = Number(el.dataset.id);
  const before = game;
  const next = tap(before, id);
  if (next === before) {
    // Move 8, with the sound "blocked".
    const covered = before.board.some((t) => t.id === id) && !freeTiles(before.board).some((t) => t.id === id);
    if (covered || before.tray.some((t) => t.id === id)) {
      shake(el);
      sfx("blocked");
    }
    return false;
  }
  const tile = before.board.find((t) => t.id === id) || before.aside.find((t) => t.id === id);
  const freeBefore = new Set(freeTiles(before.board).map((t) => t.id));
  const from = takeOff(el, true);

  // Where it lands, and whether it makes three, come from the state before
  // the tap and after it (section 3). Three the same keep their tray places,
  // and leave the drawing of the state, until they have burst.
  let group = null;
  let to = null;
  if (!next.tray.some((t) => t.id === id)) {
    const trayWith = before.tray.slice();
    trayWith.splice(landingIndex(before.tray, tile.kind), 0, tile);
    const slots = traySlots(trayWith);
    const stays = new Set(next.tray.map((t) => t.id));
    const three = trayWith.filter((t) => !stays.has(t.id));
    group = {
      kind: tile.kind,
      els: three.map((t) => (t.id === id ? el : els.get(t.id))),
      slots: three.map((t) => slots[trayWith.indexOf(t)]),
      holding: true,
      bursting: false,
      dead: false,
      winning: next.status === "won",
    };
    three.forEach((t) => {
      els.delete(t.id);
      placed.delete(t.id);
    });
    groups.push(group);
    // The two already in the tray take the places the three now hold: where
    // they were, unless an older three gave its places up just now; then they
    // slide there (one still flying slides on when it lands).
    group.els.forEach((member, k) => {
      member.classList.add("leaving"); // one of three on their way out (land() reads it)
      member.tabIndex = -1; // no longer a tile to play: out of the keyboard's way until it is gone
      member.setAttribute("aria-disabled", "true");
      if (member === el) return;
      const p = trayPlace(group.slots[k]);
      if (member.style.transform !== transformOf(p)) slideTo(member, transformOf(p));
      if (!member.classList.contains("fly")) member.style.zIndex = String(p.z);
    });
    to = trayPlace(slots[trayWith.indexOf(tile)]);
    el.style.transform = transformOf(to);
  }

  game = next;
  ringId = null; // the ring goes at the first tap that moves a tile
  if (game.status === "won") reached = Math.max(reached, game.stage + 1);
  sfx("lift");
  buzz(8);
  render();
  // Move 7: a freed tile swells once; a hidden one turns over instead, which
  // draw has begun.
  const share = stageFor(game.stage).hidden;
  freeTiles(game.board).forEach((t) => {
    if (!freeBefore.has(t.id) && !isHidden(game.seed, t.id, share)) swell(els.get(t.id));
  });
  fly(el, from, to || placed.get(id)).then((landed) => {
    if (!landed) return;
    squash(el);
    knock(id);
    sfx("land");
    if (group) {
      burst(group);
    } else {
      drawWarn(true);
      if (next.status === "lost" && game === next) trayFull();
    }
  });
  keep();
  return true;
}

// Move 9: Undo, from the helper row or from "Tray full", with the sound "undo"
// and its buzz. The last tapped tile flies back in a low arc to its board or
// set-aside place, with no landing. If that tap had made three, the three
// come back at once as new tiles, at the tray places they had right after it,
// each popping in. A helper that cannot act sounds "blocked" (section 9).
function onUndo() {
  const before = game;
  const next = undo(before);
  if (next === before) {
    sfx("blocked");
    return;
  }
  const out = new Set([...before.board, ...before.aside].map((t) => t.id));
  const tile = [...next.board, ...next.aside].find((t) => !out.has(t.id));
  let el = els.get(tile.id);
  let from = null;
  if (el) {
    from = takeOff(el, false);
  } else {
    groups.filter((group) => group.els.some((member) => Number(member.dataset.id) === tile.id)).forEach(discard);
    const trayWith = next.tray.slice();
    trayWith.splice(landingIndex(next.tray, tile.kind), 0, tile);
    const slots = traySlots(trayWith);
    const stayed = new Set(before.tray.map((t) => t.id));
    trayWith.forEach((t, i) => {
      if (stayed.has(t.id)) return;
      const back = makeTile(t);
      setKind(back, t.kind);
      setPlace(back, t.id, trayPlace(slots[i]));
      layer.appendChild(back);
      pop(back);
    });
    void layer.offsetWidth; // their places are drawn before the two that stay slide on, if they must
    el = els.get(tile.id);
    from = placed.get(tile.id);
    takeOff(el, false);
  }
  game = next;
  sfx("undo");
  buzz(10);
  render();
  drawWarn(true);
  fly(el, from, placed.get(tile.id), { arc: ARC_LOW });
  keep();
}

// Move 10: Set aside, from the helper row or from "Tray full", with the sound
// "aside" and its buzz. The first three tray tiles (or fewer) fly in a low
// arc to the set-aside places, one after another; the rest of the tray slides
// left, and the dashed outline fades in.
function onAside() {
  const before = game;
  const next = setAside(before);
  if (next === before) {
    sfx("blocked");
    return;
  }
  const had = new Set(before.aside.map((t) => t.id));
  const moved = next.aside.filter((t) => !had.has(t.id));
  const starts = moved.map((t) => takeOff(els.get(t.id), false));
  game = next;
  sfx("aside");
  buzz(10);
  render();
  drawWarn(true);
  const time = ms("--t-fly-aside");
  const gap = ms("--t-aside-step");
  moved.forEach((t, j) => {
    fly(els.get(t.id), starts[j], placed.get(t.id), { arc: ARC_LOW, time, delay: j * gap });
  });
  keep();
}

// Move 11: Shuffle, with the sound "shuffle" and its buzz. Every board tile
// flips over and comes back with its new picture, the flip spreading out from
// the middle of the board; tiles in the tray and set aside stay as they are.
// The pictures are dealt again as the stage deals them (design section 4).
function onShuffle() {
  const before = game;
  const next = shuffle(before, makeRandom(newSeed()), stageFor(before.stage));
  if (next === before) {
    sfx("blocked");
    return;
  }
  const time = ms("--t-flip");
  game = next;
  sfx("shuffle");
  buzz(12);
  if (time > 0) next.board.forEach((t) => flipping.set(t.id, els.get(t.id)));
  render();
  drawWarn(true);
  if (time > 0) {
    const back = ms("--t-flip-back");
    const spread = ms("--t-flip-spread");
    const half = geom.face / 2;
    next.board.forEach((t) => {
      const p = placed.get(t.id);
      const delay = Math.hypot(p.x + half - geom.middle.x, p.y + half - geom.middle.y) * spread;
      flip(els.get(t.id), t.id, t.kind, time, back, delay);
    });
  }
  keep();
}

// A new deal: whatever still moves stops, and the confetti goes.
function clearAll() {
  groups.slice().forEach(discard);
  els.forEach((el) => {
    halt(el);
    el.remove();
  });
  els.clear();
  placed.clear();
  traySlotOf.clear();
  flipping.clear();
  turning.clear();
  settling.clear();
  fx.textContent = "";
  endOpen = null;
  endHeld = false;
  warned = false;
  step = 0;
  lastMatch = -Infinity;
}

// Deals a stage with a new seed, draws it and keeps it (move 1). At the first
// start, How to play rises with it, and the ring shows the first tile of the
// deal's solution: newGame keeps no solution, so the stage is dealt again
// with the same seed and the stage's dig.
function start(stageNumber, firstStart) {
  const stage = stageFor(stageNumber);
  const slots = slotsFromBlocks(stage.blocks);
  const seed = newSeed();
  game = newGame(stageNumber, seed, stage);
  extent = extentOf(slots);
  clearAll();
  menuOpen = false;
  askOpen = false; // a new deal answers the question "Start over?"
  howtoOpen = firstStart;
  ringId = firstStart ? deal(slots, stage.kinds, stage.maxLoad, makeRandom(seed), stage.dig).solution[0] : null;
  measure();
  render();
  drawWarn(false);
  dealIn(); // with the sound "deal"
  if (firstStart) rise(panels.howto);
  keep();
}

// Brings back the game the phone kept, as it was: the same tiles in the same
// places, the same tray, the same helpers left (section 8). It is simply
// drawn, without moves, with the hidden tiles of its stage's row showing
// their backs; a game kept as won or lost opens its end panel at once. A
// game that does not fit its stage's board, as one kept by version 0.1 on a
// board that has changed, is not brought back: its stage starts afresh, and
// the stage reached stays.
function bringBack(state) {
  const slots = slotsFromBlocks(stageFor(state.stage).blocks);
  if (!fitsStage(state, slots)) {
    start(state.stage, false);
    return;
  }
  game = state;
  extent = extentOf(slots);
  endOpen = state.status === "won" || state.status === "lost" ? state.status : null;
  endHeld = false; // brought back as it is, without moves or sounds, also after Cancel
  measure();
  render();
  drawWarn(false);
}

// ---------- input ----------

// Sound wakes inside a touch (section 9): an iPhone starts sound only inside
// one, and a phone counts a touch as the player's first only when the finger
// lifts. In the capture phase on the document, this comes before anything the
// touch itself does.
document.addEventListener("pointerdown", () => wake(), { capture: true });
document.addEventListener("pointerup", () => wake(), { capture: true });
// An iPhone shows a pressed button (:active, style.css) only on a page that listens for touches.
document.addEventListener("touchstart", () => {}, { passive: true });

// Touch (section 6): a tile acts on pointerdown, and also on a click whose
// detail is 0, which is Enter or Space on a focused tile. A touch that lands
// too soon on a screen that has just changed under the finger takes nothing,
// without a sound, a shake or a buzz (heldBack): within CALM of a panel or the
// menu closing, or within CALM of a touch that took a tile and a quarter of
// the face from it. The keyboard is never held back.
layer.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  const el = event.target.closest(".tile");
  if (!el) return;
  event.preventDefault();
  // When the finger landed, not when the page got round to it: on a busy phone
  // that can be a good while later, and a fast second tap would then seem to
  // come too soon after the first and be held back.
  // A stamp far from the page's own clock comes from another clock, as Linux may
  // give one, and says nothing.
  const now = performance.now();
  const at = Math.abs(now - event.timeStamp) < 2000 ? event.timeStamp : now;
  const touch = { x: event.clientX, y: event.clientY, at };
  if (heldBack(touch, took, calmUntil, geom.face / 4)) return;
  if (onTile(el)) took = touch;
});
layer.addEventListener("click", (event) => {
  if (event.detail !== 0) return; // a click from a finger or the mouse: its pointerdown has counted
  const el = event.target.closest(".tile");
  if (el) onTile(el);
});

// The helpers act on click, and look pressed from pointerdown until let go.
helperEls.undo.addEventListener("click", () => {
  if (!waiting()) onUndo();
});
helperEls.aside.addEventListener("click", () => {
  if (!waiting()) onAside();
});
helperEls.shuffle.addEventListener("click", () => {
  if (!waiting()) onShuffle();
});
Object.values(helperEls).forEach((button) => {
  button.addEventListener("pointerdown", () => {
    if (!button.disabled) button.classList.add("press");
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((type) => {
    button.addEventListener(type, () => button.classList.remove("press"));
  });
});

// The panels' buttons, each with the sound "button" (section 9). Undo and Set
// aside on "Tray full" then make their own sound too, as the helpers do.
byId("pPlay").addEventListener("click", () => {
  sfx("button");
  howtoOpen = false;
  drawOverlays();
});
byId("pNext").addEventListener("click", () => {
  sfx("button");
  start(game.stage + 1, false);
});
byId("pRetry").addEventListener("click", () => {
  sfx("button");
  start(game.stage, false);
});
lostUndo.addEventListener("click", () => {
  sfx("button");
  onUndo();
});
lostAside.addEventListener("click", () => {
  sfx("button");
  onAside();
});

// The menu: its button opens and shuts it, with the sound "button". While the
// menu is open the dimming lies over the button too, so a finger shuts the
// menu with a tap on the dimming, there or anywhere beside the menu, without
// a sound; only the keyboard reaches the button then. The dimming does
// nothing while a panel is open. Every row of the menu sounds "button" too.
menuBtn.addEventListener("click", () => {
  if (openPanel()) return;
  sfx("button");
  menuOpen = !menuOpen;
  drawOverlays();
  if (menuOpen) {
    menuEl.scrollTop = 0; // from its first row, wherever it was left
    grow(menuEl);
  }
});
scrim.addEventListener("click", () => {
  if (openPanel() || !menuOpen) return;
  menuOpen = false;
  drawOverlays();
});
byId("mRestart").addEventListener("click", () => {
  sfx("button");
  start(game.stage, false);
});
// Start over (section 6, "End panels"; section 8): the row closes the menu and
// asks first, so that one stray tap never takes the game back to stage 1.
// Cancel leaves the game as it was. Start over deals stage 1 with a new seed,
// all three helpers, no How to play and no ring; the stage reached, which
// gives the best, the look and the switches stay, and start() keeps it all.
// Nothing else is cleared: not the storage, which Slatefall shares at the
// game's address, and not the offline copy, which is the game itself.
byId("mStartOver").addEventListener("click", () => {
  if (openPanel()) return;
  sfx("button");
  askOpen = true;
  drawOverlays();
  rise(panels.ask);
});
byId("pCancel").addEventListener("click", () => {
  sfx("button");
  askOpen = false;
  drawOverlays();
  if (endHeld && endOpen && openPanel() === endOpen) showEnd(endOpen);
  endHeld = false;
});
byId("pStartOver").addEventListener("click", () => {
  sfx("button");
  start(1, false);
});

// "How to play", "Add to home screen" and "Privacy" open their lines below
// their row. Where the lines reach below the menu's foot, the menu scrolls until
// they show, or until the row stands at its top: Privacy is the last row, so on
// a phone nothing would seem to happen otherwise (section 8).
[["mHowto", "howtoLines"], ["mHome", "homeLines"], ["mPrivacy", "privacyLines"]].forEach(([rowId, listId]) => {
  const row = byId(rowId);
  const list = byId(listId);
  if (!row || !list) return; // an older version's page, as in fillWords
  row.addEventListener("click", () => {
    sfx("button");
    list.hidden = !list.hidden;
    row.setAttribute("aria-expanded", String(!list.hidden));
    if (list.hidden) return;
    const menu = menuEl.getBoundingClientRect();
    const below = list.getBoundingClientRect().bottom - menu.bottom;
    if (below > 0) menuEl.scrollTop += Math.min(below, row.getBoundingClientRect().top - menu.top);
  });
});

// The switches, each kept on the phone at once, each with the sound "button".
// Sound and Vibration are handed to sound.js at once, so that a switch turned
// off stops its sounds or buzzes from that moment (section 9). The switch
// Sound plays its "button" before it changes, so turning sound off clicks and
// turning it on is silent; turning Vibration on buzzes 20 ms once, as a
// sample. Dark look sets the look on <html>, and the theme-color tag takes the
// table colour of the look now on screen, read from --table (section 7).
switches.sound.addEventListener("click", () => {
  sfx("button");
  sound = !sound;
  setSwitches(sound, vibration);
  drawSwitches();
  keep();
});
switches.vibration.addEventListener("click", () => {
  sfx("button");
  vibration = !vibration;
  setSwitches(sound, vibration);
  if (vibration) buzz(20);
  drawSwitches();
  keep();
});
// Move 22: when the look changes, the page, the tray and its places fade to it
// (style.css); buttons and the menu change at once, so for two frames the
// class "relook" holds back the helpers' and the other switches' own fades.
// The pictures follow: a run makes them in the new look, first as SVG images,
// which the tiles take as soon as they have loaded, then as bitmaps (section 7).
function relook() {
  root.classList.add("relook");
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("relook")));
}
switches.dark.addEventListener("click", () => {
  sfx("button");
  look = lookOnScreen() === "dark" ? "light" : "dark";
  relook();
  root.setAttribute("data-look", look);
  const table = getComputedStyle(root).getPropertyValue("--table").trim();
  themeTags.forEach((tag) => tag.setAttribute("content", table));
  makePictures(true);
  drawSwitches();
  keep();
});
// When the window's size changes, everything is measured again and every tile
// is placed again at once, without moving: a flight or a drop that is still
// running ends now (a flight's landing still counts), and the tile shows at
// its new place. Three the same whose last tile is still flying are placed
// again too, at the places they hold, so they snap and burst in the new tray;
// three that already snap or burst finish where they are.
function measureAgain() {
  const notYet = groups.filter((group) => !group.bursting);
  settling.clear();
  [...els.values(), ...[].concat(...notYet.map((group) => group.els))].forEach((el) => {
    const mine = running.get(el);
    if (mine) Array.from(mine).forEach((animation) => animation.finish());
    el.classList.remove("waiting");
  });
  measure();
  notYet.forEach((group) => {
    group.els.forEach((el, k) => {
      el.classList.remove("move");
      el.style.transform = transformOf(trayPlace(group.slots[k]));
    });
  });
  els.forEach((el) => el.classList.remove("move"));
  render();
  void layer.offsetWidth;
  els.forEach((el) => {
    if (!el.classList.contains("fly")) el.classList.add("move");
  });
}
window.addEventListener("resize", measureAgain);
// The board's room can change while the window keeps its size: an iPhone may
// tell the page how much room the clock and the home bar take only after the
// board was measured (section 6, "Board"). The watcher also speaks up once as
// it starts, so a change before that is not missed either.
if (window.ResizeObserver) {
  new ResizeObserver(() => {
    const board = boardEl.getBoundingClientRect();
    if (geom && (board.width !== geom.width || board.height !== geom.height)) measureAgain();
  }).observe(boardEl);
}

// Two pages of the game at once (section 8, "Saving"), such as the copy on the
// home screen and a browser tab left open: when another page has kept
// something, this page takes over what is kept, read through load and its
// checks, so that its next tap goes on from the newest game and never writes
// an older game, look or switch over a newer one. The stage reached takes the
// higher of the two; the look comes with the theme-color tag, the switches
// are handed to sound.js; and a game that is not the same as the one on
// screen is brought back as at the start, after whatever moves has stopped,
// without the ring, when it fits this page's board. A game kept by another
// version on a board this version does not have under that stage is left
// alone: dealing it afresh would keep a game the other page cannot use in
// turn, and two such pages would deal again and again (design v2.4). Nothing
// is saved here.
function takeOver() {
  const kept = load(storage);
  reached = Math.max(reached, kept.reached);
  if (game) drawBest();
  if (kept.sound !== sound || kept.vibration !== vibration) {
    sound = kept.sound;
    vibration = kept.vibration;
    setSwitches(sound, vibration);
  }
  if (kept.look !== look) {
    look = kept.look;
    relook();
    if (look) root.setAttribute("data-look", look);
    else root.removeAttribute("data-look");
    const table = getComputedStyle(root).getPropertyValue("--table").trim();
    themeTags.forEach((tag) => tag.setAttribute("content", table));
    makePictures(true);
  }
  drawSwitches();
  if (kept.game && JSON.stringify(kept.game) !== JSON.stringify(game) && fitsStage(kept.game, slotsFromBlocks(stageFor(kept.game.stage).blocks))) {
    clearAll();
    ringId = null;
    bringBack(kept.game);
  }
}
// The browser tells every other page of the same address when one keeps
// something; a page brought back by the back or forward button was frozen
// meanwhile and heard nothing, so it takes over as it comes back.
window.addEventListener("storage", (event) => {
  if (storage && event.storageArea === storage && event.key === KEY && event.newValue !== null) takeOver();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) takeOver();
});

fillWords();
drawSwitches();
// At the start the game in progress comes back; else the highest stage
// reached is dealt, and How to play opens by itself when that is stage 1, as
// at the very first start (section 8).
if (saved.game) bringBack(saved.game);
else start(reached, reached === 1);
// At the start nothing fades or slides: the class "boot" on <html> holds every
// transition back until the first stage has been drawn (section 6).
requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("boot")));

// Playing without internet (section 8): the worker sw.js keeps every file of
// the game and answers from them first. It is registered at its relative
// address, so that it serves only the game's own folder, and only where the
// browser has workers. A registration that fails, now or later, is caught:
// the game still plays, only not offline, and the console stays empty.
try {
  if (navigator.serviceWorker) navigator.serviceWorker.register("sw.js").catch(() => {});
} catch (error) {
  // a browser that refuses workers here: nothing to keep
}
