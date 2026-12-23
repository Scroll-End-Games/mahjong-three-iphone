// What each tile's bitmap is drawn from (design-v2_13.md, section 7, "Drawn
// once, as bitmaps" and "The colour classes"). The game draws each of the
// fourteen tiles once as a bitmap, whole: its face, its thick edge, its soft
// shadow and its picture of tiles.js; and once the back that a hidden tile
// shows. Every tile of a kind shows that bitmap: a bitmap is drawn once, and
// after that the browser only copies it, so a tile may be drawn as richly as
// we like and costs nothing while the game is played.
//
// tileSvg(svg, colours, filter, size) writes one whole tile as an SVG of its
// own, and with null for the picture the back of a hidden tile. The five hues
// of a picture run from a lighter shade at the top to a deeper one at the
// bottom, like enamel; every other class is one flat colour. TILE is the
// table of the colours of the tile itself, HUES of the five lighter shades,
// and ART says where the drawing lies around the face.
//
// CLASSES is the table of picture classes: each of the 18 colour classes a
// shape may carry, with the variable of style.css that colours it.
// pictureSvg(svg, colours, filter, size) writes one picture as an SVG of its
// own: its shapes as tiles.js holds them, each class written out as the colour
// that `colours` gives its variable, and its own copy of the paper filter.
// Since 0.5.0 only the tools in _tools/ and the tests use it, no longer the game.
// bitmapSize(face, ratio) is the size of a bitmap, in device pixels.
//
// No colour is written out here: app.js reads each one from the variables of
// style.css while the game runs, and copies the filter from index.html. No
// screen code, no document and nothing imported, so that node --test checks
// it. Nothing can change the table by mistake: it is frozen.

export const CLASSES = Object.freeze({
  red: "--pic-red",
  "red deep": "--pic-red-deep",
  "red lite": "--pic-red-lite",
  blue: "--pic-blue",
  "blue deep": "--pic-blue-deep",
  "blue lite": "--pic-blue-lite",
  yellow: "--pic-yellow",
  "yellow deep": "--pic-yellow-deep",
  "yellow lite": "--pic-yellow-lite",
  green: "--pic-green",
  "green deep": "--pic-green-deep",
  "green lite": "--pic-green-lite",
  black: "--pic-black",
  "black deep": "--pic-black-deep",
  "black lite": "--pic-black-lite",
  face: "--face",
  shine: "--shine",
  shade: "--shade",
});

// The lighter shade at the top of a picture's five hues; its class in CLASSES
// is the shade at the bottom.
export const HUES = Object.freeze({
  red: "--pic-red-hi",
  blue: "--pic-blue-hi",
  yellow: "--pic-yellow-hi",
  green: "--pic-green-hi",
  black: "--pic-black-hi",
});

// The colours of the tile itself: its face from the top down, the light and
// the shade along the rim of the face, its edge in three layers from the top
// down, its soft shadow; and the back of a hidden tile, with its line and mark.
export const TILE = Object.freeze({
  faceHi: "--face-hi",
  face: "--face",
  faceLo: "--face-lo",
  rimHi: "--rim-hi",
  rimLo: "--rim-lo",
  edgeHi: "--edge-hi",
  edge: "--edge",
  edgeLo: "--edge-lo",
  drop: "--drop",
  backHi: "--back-hi",
  back: "--back",
  backRim: "--back-rim",
  backMark: "--back-mark",
});

// Where the drawing of a tile lies around its face, as shares of the face: it
// begins this far left of the face and this far above it, and is this large;
// the rest is room for the edge and the shadow. style.css places the image so.
export const ART = Object.freeze({ left: 0.18, top: 0.08, size: 1.36 });

// The frame of a picture (section 7, "The paper shadow"): as large as the
// face, with the picture's 48 box in its middle 74%, as on the tile, so that
// the card and its shadow can reach past the box.
const BOX = 48;
const FRAME = BOX / 0.74; // 64.86486486486487
const PAD = (FRAME - BOX) / 2; // 8.432432432432435
const CLOSE = "</svg>";

// A value written into an attribute: these four can never break the markup.
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The colour of one class, in the look that `colours` holds.
function colourOf(cls, colours) {
  const name = cls.trim().split(/\s+/).join(" ");
  if (!Object.prototype.hasOwnProperty.call(CLASSES, name)) throw new Error(`bitmaps.js: "${cls}" is not a colour class`);
  const value = colours[CLASSES[name]];
  if (typeof value !== "string") throw new Error(`bitmaps.js: no value is given for ${CLASSES[name]}`);
  return value;
}

