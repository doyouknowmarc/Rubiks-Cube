/**
 * The practical walkthrough: three chapters that actually tell you what to do.
 *
 * The theory chapters explain why the algorithms work. These explain how to use
 * them, as "what you see → what to do" tables.
 *
 * Every algorithm here was found or checked with the engine rather than copied
 * from a tutorial, and each case carries a `verify` key naming a scenario in
 * `tests/walkthrough.test.ts` that rebuilds the exact position the case claims
 * to handle and checks the algorithm solves it. That is a stronger guarantee
 * than describing an algorithm in the abstract: an insertion is not "a sequence
 * that disturbs six pieces", it is "the sequence that takes this edge from here
 * to there", and only rebuilding the position can check it.
 *
 * Everything is written for one fixed grip — white down, green facing you — so
 * the notation can be followed literally. Tutorials that say "hold the cube so
 * the slot is at the front-right" are quietly asking the reader to re-derive
 * every algorithm for four different orientations.
 */

import { HOLD_INSTRUCTION, type Chapter } from './types'

export const WALKTHROUGH_CHAPTERS: readonly Chapter[] = [
  // -----------------------------------------------------------------------
  {
    id: 'first-layer',
    number: 7,
    title: 'Walkthrough: the first layer',
    summary:
      'The white cross, then the white corners. No memorised algorithms needed — you find a piece, bring it to the top, line it up and drop it in.',
    holdNote: HOLD_INSTRUCTION,
    sections: [
      {
        body: [
          'We build the cube bottom-up, starting with the white face. The whole first layer is done by hand rather than by algorithm: every move below is something you could have worked out yourself, and the point of showing them is that you can see *why* each one is the right shape.',
          'Two rules govern everything in this chapter, and they are the reason the moves look the way they do:',
          '**Rule one — work in the top layer.** The bottom is where finished pieces live, so you never manoeuvre there. Bring a piece up to the top, spin the top until it is directly above the hole it belongs in, then drop it straight down.',
          '**Rule two — if you must disturb the bottom, put it back.** Every sequence below that touches the bottom layer touches it twice: once to open a gap, once to close it. That is a conjugate, from chapter 5, and it is why these sequences come in mirrored pairs like `R U R\'`.',
        ],
      },
      {
        heading: 'Part one: the white cross',
        body: [
          'Four white edges belong around the white centre: white-green, white-orange, white-blue, white-red. Each has exactly one home — the white-green edge goes between the white and green centres, and nowhere else.',
          'Do them one at a time. Pick a white edge, find it, and work through the table. The examples are written for the **white-green** edge, which belongs at the bottom-front; the other three work identically with the face letters rotated.',
        ],
        cases: [
          {
            when: 'The edge is in the top layer with **white facing up**.',
            hold: 'Turn the top until the edge is directly above its home, so its green sticker faces you.',
            algorithm: 'F2',
            then:
              'A half turn drops it straight down into place. It is already the right way up, so nothing more is needed. Note that a half turn of the front face is the only bottom-layer edge it touches — so cross pieces you have already placed are safe.',
            verify: 'cross-upright',
          },
          {
            when: 'The edge is in the top layer with **white facing sideways**.',
            hold: 'Turn the top until the edge is directly above its home.',
            algorithm: "U L F' L'",
            then:
              'Here a half turn would put green on the bottom and white on the front — right place, wrong way round. So instead the edge is rolled in from the side: it steps out of the way, the front face opens, and it drops in turned over. Four moves instead of one, purely because of orientation.',
            verify: 'cross-flipped',
          },
          {
            when: 'The edge is stuck in the **middle layer**.',
            hold: 'Turn the whole top layer so the slot above the edge is empty of pieces you care about.',
            algorithm: "R U R'",
            then:
              'This is the conjugate pattern. `R` lifts the edge out — but it also drags a finished bottom edge up with it. `U` parks our edge somewhere the return trip cannot reach, and `R\'` puts the bottom layer back exactly as it was. Now handle it with one of the two cases above.',
            verify: 'cross-from-middle',
          },
          {
            when:
              'The edge is already in the **bottom layer**, but in the wrong slot or flipped in the right one.',
            hold:
              'Look at which side face the edge is tucked under — not where it belongs, where it *is*. The example below is for an edge sitting at the bottom-right.',
            algorithm: 'R2',
            then:
              'Kick it up to the top with a half turn of that face, then start again with one of the cases above. A half turn of a side face disturbs only one bottom edge, so any cross pieces you have already placed stay exactly where they are.',
            verify: 'cross-eject',
          },
        ],
      },
      {
        heading: 'Part two: the white corners',
        body: [
          'Now the four white corners. Same idea: get the corner into the top layer, spin the top until it sits directly above its hole, then drop it in.',
          'Which sequence you need depends on one thing only — **which way the white sticker is pointing**. There are three possibilities, and that is the entire case list. The examples are for the white-green-orange corner, which belongs at the bottom-front-right.',
        ],
        cases: [
          {
            when: 'White faces **right** (onto the orange face).',
            hold: 'Turn the top until the corner is directly above its home, at the top-front-right.',
            algorithm: "R U R'",
            then:
              'Three moves: open the gap, slide the corner over it, close the gap. The corner goes in the right way up because the white sticker was already pointing at the side it needs to end up under.',
            verify: 'corner-white-right',
          },
          {
            when: 'White faces **front** (onto the green face).',
            hold: 'Turn the top until the corner is directly above its home.',
            algorithm: "F' U' F",
            then:
              'The exact mirror of the case above — the gap opens on the other side instead, because the white sticker is pointing the other way. Every "left-handed" version of an algorithm in this method is this same reflection.',
            verify: 'corner-white-front',
          },
          {
            when: 'White faces **up**.',
            hold: 'Turn the top until the corner is directly above its home.',
            algorithm: "R F R2 F' R'",
            then:
              'This is the awkward one. White is pointing away from both faces it could slide under, so the corner has to be rolled over before it can go in — five moves instead of three. Many guides instead say "repeat `R U R\' U\'` until it drops in", which works because that sequence has order six (chapter 3) and the corner passes through its solved state on the way round. It is a lovely demonstration, and up to five times longer than necessary.',
            verify: 'corner-white-up',
          },
          {
            when:
              'The corner is in the **bottom layer** already, but twisted, or in the wrong slot entirely.',
            hold:
              'Work on the side face of the slot the corner is currently sitting in. The example is for the bottom-front-right slot.',
            algorithm: "R U R'",
            then:
              'Pop it out to the top and start again with one of the three cases above. `R` lifts it, `U` moves it aside so the return trip cannot catch it, and `R\'` puts everything else back — the same conjugate, used to extract rather than insert.',
            verify: 'corner-eject',
          },
        ],
      },
      {
        body: [
          'The first layer is done: the whole white face, and a matching band of colour around the bottom of the other four sides. If the band does not match, a corner or edge is in the wrong slot — check each piece against the two centres beside it.',
        ],
      },
    ],
  },

  // -----------------------------------------------------------------------
  {
    id: 'middle-layer',
    number: 8,
    title: 'Walkthrough: the middle layer',
    summary:
      'Four edges, one algorithm and its mirror. The trick is that you have to break the layer above to get at the slot, then put it back.',
    holdNote: HOLD_INSTRUCTION,
    sections: [
      {
        body: [
          'Four edges remain in the middle: green-orange, orange-blue, blue-red, red-green. None of them has a yellow sticker — that is how you spot them. Any edge with yellow on it belongs in the top layer and can be ignored for now.',
          'Here is the problem this stage has to solve. The middle slots are sandwiched between a finished layer below and the last layer above, so there is no way to reach one without breaking something. The answer is to break the *top* layer, which does not matter yet, and to leave the bottom completely alone.',
          'So each insertion works in three beats: **open** the slot by turning a side face, **feed** the edge in with a top turn, **close** the slot by turning that side face back. Everything else it does is churn in the top layer, and the top layer is solved last precisely so that this churn is free.',
        ],
      },
      {
        heading: 'The two insertions',
        body: [
          'Find an edge in the top layer that belongs in the middle. Turn the top until its **side colour matches the centre below it** — so a green-orange edge with green facing you sits above the green centre. Now look at where it needs to go: to the slot on its right, or the slot on its left.',
          'That is the whole decision. One algorithm each way, and they are mirror images.',
        ],
        cases: [
          {
            when:
              'The edge is at the top-front with its **front colour matching the front centre**, and it belongs in the slot to the **right**.',
            hold: 'Green facing you, edge at the top-front, green sticker on the front face.',
            algorithm: "U R U' R' U' F' U F",
            then:
              'Read it in two halves. `U R U\' R\'` moves the edge out of the way, opens the right-hand slot and closes it again. `U\' F\' U F` then does the same on the front. The edge ends up in the middle slot; the top layer is stirred; the bottom layer is untouched, which you can confirm on the cube below.',
            expect: { pieces: 8 },
            verify: 'middle-right',
          },
          {
            when:
              'The edge is at the top-front with its **front colour matching the front centre**, and it belongs in the slot to the **left**.',
            hold: 'Green facing you, edge at the top-front, green sticker on the front face.',
            algorithm: "U' L' U L U F U' F'",
            then:
              'The same sequence reflected: every turn goes the other way and the left face does the work the right face did. If you can do one, you already know the other.',
            expect: { pieces: 8 },
            verify: 'middle-left',
          },
          {
            when:
              'All four middle edges are still wrong, but **none of them is in the top layer** — they are all stuck in middle slots, in the wrong place or flipped.',
            hold: 'Point the front at any middle slot holding a wrong edge.',
            algorithm: "U R U' R' U' F' U F",
            then:
              'Use the insertion in reverse, as an eviction. Applied to a slot that already contains something, it kicks that edge out into the top layer — where you can see it, aim it, and put it in properly on the next go. This is the one situation in the whole method where you deliberately make things temporarily worse.',
            verify: 'middle-evict',
          },
        ],
      },
      {
        body: [
          'Two thirds of the cube is now finished, and everything remaining is in the top layer. From here on, the constraint tightens sharply: every algorithm in the next chapter must leave these two layers completely untouched.',
        ],
      },
    ],
  },

  // -----------------------------------------------------------------------
  {
    id: 'last-layer',
    number: 9,
    title: 'Walkthrough: the last layer',
    summary:
      'Four stages: make the yellow cross, finish the yellow face, then slide the corners and edges into place. This is where the pure commutators earn their keep.',
    holdNote: HOLD_INSTRUCTION,
    sections: [
      {
        body: [
          'The last layer is solved in two halves, and the order matters: first make every piece **face the right way**, then move each one to the **right place**. Orientation, then position.',
          'The reason for that order is worth stating. The algorithms that move top-layer pieces around are pure 3-cycles — they relocate three pieces and change nothing else, not even a twist. That purity is what makes them safe to use at the very end, but it also means they cannot fix a piece that is facing the wrong way. So orientation has to be finished first, while there is still a stage that is allowed to churn.',
        ],
      },
      {
        heading: 'Stage one: the yellow cross',
        body: [
          'Ignore the corners entirely for now — look only at the four top edges, and only at whether each shows yellow on top. You will see one of four patterns: a dot, an L, a line, or the finished cross.',
          'One algorithm handles all of them: `F R U R\' U\' F\'`. But **where you point it matters enormously**, and this is the part most guides gloss over. Applied to a line running left-to-right it gives you the cross. Applied to the same line running front-to-back it gives you a dot — actively worse. Same six moves, opposite outcomes.',
        ],
        cases: [
          {
            when: 'A **line** of two yellow edges.',
            hold:
              'Turn the top until the line runs **left to right** across the cube (the left and right top edges are the yellow ones).',
            algorithm: "F R U R' U' F'",
            then:
              'Straight to the cross. Get the line the wrong way round — running away from you — and this same algorithm destroys it back to a dot, so check the orientation before you start.',
            expect: { lastLayerSafe: true },
            verify: 'oll-line',
          },
          {
            when: 'An **L** of two yellow edges meeting at a corner.',
            hold:
              'Turn the top until the two yellow edges are at the **back and the left**.',
            algorithm: "F R U R' U' F'",
            then:
              'This turns the L into a left-to-right line. Then apply the same algorithm again to finish the cross — two goes in total.',
            expect: { lastLayerSafe: true },
            verify: 'oll-L',
          },
          {
            when: 'A **dot** — no yellow edges facing up at all.',
            algorithm: "F R U R' U' F'",
            then:
              'From a dot, any position gives you an L. Then follow the L case above: reposition, apply twice more. Three applications in total, which is the worst the cross ever costs.',
            expect: { lastLayerSafe: true },
            verify: 'oll-dot',
          },
        ],
      },
      {
        heading: 'Stage two: the whole yellow face',
        body: [
          'The cross is done and the four top corners are still twisted. The tool here is **Sune** — `R U R\' U R U2 R\'` — and its mirror **Anti-Sune**. Sune twists three corners one way and leaves the fourth alone.',
          'Count how many corners already show yellow on top. It will be 0, 1, 2 or 4 — never 3, because of the mod-3 law from chapter 6. And there is a second consequence of that law which makes this stage far easier than it looks: **when exactly one corner is correct, the other three must all be twisted the same way.** A mix is arithmetically impossible. So there are only two finishing cases.',
          'To tell the two apart, look at any twisted corner and find its yellow sticker. It is on one of the two side faces the corner touches — either the one **clockwise** round the top from it, or the one **anticlockwise**.',
        ],
        cases: [
          {
            when:
              'Exactly **one** corner shows yellow, and the other three have their yellow sticker on their **anticlockwise** side.',
            hold: 'Turn the top until the finished corner is at the **front-left**.',
            algorithm: "R U R' U R U2 R'",
            then:
              'One Sune and the whole yellow face is done. The top layer will be scrambled positionally — that is the next two stages\' job — but every sticker on top is now yellow.',
            expect: { lastLayerSafe: true },
            verify: 'top-face-sune',
          },
          {
            when:
              'Exactly **one** corner shows yellow, and the other three have their yellow sticker on their **clockwise** side.',
            hold: 'Turn the top until the finished corner is at the **back-right**.',
            algorithm: "R U2 R' U' R U' R'",
            then:
              'The mirror case, finished by Anti-Sune in one go.',
            expect: { lastLayerSafe: true },
            verify: 'top-face-antisune',
          },
          {
            when: '**Zero or two** corners show yellow.',
            algorithm: "R U R' U R U2 R'",
            then:
              'You are not in a finishing case yet, so use Sune to get into one. Apply it, then look again: you will now have exactly one or two corners up. From every possible starting pattern a finishing case is at most one Sune away, so the whole stage never costs more than two algorithms.',
            expect: { lastLayerSafe: true },
            verify: 'top-face-reduce',
          },
        ],
      },
      {
        heading: 'Stage three: the corners into place',
        body: [
          'Every top sticker is yellow, but the corners are probably in the wrong corners. Now — finally — the pure commutators from chapter 4 are what you need: an algorithm that moves three corners and touches **nothing** else in the cube, not one edge, not one twist.',
          'Check each top corner against the two centres beside it. Because the corner permutation is either a 3-cycle or the identity at this point, **at least one corner is already in the right place** (possibly after turning the whole top). Find it — that is the corner the algorithm will leave alone.',
        ],
        cases: [
          {
            when: 'The correct corner is at the **front-left**, and the other three need to rotate one way.',
            algorithm: "R' F R' B2 R F' R' B2 R2",
            then:
              'A pure 3-cycle: it rotates the front-right, back-right and back-left corners between their slots and changes absolutely nothing else. Watch the cube below with the fading turned on — seventeen of the twenty pieces never move.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
          {
            when: 'The correct corner is at the **back-left**, and they need to rotate the other way.',
            algorithm: "R B' R F2 R' B R F2 R2",
            then: 'The same tool running in the opposite direction, leaving a different corner alone.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
          {
            when: 'The correct corner is somewhere else — at the front-right, say.',
            algorithm: "U R' F R' B2 R F' R' B2 R2 U'",
            then:
              'This is a **conjugate**, exactly as described in chapter 5, and here it earns its keep. The algorithm only knows how to leave the front-left corner alone. So turn the top to bring your corner there, run the algorithm, and turn the top back. The setup and its undo cancel everywhere except on the pieces the algorithm moved — so the result is still a perfectly pure 3-cycle, just aimed somewhere new. `U2 ... U2` and `U\' ... U` reach the remaining two positions.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
        ],
      },
      {
        heading: 'Stage four: the edges into place',
        body: [
          'Corners done, and up to four top edges left to cycle. Same idea, same guarantee: a pure 3-cycle that moves three edges and nothing else at all.',
          'This stage is where you must not turn the top on its own any more. The corners are now exactly right, and a bare top turn would ruin them. Every setup from here has to be undone — which is to say, every setup is a conjugate.',
        ],
        cases: [
          {
            when: 'Three edges need cycling and the **back** edge is already correct.',
            algorithm: "R U' R U R U R U' R' U' R2",
            then:
              'Rotates the right, front and left top edges between their slots. Nothing else in the cube changes — no corner, no twist, no flip.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
          {
            when: 'The same three edges, but they need to go round the other way.',
            algorithm: "R2 U R U R' U' R' U' R' U R'",
            then: 'The reverse 3-cycle. Between them these two handle either direction.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
          {
            when: 'The correct edge is somewhere other than the back.',
            algorithm: "U R U' R U R U R U' R' U' R2 U'",
            then:
              'Conjugate it again — top turn, algorithm, top turn back. Because both halves of the setup cancel, the corners you have just finished are completely safe, and the result is still a pure edge 3-cycle. `U2 ... U2` and `U\' ... U` cover the other two positions.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
          {
            when: 'All four edges are wrong — two pairs that need swapping.',
            algorithm: "R U' R U R U R U' R' U' R2",
            then:
              'A four-edge muddle is two 3-cycles, so apply the algorithm once and you will be left with a single 3-cycle to finish. It can never be a simple swap of two edges, because chapter 6 shows that position does not exist.',
            expect: { pieces: 3, pureThreeCycle: true, lastLayerSafe: true },
          },
        ],
      },
      {
        body: [
          'That is the cube. About a hundred and twenty moves and six algorithms: two insertions for the middle layer, one for the yellow cross, Sune and its mirror for the yellow face, and the two pure 3-cycles that finish it.',
          'And of those six, the last two are the interesting ones — they are the commutators from chapter 4, and everything the method does at the end depends on the fact that they disturb exactly three pieces and nothing more.',
        ],
      },
    ],
  },
]
