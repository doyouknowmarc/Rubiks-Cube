# Cube — scan, solve, understand

A web app that reads a Rubik's Cube through your phone's camera, walks you
through solving it, and explains why the algorithms work.

Three parts, one shared foundation:

- **Scan** — six photographs, one per face, turned into a cube state
- **Solve** — a layer-by-layer solution you can follow, or a 20-move machine one
- **Learn** — what actually happens to the pieces when you turn a face

## Running it

```bash
pnpm install
```

```bash
pnpm dev
```

Then open <http://localhost:5173>.

### Using the camera on your phone

`getUserMedia` requires a **secure context**. `localhost` counts as secure; the
LAN address you would use from a phone does not — and the failure mode is
confusing, because `navigator.mediaDevices` is simply absent rather than
prompting for permission. So on-device testing needs HTTPS.

Either add a dev certificate:

```bash
pnpm add -D vite-plugin-mkcert
```

...and register it in `vite.config.ts`, or put a tunnel in front of the dev
server:

```bash
pnpm dlx localtunnel --port 5173
```

Everything except the camera works fine over plain HTTP, including the whole
solver and the teaching site. The Solve page takes a cube state in its URL
(`#/solve?cube=<54 letters>`) and the net is fully hand-editable, so you can
develop and test the entire app without a camera at all.

## Tests

```bash
pnpm test
```

155 tests. The ones worth knowing about:

- **Cross-validation against `cubejs`** — our move tables are checked against an
  independent implementation on 2000 random scrambles. A single transposed index
  in any table would show up immediately.
- **10,000-scramble solver fuzz** — every solution is verified by replaying it
  through the engine, not by trusting the solver's own claim that it finished.
- **The commutator law, by exhaustive search** — over every short sequence pair,
  a support overlap of 0, 1 or 2 pieces produces an effect on exactly 0, 3 or 6
  pieces respectively.
- **The teaching site's claims** — every statement the site makes about an
  algorithm is asserted against the engine. See below.

## How it fits together

```
src/
  cube/            the engine — no UI, no DOM
    cubie.ts       8 corners + 12 edges as permutation + orientation
    facelets.ts    54 stickers <-> 20 pieces
    moves.ts       notation, inversion, commutators, conjugates
    validate.ts    the six solvability laws
    analysis.ts    diff two states -> exactly which pieces moved
    solvers/
      beginner.ts  seven named stages -> SolveStep[]
      kociemba.ts  two-phase, via cubejs, in a Web Worker
  render/          three.js cube with animated turns and piece highlighting
  scan/            camera capture, colour science, balanced-assignment classifier
  guide/           live camera overlay
  learn/           the teaching site
  ui/              pages
```

### The engine is colour-agnostic

Stickers are named by the face they belong to on a solved cube (`U`, `R`, `F`,
`D`, `L`, `B`), never by colour. Only the renderer and the scanner know that `D`
is white. Someone with a Japanese-scheme cube can change `DEFAULT_SCHEME` in
`cube/constants.ts` and nothing else.

White is on the **bottom** in the default scheme. The solver builds the D layer
first, so putting white there makes its output read as the conventional "start
with the white cross".

## Three decisions worth explaining

### Two solvers, because shortest is not best

The beginner solver takes around 120 moves. Kociemba's two-phase method takes
about 20. These are not competing implementations of the same thing — they solve
different problems. The machine's answer is shorter and completely opaque: it
does not build layers, so watching it teaches you nothing and the cube appears to
get worse before it is suddenly done. The human method is six times longer and
every move belongs to a stage you can name.

The beginner solver returns structured `SolveStep`s rather than a move string —
stage, case name, the algorithm used, and which pieces moved. That single type
feeds the app's step-by-step UI, the teaching site's worked examples, and the
tests. Written once, used three times.

### The scanner classifies all 54 stickers at once

Deciding each sticker's colour independently is the obvious approach and it fails
in exactly the conditions people scan in — warm indoor light, a lamp to one side.
Red and orange collapse together; so do white and yellow.

Instead the scanner waits until all six faces are captured, then solves a single
global assignment problem, using three facts that per-sticker classification
throws away: the six centres *are* the six colours (measured on this cube, under
this light); there are exactly nine of each; and a sticker that fits orange
poorly is thereby better evidence for red. The reference colours are then
refined as the mean of their nine assigned patches and the assignment re-run —
balanced k-means, essentially.

Measured over 1000 synthetic scans under realistic indoor light: **98.7% of scans
come back completely correct, 99.95% of individual stickers.** Under extreme
side-lighting it degrades, and it says so — every sticker carries a confidence
score, low-confidence ones are flagged in the UI, and the net is always
hand-editable. A scanner that is silently wrong 1% of the time is worse than one
that is wrong 5% of the time and tells you.

### The AR is 2D, deliberately

Arrows welded to the cube in 3D needs per-frame corner detection and pose
estimation, and a small textureless self-occluding object in moving fingers
defeats it. Almost no shipping cube app actually does this.

There is a much better trick available. **Centre stickers never move relative to
each other**, so the colour of the centre sticker facing the camera names the
visible face outright — one lookup per frame, no tracking, no drift, no failure
modes. The overlay uses that to draw a rotation arrow in screen space, and to
tell you which way to turn the cube when you are looking at the wrong face.

## The teaching site cannot lie

Every claim the site makes about an algorithm — how many pieces it disturbs, its
order, whether it is a pure 3-cycle, whether it leaves the lower layers
untouched — is computed by the engine at render time and asserted in
`tests/learn.test.ts` at build time. Nothing is typed out by hand.

This is not a hypothetical safeguard. Writing the commutator chapter turned up
that **Niklas** (`R U' L' U R' U' L U`) twists all three corners it cycles,
contradicting several published descriptions of it as a pure 3-cycle. The chapter
now says so, and the test suite is why.

## Notes

- `patches/cubejs.patch` fixes an ESM incompatibility in `cubejs`: two of its
  files do `this.Cube || require('./cube')`, and top-level `this` is
  `module.exports` under CommonJS but `undefined` under ESM, so the bundled
  version throws. The patch makes that check safe.
- The project path contains a space, which trips up some shell tooling. Quote
  paths in any scripts you add.
