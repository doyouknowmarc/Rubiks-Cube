/**
 * The teaching curriculum.
 *
 * Chapters are data rather than prose-in-JSX so that every factual claim about
 * an algorithm — which pieces it moves, how many it disturbs, what its order is
 * — can be *computed* by the engine at render time and *checked* by the test
 * suite at build time. Nothing here states what an algorithm does; it names the
 * algorithm and lets the engine say.
 *
 * That matters more than it might appear. Hand-written cube documentation is
 * notoriously unreliable: claims like "this 3-cycles three corners" get copied
 * between guides for years while being quietly wrong about orientation. While
 * writing this very file, `Niklas` turned out to twist all three corners it
 * cycles, contradicting several sources that call it a pure 3-cycle. The test
 * suite caught it because the claim was checked rather than repeated.
 */

export interface Demo {
  /** Algorithm in standard notation. */
  readonly algorithm: string
  readonly caption: string
  /**
   * What the engine must report about this algorithm, checked in
   * `tests/learn.test.ts`. Omitted fields are not asserted.
   */
  readonly expect?: {
    /** Exact number of pieces disturbed. */
    readonly pieces?: number
    /** How many times it must repeat before the cube returns to start. */
    readonly order?: number
    /** Must be a pure 3-cycle: three pieces permuted, correctly oriented. */
    readonly pureThreeCycle?: boolean
    /** Must leave the bottom two layers completely untouched. */
    readonly lastLayerSafe?: boolean
  }
}

export interface Section {
  readonly heading?: string
  readonly body: readonly string[]
  readonly demos?: readonly Demo[]
  /** A pulled-out point worth pausing on. */
  readonly aside?: string
}

