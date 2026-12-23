// The soft sounds and the short vibrations of Mahjong Three (design-v1_9.md,
// section 9). Every sound is made here in code with Web Audio, as on
// looks-v1_2.html: there are no sound files. This file has no screen code,
// uses no document and imports nothing. app.js calls it at the moments of
// section 9 and never waits for it.
//
// Nothing sounds and nothing buzzes before the player's first touch: browsers
// refuse both before it and write a warning in the console (section 1, point
// 7). So a game that starts is silent until the first tap, and the first tap
// itself is silent too. A sound or a buzz the phone cannot make is simply left
// out: nothing here ever throws into the game.

let soundOn = true; // the switch Sound (section 8)
let vibrationOn = true; // the switch Vibration
let context = null; // the one AudioContext, made a moment after the first touch (make)
let master = null; // the one gain between all sounds and the speakers

let making = false; // whether the machinery is about to be made

const MAKE_LATER = 280; // ms: the machinery is made this long after the first touch, when its tile has landed
const LOUDNESS = 0.7; // the gain of master
const LEAD = 0.01; // s: every sound starts this long after the context's currentTime
const QUIET = 0.0001; // a part's gain before it rises and after it falls: an exponential ramp cannot reach 0
const RISE = 0.008; // s: a tone reaches its peak this soon, unless its recipe names another rise
const TAIL = 0.03; // s: a tone's oscillator stops this long after its gain has fallen
const HISS_PEAK = 0.35; // a hiss is loudest at this share of its length
const HISS_Q = 1.1; // how narrow the band of a hiss is

// The two switches, handed over by app.js at the start and after every use of
// either. From then on no new sound starts while Sound is off, and no new buzz
// while Vibration is off.
export function setSwitches(sound, vibration) {
  soundOn = sound === true;
  vibrationOn = vibration === true;
}

// Whether the player has touched the page yet. Where the browser cannot tell
// (it has no navigator.userActivation), this check is left out.
function touched() {
  const phone = globalThis.navigator;
  const activation = phone ? phone.userActivation : undefined;
  return !activation || activation.hasBeenActive === true;
}

// Makes the sound machinery: one AudioContext (webkitAudioContext where only
// that exists, on older iPhones), with one gain between all sounds and the
// speakers.
function make() {
  making = false;
  if (context || !soundOn) return;
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (typeof Context !== "function") return;
  try {
    context = new Context();
    master = context.createGain();
    master.gain.value = LOUDNESS;
    master.connect(context.destination);
  } catch (error) {
    context = null; // no sound on this phone now; the next touch tries again
    master = null;
  }
}

// The sound machinery, or null while Sound is off, before the first touch,
// while it is still to be made, or where the phone has no Web Audio. Making it
// can hold a freshly started browser up for a third of a second, so it is
// never made inside a tap: the first touch asks for it, it is made a moment
// later, once that tap has been shown, and the sounds begin with the next tap.
// It is resumed whenever it is found paused: a phone pauses it when the game
// goes to the background, an iPhone also during a call, and an iPhone starts
// it only inside a touch.
function audio() {
  if (!soundOn || !touched()) return null;
  if (!context) {
    if (!making) {
      making = true;
      setTimeout(make, MAKE_LATER);
    }
    return null;
  }
  if (context.state !== "running") {
    try {
      const resumed = context.resume();
      if (resumed && typeof resumed.catch === "function") resumed.catch(() => {});
    } catch (error) {
      // it stays paused; the next touch tries again
    }
  }
  return context;
}

// Wakes the sound machinery. app.js calls it from pointerdown and pointerup on
// the document, in the capture phase: an iPhone starts sound only inside a
// touch, and a phone counts a touch as the player's first only when the finger
// lifts. Does nothing while Sound is off or before the first touch.
export function wake() {
  audio();
}

// One tone: an oscillator of that wave at f Hz, gliding to f2 Hz over its
// length d when f2 is given, through a gain of its own that rises from quiet
// to its peak by t + rise (8 ms unless the recipe names another rise) and
// falls back to quiet by t + d. Times in seconds.
function tone(f, t, d, type = "sine", peak = 0.05, f2, rise = RISE) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(f, t);
  if (f2) oscillator.frequency.exponentialRampToValueAtTime(f2, t + d);
  gain.gain.setValueAtTime(QUIET, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + rise);
  gain.gain.exponentialRampToValueAtTime(QUIET, t + d);
  oscillator.connect(gain);
  gain.connect(master);
  oscillator.start(t);
  oscillator.stop(t + d + TAIL);
}

