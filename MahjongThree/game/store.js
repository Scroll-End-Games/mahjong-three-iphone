// Saving on the phone (design-v2_2.md, section 8): the highest stage reached,
// the game in progress, the chosen look and the switches Sound and Vibration,
// kept as one piece of JSON under one key of the phone's storage. Any other
// field of that piece is kept as it is, unless it is nested more than 100
// levels deep: a later version of the game may have written it. app.js hands
// in the storage (window.localStorage); the tests hand in a stand-in.
//
// load trusts nothing it reads. A field that is missing or of the wrong kind
// gets its default. A game comes back only in the shape of section 3 and
// within the limits the rules keep and the screen relies on (the pictures,
// the tray, the aside row, the helpers, the status and last all agree),
// rebuilt from its own fields. Neither function ever throws: a storage that
// is missing, full or broken only means that nothing is kept.

// The key. The inline script in index.html reads the field look under it too,
// to set the look before the page is drawn (section 7), and app.js listens for
// it when another page of the game keeps something (design-v2_2.md, section 8).
export const KEY = "mahjong-three:v1";

// The game's own fields, in the order save writes them. load gives these five
// alone; save writes them from data, and never keeps them from the storage.
const FIELDS = ["reached", "game", "look", "sound", "vibration"];

// The limits of a game (brief-v1_5.md, rules 3, 4, 6, 8 and 9; design-v1_4.md,
// sections 3, 5 and 7). store.js imports nothing (section 2), so they are
// written out here; test/store.test.js holds them against core.js, stages.js
// and tiles.js.
const KINDS = 14; // the pictures, kind 0 to 13
const MAX_TILES = 108; // the largest board, the crown (design-v2_0.md, sections 5 and 8)
const TRAY_SIZE = 7; // the tray holds seven tiles
const ASIDE_SIZE = 3; // Set aside lays out at most three tiles
const HELPERS = ["undo", "aside", "shuffle"]; // each works once per stage
const STATUSES = ["playing", "won", "lost"];

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isWhole = (value, min = -Infinity) => Number.isSafeInteger(value) && value >= min;

// A tile { id, x, y, z, kind } (section 3), rebuilt from its own fields; or
// null. Its kind must name one of the fourteen pictures.
function tileOf(value) {
  if (!isObject(value)) return null;
  const { id, x, y, z, kind } = value;
  if (!isWhole(id, 0) || !isWhole(x) || !isWhole(y) || !isWhole(z, 0)) return null;
  if (!isWhole(kind, 0) || kind >= KINDS) return null;
  return { id, x, y, z, kind };
}

// A list of at most max tiles, each rebuilt; or null.
function tilesOf(value, max) {
  if (!Array.isArray(value) || value.length > max) return null;
  const list = value.map(tileOf);
  return list.every(Boolean) ? list : null;
}

// The tray as rules 3 and 4 keep it: tiles of one picture side by side, and
// never three of them.
function trayHolds(tray) {
  return tray.every((tile, i) => {
    const before = tray.slice(0, i).filter((other) => other.kind === tile.kind).length;
    return before === 0 || (before === 1 && tray[i - 1].kind === tile.kind);
  });
}

// A game as core.js makes it (section 3), rebuilt from its own fields; or
// null. inner is true for the state kept in last, which holds no last itself.
function gameOf(value, inner) {
  if (!isObject(value)) return null;
  const { stage, seed, status } = value;
  if (!isWhole(stage, 1) || !isWhole(seed) || !STATUSES.includes(status)) return null;

  const board = tilesOf(value.board, MAX_TILES);
  const tray = tilesOf(value.tray, TRAY_SIZE);
  const aside = tilesOf(value.aside, ASIDE_SIZE);
  if (!board || !tray || !aside || !trayHolds(tray)) return null;
  const count = board.length + tray.length + aside.length;
  if (count > MAX_TILES) return null;
  if (new Set([...board, ...tray, ...aside].map((tile) => tile.id)).size !== count) return null;

  // The status the rules give these tiles: won when nothing is left, lost
  // when the tray is full, else playing.
  if (status === "won" && count !== 0) return null;
  if (status === "lost" && tray.length !== TRAY_SIZE) return null;
  if (status === "playing" && (count === 0 || tray.length === TRAY_SIZE)) return null;

  if (!isObject(value.helpers)) return null;
  const helpers = {};
  for (const name of HELPERS) {
    const uses = value.helpers[name];
    if (uses !== 0 && uses !== 1) return null;
    helpers[name] = uses;
  }
  // Only Set aside lays tiles out, once per stage: while any lie there, its
  // use is gone. Else it could lay out more than the three places hold.
  if (aside.length > 0 && helpers.aside !== 0) return null;

  // last is the state before the last tap: the same stage, still being
  // played, and with no last of its own. A tap uses no helper, and every
  // helper clears last, so last has the helpers of now.
  let last = null;
  if (value.last !== null) {
    if (inner) return null;
    last = gameOf(value.last, true);
    if (!last || last.stage !== stage || last.status !== "playing") return null;
    if (HELPERS.some((name) => last.helpers[name] !== helpers[name])) return null;
  }

  return { stage, seed, board, tray, aside, helpers, last, status };
}