// A picture of tiles.js as an SVG of its own, `size` pixels wide and high: the
// opening tag, the filter in <defs>, the picture's string with every class
// written out as its colour, and </svg>. Everything else of the string stays
// as it is, byte for byte.
export function pictureSvg(svg, colours, filter, size) {
  if (typeof svg !== "string" || !svg.startsWith("<svg") || !svg.endsWith(CLOSE)) throw new Error("bitmaps.js: not a picture of tiles.js");
  if (!Number.isInteger(size) || size < 1) throw new Error("bitmaps.js: the size is not a whole number of pixels");
  const picture = svg.slice(svg.indexOf(">") + 1, svg.length - CLOSE.length);
  const painted = picture.replace(/(\s)class="([^"]*)"/g, (all, space, cls) => `${space}color="${escape(colourOf(cls, colours))}"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-PAD} ${-PAD} ${FRAME} ${FRAME}"><defs>${filter}</defs>${painted}${CLOSE}`;
}

// A picture's shapes painted for a tile: each class is written out where its
// shapes ask for it, the five hues as their gradient, every other class as its
// colour. Shapes, order and places stay as tiles.js holds them.
function paint(picture, colours) {
  const open = []; // the class each open group gives to what lies in it
  return picture.replace(/<(\/?)([a-z]+)([^<>]*?)(\/?)>/g, (tag, closing, name, attributes, self) => {
    if (closing) {
      if (name === "g") open.pop();
      return tag;
    }
    const own = / class="([^"]*)"/.exec(attributes);
    const cls = own ? own[1].trim().split(/\s+/).join(" ") : open.length > 0 ? open[open.length - 1] : null;
    if (name === "g" && !self) open.push(cls);
    const painted = attributes.replace(/ class="[^"]*"/, "").replace(/currentColor/g, () => {
      if (cls === null) throw new Error("bitmaps.js: a shape is painted without a colour class");
      const colour = colourOf(cls, colours); // throws for a class that is not in the table
      return Object.prototype.hasOwnProperty.call(HUES, cls) ? `url(#${cls})` : escape(colour);
    });
    return `<${name}${painted}${self}>`;
  });
}

// A whole tile as an SVG of its own, `size` pixels wide and high, in units of
// a hundredth of the face: the soft shadow, the edge in three layers, the face
// with its rim, and the picture in the middle of it; or, with svg null, the
// back of a hidden tile, with a thin line and three small tiles as its mark.
const PIC = 88; // the picture's 48 box, in hundredths of the face
const CORNER = 17; // the corner of the face
const EDGES = [["edgeLo", 13], ["edge", 9.2], ["edgeHi", 4.6]]; // each layer, and how far below the face it reaches
const MARKS = [[50, 35.5], [35.5, 58.5], [64.5, 58.5]]; // the middles of the back's three small tiles
export function tileSvg(svg, colours, filter, size) {
  if (svg !== null && (typeof svg !== "string" || !svg.startsWith("<svg") || !svg.endsWith(CLOSE))) throw new Error("bitmaps.js: not a picture of tiles.js");
  if (!Number.isInteger(size) || size < 1) throw new Error("bitmaps.js: the size is not a whole number of pixels");
  const of = (name) => {
    if (typeof colours[name] !== "string") throw new Error(`bitmaps.js: no value is given for ${name}`);
    return escape(colours[name]);
  };
  const run = (id, stops, extra = 'x1="0" y1="0" x2="0" y2="100"') =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${extra}>${stops.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join("")}</linearGradient>`;
  const sheet = (y, colour, more = "") => `<rect x="0" y="${y}" width="100" height="100" rx="${CORNER}" fill="${colour}"${more}/>`;
  const box = -ART.left * 100;
  const defs = [
    '<filter id="soft" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="4.2"/></filter>',
    svg === null
      ? run("ground", [[0, of(TILE.backHi)], [1, of(TILE.back)]])
      : run("ground", [[0, of(TILE.faceHi)], [0.5, of(TILE.face)], [1, of(TILE.faceLo)]]),
    svg === null
      ? run("rim", [[0, of(TILE.backRim)], [1, of(TILE.back)]])
      : run("rim", [[0, of(TILE.rimHi)], [0.45, of(TILE.rimHi)], [1, of(TILE.rimLo)]]),
    // the hues run over the picture's own box of 48
    ...(svg === null ? [] : Object.keys(HUES).map((hue) => run(hue, [[0, of(HUES[hue])], [1, of(CLASSES[hue])]], 'x1="0" y1="6" x2="0" y2="42"'))),
  ];
  const body = [
    `<rect x="3" y="17" width="94" height="100" rx="${CORNER}" fill="${of(TILE.drop)}" filter="url(#soft)"/>`,
    ...EDGES.map(([name, y]) => sheet(y, of(TILE[name]))),
    sheet(0, "url(#ground)"),
    `<rect x="1.4" y="1.4" width="97.2" height="97.2" rx="${CORNER - 1.4}" fill="none" stroke="url(#rim)" stroke-width="2.8"/>`,
  ];
  if (svg === null) {
    body.push(`<rect x="11" y="11" width="78" height="78" rx="10" fill="none" stroke="${of(TILE.backMark)}" stroke-width="2.4"/>`);
    MARKS.forEach(([x, y]) => body.push(`<rect x="${x - 9}" y="${y - 9}" width="18" height="18" rx="4.5" fill="${of(TILE.backMark)}"/>`));
  } else {
    defs.push(filter);
    const picture = svg.slice(svg.indexOf(">") + 1, svg.length - CLOSE.length);
    body.push(`<g transform="translate(${(100 - PIC) / 2} ${(100 - PIC) / 2}) scale(${PIC / BOX})">${paint(picture, colours)}</g>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box} ${-ART.top * 100} ${ART.size * 100} ${ART.size * 100}"><defs>${defs.join("")}</defs>${body.join("")}${CLOSE}`;
}

// The size of a bitmap: the face (in CSS pixels) times 1.12, the most a board
// tile grows in its flight (section 6, move 2), times the device's pixels per
// CSS pixel, rounded up to a whole pixel. Worked out in this order, so that a
// 50 px face at a ratio of 3 gives 168, where 50 * 1.12 * 3 would give 169.
export function bitmapSize(face, ratio) {
  return Math.ceil(face * ratio * 112 / 100);
}
