# Cubeflow

A focused, visual learning site for the 3×3 Rubik's Cube. It teaches a complete
picture-led eight-step beginner method, provides a gentle path into CFOP, keeps a compact
algorithm notebook, and includes a local practice timer.

[Try Cubeflow in your browser](https://doyouknowmarc.github.io/Rubiks-Cube/)

I built Cubeflow while learning to solve the cube myself. Here is one of my solves in under three minutes:
[Watch me solve it on YouTube](https://youtu.be/X4A0l87GzbQ)

The site is deliberately static and private: there is no account, camera,
scanner, chat, backend, or analytics. Learning progress and solve times stay in
the browser's local storage.

## A look inside

### Learn at your own pace

Work through eight picture-led steps. Each lesson explains how to hold the cube,
shows the target state, and lays out the moves in order. No animation to keep up
with—just keep the guide beside your cube.

![The beginner guide showing the yellow-cross lesson, cube target, holding instructions, and checkpoint](docs/screenshots/learn.jpg)

### Practise with an interactive cube

Switch to the separate practice page when you want to see the turns. Start with
a prepared scramble or enter your own cube's stickers, then advance one move at
a time or play the sequence slowly.

![Guided practice with a scrambled 3D cube, manual cube entry, and step-by-step playback controls](docs/screenshots/practice.jpg)

### Keep useful algorithms close

Search by name or moves, filter beginner and CFOP cases, and inspect each
algorithm on a draggable 3D cube. Playback pace is adjustable; move highlighting
is optional.

![The algorithm library with category filters, beginner sequences, and a 3D preview of a right-corner insertion](docs/screenshots/algorithms.jpg)

### Build a solving habit

Use fresh scrambles and a spacebar- or touch-controlled timer. Solve history,
averages, and personal bests stay in your browser.

<img src="docs/screenshots/timer.jpg" alt="The practice timer with a scramble, a large start area, solve statistics, and an empty history" width="420" />

## What is included

- A static, picture-led eight-step beginner guide
- A separate interactive practice page with persistent progress and manual cube entry
- Interactive 3D cubes with draggable views and move-by-move playback
- A notation guide built into the learning page
- A staged speedcubing path: bottom cross, intuitive F2L, 2-look OLL and PLL
- A searchable beginner/CFOP algorithm notebook
- A spacebar- and touch-friendly timer with scrambles, averages, personal best,
  and recent solve history
- Responsive layouts for desktop and mobile

The original cube engine and Three.js renderer remain the technical foundation.
The former scanner, AR, and automated-solver screens are no longer part of the
application bundle.

## Run locally

```bash
pnpm install
pnpm dev
```

Open <http://localhost:5173>.

## Quality checks

```bash
pnpm test
pnpm build
```

The test suite covers the cube model, move algebra, facelets, solvability laws,
algorithm analysis, and 3D geometry. The production build is written to `dist/`.

## Publish to GitHub Pages

The Vite build uses relative asset paths and hash-based navigation, so it works
from a repository subpath without server-side routing.

1. Push the project to a GitHub repository whose default branch is `main`.
2. In the repository, open **Settings → Pages**.
3. Set **Source** to **GitHub Actions**.
4. Push to `main`, or run the “Deploy Cubeflow to GitHub Pages” workflow manually.

Every push to `main` automatically runs the tests, builds the site, and publishes
only `dist/`. A failing test or build prevents deployment. Other branches do not
publish. No build output needs to be committed, and no personal access token is
needed in repository secrets.

Repository: <https://github.com/doyouknowmarc/Rubiks-Cube>

Site: <https://doyouknowmarc.github.io/Rubiks-Cube/>

### What belongs in Git

Keep the application source, tests, dependency lockfile, cubejs patch, build
configuration, documentation, and Pages workflow. Dependencies (`node_modules/`),
build output (`dist/`), generated caches, local editor settings, logs, and private
environment files are ignored. Tests and source files stay in the repository;
they are not uploaded as part of the Pages site.

The app screenshots in `docs/screenshots/` illustrate this README. They are kept
in Git, but are not included in the website build.

## Project map

```text
src/
  cube/                    tested cubie model and move engine
  render/                  interactive Three.js cube
  learn/
    StaticGuide.tsx        picture-led eight-step learning guide
    BeginnerGuide.tsx      interactive practice lessons
    GuidedSolve.tsx        mixed-cube practice and manual cube entry
    SpeedGuide.tsx         CFOP progression
    AlgorithmLibrary.tsx   searchable algorithm notebook
    CubeLesson.tsx         shared move-by-move cube player
  timer/PracticeTimer.tsx  practice timer and local solve history
```