// The saved object, or an empty one when there is none or it cannot be read.
function read(storage) {
  try {
    const value = JSON.parse(storage.getItem(KEY));
    return isObject(value) ? value : {};
  } catch (error) {
    return {};
  }
}

// What is kept on the phone, each field checked on its own: { reached: 1,
// game: null, look: null, sound: true, vibration: true } when nothing usable
// is there.
export function load(storage) {
  const data = read(storage);
  return {
    reached: isWhole(data.reached, 1) ? data.reached : 1,
    game: gameOf(data.game, false),
    look: data.look === "light" || data.look === "dark" ? data.look : null,
    sound: typeof data.sound === "boolean" ? data.sound : true,
    vibration: typeof data.vibration === "boolean" ? data.vibration : true,
  };
}

// The deepest a kept field may be nested (section 8). Depth: a plain value (a
// string, a number, true, false or null) is 0, and an object or an array is
// one more than the deepest value inside it, so an empty one is 1. The game's
// own save nests 5 levels, so a whole save nests at most 101, far fewer than
// JSON.stringify writes before it runs out of stack. The limit does not ask
// JSON.stringify whether it can write a field: since Chrome 138 that answer
// can change with the other fields of the save.
const MAX_DEPTH = 100;

// Whether value is nested more than MAX_DEPTH levels deep. The walk counts
// levels from the top: the value itself, if it is an object or an array, is on
// level 1, what lies inside it on level 2, and so on. An object or an array on
// level n makes the value at least n deep, and the deepest one gives its
// depth; a plain value adds nothing, so only objects and arrays are listed.
// The walk stops at the first object or array past the limit, and it keeps a
// list of its own instead of calling itself, so that even a value nested
// 100,000 levels deep is measured without running out of stack.
function tooDeep(value) {
  const open = [];
  const list = (inner, level) => {
    if (typeof inner === "object" && inner !== null) open.push([inner, level]);
  };
  list(value, 1);
  while (open.length > 0) {
    const [item, level] = open.pop();
    if (level > MAX_DEPTH) return true;
    for (const inner of Array.isArray(item) ? item : Object.values(item)) list(inner, level + 1);
  }
  return false;
}

// The saved text parsed as JSON, when that gives an object (not null, not an
// array); else null.
function parsed(text) {
  try {
    const saved = JSON.parse(text);
    return isObject(saved) ? saved : null;
  } catch (error) {
    return null;
  }
}

// The fields of the saved object that are not the game's own, as [name, value]
// pairs in the order the parsed object gives them, each with the value
// JSON.parse gave it; JSON.stringify writes that value back (a number too
// large for JSON in the browser, such as 1e400, was read as Infinity and goes
// back as null; -0 goes back as 0). Broken text, or JSON that is not an object
// (null, an array, a number, a string), keeps nothing. A field nested more
// than MAX_DEPTH levels deep is left out; the others stay.
function othersIn(saved) {
  if (saved === null) return [];
  return Object.entries(saved).filter(([name, value]) => !FIELDS.includes(name) && !tooDeep(value));
}

// The stage reached that save writes: the one in data, or the one the saved
// object holds when both are whole numbers from 1 and that one is higher, so
// that a page whose stage reached is older, as a page left open while another
// page of the game went on, never writes it lower (design-v2_2.md, section 8).
function reachedOf(mine, saved) {
  const kept = saved === null ? undefined : saved.reached;
  return isWhole(mine, 1) && isWhole(kept, 1) && kept > mine ? kept : mine;
}

// Keeps the five fields of data on the phone (the stage reached never lower
// than the one kept, reachedOf), and with them every other field
// that the saved text holds when save begins, as it was read (othersIn): a
// later version of the game may have written it (a purchase, a setting), and
// an older copy must never wipe it. No other field of data is written. The
// object is built with Object.fromEntries, never by setting a field by a name
// read from the storage, so a field named __proto__ stays a plain field.
//
// Gives true when the save is written. Gives false, and writes nothing, when
// the storage is missing or cannot be read, when data cannot be written, or
// when the storage refuses the write (full, say); then the text under the key
// stays as it was, with every field it held: a refused write is never tried
// again with fewer fields.
export function save(storage, data) {
  try {
    const saved = parsed(storage.getItem(KEY));
    const own = FIELDS.map((name) => [name, name === "reached" ? reachedOf(data.reached, saved) : data[name]]);
    const others = othersIn(saved);
    storage.setItem(KEY, JSON.stringify(Object.fromEntries([...own, ...others])));
    return true;
  } catch (error) {
    return false;
  }
}
