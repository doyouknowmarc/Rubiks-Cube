# Cubeflow

A focused, visual learning site for the 3×3 Rubik's Cube. It teaches a complete
seven-step beginner method, provides a gentle path into CFOP, keeps a compact
algorithm notebook, and includes a local practice timer.

The site is deliberately static and private: there is no account, camera,
scanner, chat, backend, or analytics. Learning progress and solve times stay in
the browser's local storage.

## What is included

- A seven-step beginner journey with persistent progress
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

The included workflow builds the site and publishes `dist/`.

## Project map

```text
src/
  cube/                    tested cubie model and move engine
  render/                  interactive Three.js cube
  learn/
    BeginnerGuide.tsx      seven-step learning journey
    SpeedGuide.tsx         CFOP progression
    AlgorithmLibrary.tsx   searchable algorithm notebook
    CubeLesson.tsx         shared move-by-move cube player
  timer/PracticeTimer.tsx  practice timer and local solve history
```