// A hiss: d seconds of white noise (every sample a random number from -1 to 1)
// through a band whose centre glides from f1 to f2 Hz, through a gain that
// rises from quiet to its peak at 35% of its length and falls back by t + d.
function hiss(t, d, peak, f1, f2) {
  const length = Math.floor(context.sampleRate * d);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) samples[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  const band = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  band.type = "bandpass";
  band.Q.value = HISS_Q;
  band.frequency.setValueAtTime(f1, t);
  band.frequency.exponentialRampToValueAtTime(f2, t + d);
  gain.gain.setValueAtTime(QUIET, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + d * HISS_PEAK);
  gain.gain.exponentialRampToValueAtTime(QUIET, t + d);
  source.connect(band);
  band.connect(gain);
  gain.connect(master);
  source.start(t);
  source.stop(t + d);
}

// Plays one sound of section 9 by its name: n is the step for "match" (the
// climbing chime) and the number of the star, 0, 1 or 2, for "star". Each
// recipe is the table's own: times counted from t, frequencies in Hz, a peak
// the loudest gain of its part.
export function sfx(name, n = 0) {
  if (!audio()) return;
  try {
    const t = context.currentTime + LEAD;
    switch (name) {
      case "lift": // the calmer tap of version 0.2: an octave lower, with a low triangle for body, each rising in 18 ms
        tone(523, t, 0.09, "sine", 0.035, undefined, 0.018);
        tone(784, t, 0.07, "sine", 0.01, undefined, 0.018);
        tone(262, t, 0.08, "triangle", 0.012, undefined, 0.018);
        break;
      case "land": // a fourth lower, rising in 12 ms, with a soft sine an octave below for the knock
        tone(392, t, 0.11, "triangle", 0.045, 294, 0.012);
        tone(196, t, 0.06, "sine", 0.015);
        break;
      case "match": {
        const b = 784 * 2 ** ((Math.min(n, 6) * 2) / 12); // a whole tone higher at each step, up to an octave at step 6
        [1, 1.26, 1.5].forEach((m, i) => tone(b * m, t + 0.06 * i, 0.24, "sine", 0.05));
        tone(b * 3, t + 0.14, 0.16, "sine", 0.014);
        break;
      }
      case "blocked":
        tone(220, t, 0.07, "triangle", 0.035, 196);
        break;
      case "undo":
        tone(784, t, 0.09, "sine", 0.04, 523);
        break;
      case "aside":
        tone(523, t, 0.1, "sine", 0.04, 784);
        break;
      case "shuffle":
        hiss(t, 0.34, 0.05, 600, 3200);
        tone(659, t + 0.22, 0.12, "sine", 0.02);
        break;
      case "warn":
        tone(294, t, 0.1, "triangle", 0.05);
        tone(294, t + 0.16, 0.1, "triangle", 0.05);
        break;
      case "full":
        tone(392, t, 0.18, "triangle", 0.06, 370);
        tone(311, t + 0.18, 0.32, "triangle", 0.06, 294);
        break;
      case "win":
        [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, t + 0.085 * i, 0.32, "sine", 0.05));
        tone(2637, t + 0.4, 0.2, "sine", 0.016);
        tone(3136, t + 0.46, 0.2, "sine", 0.014);
        break;
      case "star":
        tone(1568 * 2 ** ((n * 4) / 12), t, 0.16, "sine", 0.03);
        break;
      case "deal":
        for (let i = 0; i < 6; i += 1) tone(700 + 90 * i, t + 0.07 * i, 0.04, "sine", 0.012);
        break;
      case "button":
        tone(880, t, 0.04, "sine", 0.025);
        break;
      default:
        break; // no sound of that name
    }
  } catch (error) {
    // a sound the phone cannot make now is left out; the game goes on
  }
}

// Asks the phone for one vibration: a time in ms, or a list of times (on, off,
// on and so on). Nothing happens while Vibration is off, where the phone has
// no navigator.vibrate (iPhones cannot vibrate from a web page), or before
// the first touch. An error from the phone is swallowed.
export function buzz(pattern) {
  const phone = globalThis.navigator;
  if (!vibrationOn || !phone || typeof phone.vibrate !== "function" || !touched()) return;
  try {
    phone.vibrate(pattern);
  } catch (error) {
    // the phone refused; nothing happens
  }
}