export interface Chapter {
  readonly id: string
  readonly number: number
  readonly title: string
  readonly summary: string
  readonly sections: readonly Section[]
}

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'pieces',
    number: 1,
    title: 'It is twenty pieces, not fifty-four stickers',
    summary:
      'Almost everything confusing about the cube dissolves once you stop seeing coloured squares and start seeing solid pieces that move.',
    sections: [
      {
        body: [
          'A Rubik\'s Cube looks like fifty-four coloured stickers. That is the single most misleading thing about it, and it is why the puzzle feels impossible at first: fifty-four things that can each apparently be anywhere is far too much to hold in your head.',
          'Take one apart and you find something much smaller. There are twenty-six little cubes, and six of them — the centres — are screwed to a spindle. They spin in place but they never travel. The white centre is always opposite the yellow centre. Always. Nothing you do with your hands can change that.',
          'So the centres are not pieces to be solved. They are the **frame of reference**. They are what makes "the white face" a meaningful phrase at all: the white face is wherever the white centre is, and it is wherever it has always been.',
          'That leaves twenty pieces that actually move. Eight **corners**, each carrying three stickers. Twelve **edges**, each carrying two. And here is the thing that changes everything:',
        ],
        aside:
          'A turn never repaints a sticker. It picks up whole pieces and puts them down somewhere else. The three stickers on a corner are glued to that corner forever.',
      },
      {
        body: [
          'This immediately rules out most of what you might have worried about. There is no such thing as a white-white-white corner, because no corner has three white stickers. The corner carrying white, red and green exists exactly once, and there is exactly one place it belongs — the spot where the white, red and green centres meet. You do not have to search for the right sticker. You have to find one specific solid object and put it in one specific hole.',
          'Watch a single turn and count. A quarter turn of one face moves four corners and four edges: eight pieces, and the centre of that face just spins where it is.',
        ],
        demos: [
          {
            algorithm: 'R',
            caption: 'One quarter turn: eight pieces move, the centre only spins.',
            expect: { pieces: 8, order: 4 },
          },
        ],
      },
      {
        body: [
          'From here on, "solving the cube" means one thing: getting twenty pieces back into their own homes, the right way up. Not fifty-four stickers. Twenty pieces.',
        ],
      },
    ],
  },

  {
    id: 'position-orientation',
    number: 2,
    title: 'Position and orientation are different problems',
    summary:
      'A piece can be in exactly the right place and still be wrong. Separating "where" from "which way round" is what makes the cube tractable.',
    sections: [
      {
        body: [
          'Put the white-red-green corner into the corner where white, red and green meet. Is it solved? Not necessarily. It could be sitting in exactly the right hole with white pointing sideways instead of up. Right place, wrong way round.',
          'So each piece has two independent things wrong with it: **where it is** and **which way it is facing**. Cubers call these *permutation* and *orientation*, and almost every algorithm you will ever learn attacks one while carefully not disturbing the other.',
          'A corner has three stickers, so it has three ways to sit in its hole: correct, twisted one third clockwise, or twisted one third anticlockwise. An edge has two stickers, so it is either right or flipped. That is all.',
        ],
      },
      {
        body: [
          'This is exactly how the solver in this app stores a cube. Not as fifty-four letters, but as four short lists: which corner is in each corner slot, how twisted each one is, which edge is in each edge slot, and whether each one is flipped. Twenty pieces, forty numbers.',
          'Once you can name a piece\'s position and orientation separately, you can start asking useful questions — like "is there a sequence that twists this corner and changes nothing else?". Chapter 6 answers that one, and the answer is surprising.',
        ],
        demos: [
          {
            algorithm: "R U R' U'",
            caption:
              'The "sexy move". Notice it both moves pieces and leaves some twisted — position and orientation get tangled together, which is precisely the difficulty.',
            expect: { pieces: 7, order: 6 },
          },
        ],
      },
    ],
  },

  {
    id: 'sequences-repeat',
    number: 3,
    title: 'Every sequence eventually comes home',
    summary:
      'Repeat any sequence of moves enough times and the cube returns to exactly where it started. This is not a curiosity — it is the structural fact the whole puzzle rests on.',
    sections: [
      {
        body: [
          'Here is a claim that sounds false. Pick any sequence of moves at all. Perform it over and over. You will always, without exception, arrive back at the position you started from.',
          'Try it with a single turn: four quarter turns of one face and you are obviously back. Fine. Now try the "sexy move", `R U R\' U\'`, which visibly wrecks the cube. Do it six times. The cube is exactly as it was.',
        ],
        demos: [
          {
            algorithm: "R U R' U'",
            caption: 'Order 6: six repetitions and everything is back.',
            expect: { order: 6 },
          },
          {
            algorithm: 'R U',
            caption:
              'Order 105. Just two moves, but it takes a hundred and five repetitions to come home.',
            expect: { order: 105 },
          },
        ],
      },
      {
        body: [
          'The number of repetitions needed is called the **order** of the sequence. `R U R\' U\'` has order 6; `R U` has order 105. No sequence on a 3x3 cube has an order above 1260.',
          'Why is this guaranteed? Because there are only finitely many positions — a lot, but finitely many — and every move is reversible. Keep applying the same sequence and you are walking a path through a finite set of positions where each step is determined by the last. Such a walk must eventually revisit somewhere. And because every move can be undone, the first place it revisits has to be the start.',
        ],
        aside:
          'This is what mathematicians mean when they say the cube forms a *group*: a set of moves you can compose, each with an inverse, where composition never takes you outside the set. Everything in the next two chapters is a consequence.',
      },
      {
        body: [
          'The practical payoff is immediate. If repeating a sequence must eventually return home, then it must pass through interesting positions on the way — and some of those positions are useful. The classic beginner trick for the first layer is exactly this: put a corner above its slot, then repeat one short sequence until the corner happens to drop in correctly. It cannot fail, because it cannot loop forever.',
        ],
      },
    ],
  },

  {
    id: 'commutators',
    number: 4,
    title: 'Commutators: how to move three pieces and nothing else',
    summary:
      'The central trick of the entire puzzle. If two sequences overlap in exactly one piece, combining them in a specific way disturbs exactly three pieces — and this is provable, not approximate.',
    sections: [
      {
        body: [
          'Here is the real question. Late in a solve you have most of the cube finished and three pieces in the wrong places. You need a sequence that fixes those three and leaves the other seventeen exactly as they are. Where does such a sequence come from? People do not discover these by trial and error. There is a construction.',
          'It is called a **commutator**, and it is written `[A, B] = A B A\' B\'`. In words: do A, do B, undo A, undo B.',
          'At first glance this should do nothing at all — surely the undos cancel the dos? And if A and B touched completely separate parts of the cube, that is exactly what would happen.',
        ],
        demos: [
          {
            algorithm: "R L R' L'",
            caption:
              '[R, L]. The right and left faces share no pieces at all, so everything cancels and the cube is untouched.',
            expect: { pieces: 0 },
          },
        ],
      },
      {
        heading: 'The overlap is the whole mechanism',
        body: [
          'Now make A and B overlap in exactly **one** piece.',
          'Do A. Do B — this quietly swaps out one of the pieces A was holding. Now undo A. Everywhere except that one shared piece, the undo works perfectly and cancels. But A\' cannot put back a piece that is no longer there; instead it puts back whatever B left in its place. Undo B, and the same thing happens once more.',
          'The result: everything outside the overlap cancels exactly, and a tiny, controlled disturbance is left behind. Not approximately — exactly.',
        ],
        demos: [
          {
            algorithm: "U R2 U' L2 U R2 U' L2",
            caption:
              'Supports overlapping in one piece. The result disturbs exactly three pieces, cleanly, with no twists.',
            expect: { pieces: 3, pureThreeCycle: true },
          },
        ],
      },
      {
        heading: 'A law you can check',
        body: [
          'This is not a vague heuristic. Search every short commutator on the cube and a precise pattern appears. Write |overlap| for the number of pieces both halves touch:',
          '**|overlap| = 0 → exactly 0 pieces disturbed.** The commutator is the identity.',
          '**|overlap| = 1 → exactly 3 pieces disturbed.** Never 2, never 4. Always 3.',
          '**|overlap| = 2 → exactly 6 pieces disturbed.**',
          'The test suite for this app verifies all three by exhaustive search over every short sequence pair. Beyond an overlap of two the neat pattern breaks down, because the shared pieces begin to interfere with each other, but the general bound |disturbed| ≤ 3 × |overlap| continues to hold.',
        ],
        aside:
          'Three is the floor. Chapter 6 shows that disturbing exactly two pieces is impossible on a Rubik\'s Cube — so a one-piece overlap gives you the smallest change the puzzle physically permits. That is why commutators are the tool for building algorithms by hand.',
      },
      {
        heading: 'Overlap too much and you get a mess',
        body: [
          'The converse is just as instructive. Choose two sequences that share most of their pieces and the commutator sprawls.',
        ],
        demos: [
          {
            algorithm: "R' F R U R' F' R U'",
            caption:
              '[R\' F R, U]. These two halves share five pieces, and the result is a sprawl of cycles rather than a usable tool.',
            expect: { pieces: 9 },
          },
        ],
      },
      {
        heading: 'What this means for the algorithms you memorise',
        body: [
          'Nearly every algorithm in every beginner method is a commutator, or something very close to one, wearing a disguise. The `R U R\' U\'` you learn first is literally `[R, U]` — a commutator whose two halves overlap heavily, which is exactly why it disturbs seven pieces rather than three and why you have to repeat it.',
          'The clean last-layer algorithms are the ones built from a single-piece overlap. Compare these two: both are eight or nine moves, and one is a precision instrument while the other is a hammer.',
        ],
        demos: [
          {
            algorithm: "R' F R' B2 R F' R' B2 R2",
            caption:
              'A pure corner 3-cycle. Rotates three corners, correctly oriented, and touches nothing else in the cube.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
          {
            algorithm: "R U' L' U R' U' L U",
            caption:
              'Niklas. It cycles three corners — but leaves all three twisted. Many guides call this a pure 3-cycle. It is not, and the engine says so.',
            expect: { pieces: 3, pureThreeCycle: false },
          },
        ],
      },
    ],
  },

  {
    id: 'conjugates',
    number: 5,
    title: 'Conjugates: aiming a tool at a different target',
    summary:
      'A commutator works in one fixed spot. A conjugate points it anywhere you like: set up, act, undo the setup.',
    sections: [
      {
        body: [
          'A commutator gives you a small, precise effect — but in one particular place on the cube. What if the three pieces you need to fix are somewhere else?',
          'You move them. Shift the pieces you care about into the place where your tool works, fire the tool, then put everything back. Written down: `A B A\'`, where A is the setup and B is the tool. This is called a **conjugate**.',
          'The elegant part is why the setup does not ruin everything. A disturbs the cube, certainly — but A\' undoes it precisely. What A\' cannot undo is the work B did, because that happened to pieces which have now been carried along. The setup\'s damage is temporary; the tool\'s effect is permanent.',
        ],
        aside:
          'Commutators give you a small effect. Conjugates let you point it anywhere. Between them they can build every position the cube can reach.',
      },
      {
        body: [
          'Watch the shape stay the same while the target changes. Both of these disturb exactly three pieces — they are the same tool, aimed differently.',
        ],
        demos: [
          {
            algorithm: "U R2 U' L2 U R2 U' L2",
            caption: 'The tool on its own: a pure 3-cycle.',
            expect: { pieces: 3, pureThreeCycle: true },
          },
          {
            algorithm: "F U R2 U' L2 U R2 U' L2 F'",
            caption:
              'The same tool conjugated by F. Still exactly three pieces — but a different three.',
            expect: { pieces: 3 },
          },
        ],
      },
      {
        body: [
          'This is what the setup turns in your muscle memory actually are. When a tutorial says "rotate the top until the mismatched corner is at the front-right, then do the algorithm", it is describing a conjugate and probably does not mention the word. The final stage of this app\'s solver does it explicitly: it wraps a fixed edge 3-cycle in a top-face setup and its inverse, which is the only way to aim the tool without disturbing the corners it has already placed.',
        ],
      },
    ],
  },

  {
    id: 'invariants',
    number: 6,
    title: 'Why you cannot just swap two pieces',
    summary:
      'Three quantities are conserved by every possible turn. They explain why some positions are unreachable, and why a cube reassembled by hand may be genuinely impossible.',
    sections: [
      {
        body: [
          'Suppose your cube is finished except that two edges are swapped. Everything else is perfect. What algorithm fixes it?',
          'None. There is no such algorithm, and no amount of searching will find one. Swapping exactly two pieces and leaving the rest alone is not difficult on a Rubik\'s Cube — it is impossible.',
          'The reason is worth understanding properly, because it is the same reason the app can tell you your scan is wrong before it even tries to solve.',
        ],
      },
      {
        heading: 'Turns are always even',
        body: [
          'Any rearrangement can be built out of simple two-piece swaps, and a given rearrangement always needs either an even number of them or an odd number — never both. That even-or-odd character is called its **parity**.',
          'Now look at a single quarter turn. It cycles four corners round, and four edges round. A four-piece cycle takes three swaps to build, so it is odd. So one quarter turn is odd on the corners and odd on the edges — *both at once*.',
          'Odd plus odd is even. Every quarter turn changes both parities together, so the difference between them never changes. On a solved cube both are even. Therefore, on any cube you can actually reach by turning, corner parity and edge parity always match.',
          'A single swap of two edges would flip the edge parity and leave the corner parity alone. The two would no longer match, so that position is simply not reachable.',
        ],
        demos: [
          {
            algorithm: "R U R' U' R' F R2 U' R' U' R U R' F'",
            caption:
              'The T-perm: it swaps two corners AND two edges. Two swaps, so parity stays matched — this one is reachable, while either half alone would not be.',
            expect: { pieces: 4, lastLayerSafe: true },
          },
        ],
      },
      {
        heading: 'Twists cancel, and so do flips',
        body: [
          'Two more conserved quantities work the same way. Number each corner\'s twist as 0, 1 or 2 thirds of a turn; add them all up; the total is always a multiple of three. And count how many edges are flipped; that number is always even.',
          'So a single corner twisted in place, with everything else perfect, is impossible — the twists would sum to 1 rather than a multiple of 3. A single flipped edge is impossible for the same kind of reason.',
        ],
        aside:
          'Together these three laws rule out eleven twelfths of all conceivable arrangements. Of the ways the pieces could be placed and turned, only one in twelve can be reached by turning the faces — 43,252,003,274,489,856,000 of them.',
      },
      {
        heading: 'Which is why your scan gets checked',
        body: [
          'This is not abstract. When the scanner misreads one sticker, the cube it describes will almost always violate one of these three laws — because a random error is overwhelmingly likely to land outside the reachable one twelfth.',
          'So the app checks all three before it attempts anything. That turns the worst possible failure — a confident, wrong solution that leaves you turning a cube that will never come good — into a specific, fixable message about which sticker to look at again.',
          'It also explains the classic disaster: pull a cube apart, reassemble it carelessly, and there is only a one in twelve chance it can ever be solved. If your cube seems to need two edges swapped, it was not scrambled into that state. It was built that way.',
        ],
      },
    ],
  },

  {
    id: 'layer-by-layer',
    number: 7,
    title: 'The method, with reasons',
    summary:
      'Seven stages, each finishing what the last began and never breaking it. Here is what each algorithm is actually doing.',
    sections: [
      {
        body: [
          'The beginner method builds the cube in layers from the bottom up. What makes it learnable is a constraint that is easy to state and hard to satisfy: **each stage must never disturb what the earlier stages finished.** Every algorithm below is chosen for that property, and the app\'s test suite verifies it on every build across two hundred random solves.',
          'The two early stages have no algorithms worth memorising — you find a piece, bring it to the top, line it up and drop it in. The interesting part starts at the middle layer.',
        ],
      },
      {
        heading: 'Stage 3 — the middle edges',
        body: [
          'The four middle edges cannot be reached from the top without temporarily breaking the layer above. So the insertion does exactly that and then repairs it: it opens a slot, drops the edge in, and closes the slot again. The top layer gets churned up in the process, which is free — it is solved last anyway.',
          'Notice what it does *not* touch.',
        ],
        demos: [
          {
            algorithm: "U R U' R' U' F' U F",
            caption:
              'The right-hand insertion. It stirs the top layer freely but leaves the bottom layer completely alone.',
          },
        ],
      },
      {
        heading: 'Stages 4 and 5 — the top face',
        body: [
          'Now only the top layer is left, and it gets solved in two halves: first make every piece face the right way (orientation), then move them to the right places (position). Doing it in that order is deliberate — the position algorithms in stage 6 and 7 only work on pieces that are already oriented.',
          'Both of these algorithms are last-layer safe: they scramble the top thoroughly and touch nothing below it.',
        ],
        demos: [
          {
            algorithm: "F R U R' U' F'",
            caption:
              'Builds the top cross. Applied to a dot it makes a line; applied to a line it makes the cross.',
            expect: { lastLayerSafe: true },
          },
          {
            algorithm: "R U R' U R U2 R'",
            caption:
              'Sune. Twists three top corners one way and leaves the fourth alone. Repeat with a top turn between goes and every corner eventually comes up.',
            expect: { lastLayerSafe: true },
          },
        ],
      },
      {
        heading: 'Stages 6 and 7 — the last pieces',
        body: [
          'The final two stages are where the pure commutators from chapter 4 finally earn their keep. By this point almost the whole cube is finished, so nothing less than surgical precision will do: an algorithm that disturbed a single extra piece would undo half an hour of work.',
          'These two are pure 3-cycles. They rotate three pieces between their slots, correctly oriented, and change absolutely nothing else anywhere in the cube.',
        ],
        demos: [
          {
            algorithm: "R' F R' B2 R F' R' B2 R2",
            caption: 'Corners only: a pure 3-cycle, nothing else touched.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
          {
            algorithm: "R U' R U R U R U' R' U' R2",
            caption: 'Edges only: a pure 3-cycle, nothing else touched.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
        ],
      },
      {
        body: [
          'And that is the whole method. Around a hundred and twenty moves, seven stages, and about six algorithms to remember — of which the last two are the ones doing the clever work.',
        ],
      },
    ],
  },

  {
    id: 'two-phase',
    number: 8,
    title: 'How the machine does it in twenty moves',
    summary:
      'Kociemba\'s two-phase algorithm finds a solution six times shorter than yours. Understanding how also explains why it is useless for learning.',
    sections: [
      {
        body: [
          'Ask this app for the fastest solution and you get about twenty moves instead of a hundred and twenty. Watch it play out and something odd happens: the cube appears to get *worse*. No layer forms. No pattern emerges. Then, abruptly, it is solved.',
          'That is not a presentation flaw. The machine genuinely is not building layers, because layers are a human idea — a way of breaking the problem into pieces small enough to hold in a mind. A computer does not need that, and it can exploit a much stranger decomposition instead.',
        ],
      },
      {
        heading: 'A subgroup as a staging post',
        body: [
          'Consider the positions you can reach using only these moves: quarter turns of the top and bottom faces, and **half** turns of the other four. Call that set G1.',
          'G1 has a remarkable property. Every position in it has all corners untwisted, all edges unflipped, and the four middle-slice edges somewhere in the middle slice. Orientation is entirely solved; only position is left. The reason is that half turns are too coarse to twist a corner or flip an edge — they can move pieces but not turn them.',
          'So Kociemba\'s method splits the job in two. **Phase 1** searches for any sequence at all that lands the scramble somewhere inside G1, not caring in the slightest where the pieces end up. **Phase 2** then finishes using only G1 moves, which by construction cannot break the orientation phase 1 just achieved.',
        ],
        aside:
          'This is why the solution looks like nonsense. Phase 1 is not making the cube more solved in any visible sense — it is manoeuvring it toward an algebraic property you cannot see by looking.',
      },
      {
        heading: 'Why splitting it helps so much',
        body: [
          'Searching the full 43 quintillion positions directly is hopeless. But phase 1 only has to fix orientation, and there are just over two million distinct orientation states — small enough to precompute a table of exactly how far every one of them is from G1. Phase 2 is similarly bounded.',
          'With those tables in hand, the search knows when a branch cannot possibly pay off and abandons it immediately. This is IDA\* — iterative deepening with a lower-bound estimate — and it is what turns two impossible searches into two easy ones. Building the tables takes about a second, which is why this app starts on them the moment it loads rather than when you ask for a solution.',
        ],
      },
      {
        heading: 'Shortest is not the same as best',
        body: [
          'Every cube can be solved in 20 moves or fewer. That was proven in 2010, by a distributed computation that checked every position, and 20 is called God\'s number. Kociemba\'s two-phase method usually finds 20 to 22 — very close to optimal, and thousands of times faster than proving optimality.',
          'But notice what has been optimised. The machine\'s solution is shorter and completely opaque. The human method is six times longer and every single move belongs to a stage you can name, with a reason you can state. Two solutions to what looks like the same problem, and they are not remotely comparable — because the actual problems were different. One was "make the cube solved". The other was "make the cube solved *in a way a person can follow*".',
          'That is why this app ships both.',
        ],
      },
    ],
  },
]

/** Every demo across every chapter, for the test suite to verify. */
export function allDemos(): { chapter: Chapter; demo: Demo }[] {
  return CHAPTERS.flatMap((chapter) =>
    chapter.sections.flatMap((section) =>
      (section.demos ?? []).map((demo) => ({ chapter, demo })),
    ),
  )
}
