# Tierce

Landing page of an invented bell foundry. A bell is drawn as five lines, one for each partial that a founder tunes. Touch a line and you hear that partial. Scroll, and the same five lines become the shape of the bell, five strobe rings that turn until the bell is in tune, and the paths of five bells rung in changes.

**Live:** https://vovaddk.github.io/tierce/

![First screen: five rows with the words Nominal, Quint, Tierce, Prime and Hum. The tierce row is orange and its line swings](docs/first-screen.png)

The foundry, its prices and its order form are made up, and the page says so. The arithmetic is not: every number on the page is worked out from published measurements while you use it. No sound is a recording.

## What you can do

- Touch a line, or draw the mouse across all five. Each row stays orange as strongly as its tone still sounds.
- Strike the bell without the prime. The note you would call the bell by is still there, although nothing in the metal sounds at that pitch.
- Choose a note from C4 to C6 and one of three walls, and read the diameter and the weight.
- Bring a cutter down inside the bell. Each height belongs mostly to one partial, a cut only ever lowers it, and too deep is too deep. About one casting in ten cannot be saved, and the page says why.
- Ring Plain Hunt or Plain Bob on five bells and follow the paths.
- Type your own words. They stand on the page as large as the names of the partials, and in relief on the 3D bell.
- Copy the specification, or a link that brings the same bell back.

|                                                                                         |                                                            |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| ![Five strobe rings around a bell on the lathe](docs/tune.png)                          | ![Five woven lines under the row 24153](docs/ring.png)     |
| ![The five lines bend into the outline of a bell between A4 and 496 kg](docs/weigh.png) | ![A bronze bell in front of the five lines](docs/bell.png) |

## Where the numbers come from

| What                       | How                                                                                     | Source                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Partials                   | Hum, prime, tierce, quint and nominal at 1/2, 1, 6/5, 3/2 and 2 times the strike note   | [Hibberts, The Sound of Bells](https://www.hibberts.co.uk/?p=657)                                                        |
| Partials above the nominal | Intervals measured on the Westminster Abbey tenor on 15 August 2019                     | [Hibberts](https://www.hibberts.co.uk/the-tuning-of-westminster-abbey-tenor/)                                            |
| Strike note                | Half the nominal, while the nominal lies between about 500 and 1,500 Hz                 | [Hibberts](https://www.hibberts.co.uk/?p=456)                                                                            |
| Size and weight            | Nominal × diameter = 829 Hz m for a medium wall. Weight = 0.716 × nominal × diameter⁴   | Fitted to 38,034 bronze bells of [Dove's Guide](https://dove.cccbr.org.uk/downloads)                                     |
| Decay                      | 92, 35 and 23 seconds for hum, prime and tierce of a bell 1.06 m wide, scaled with size | Glockenbuch Bonn, Erzbistum Köln, p. 11                                                                                  |
| Methods                    | Plain Hunt and Plain Bob, written in place notation                                     | [CCCBR framework](https://framework.cccbr.org.uk/latest/placenotation.html), [Complib](https://complib.org/method/11349) |

On the bells it was fitted to, the weight rule is within 10 percent for 81 of every 100 and within 15 percent for 94. It is an estimate: two foundries can cast the same note with very different walls.

**A model, not a measurement:** the exact heights at which the cutter moves each partial. That each partial has its own height is published. No table of the heights was found, so the shapes in `src/maths/tuning.ts` are chosen to follow the descriptions. The levels of the partials were set by ear, and the castings are examples made from a number. The cuts are drawn ten times deeper than they are.

**A drawing, not physics:** the lines swing in the ratio of the partials, but far slower than they sound. A bell has no strings.

## How it is built

TypeScript, Vite, Web Audio, three.js for the one bell in 3D, and no framework.

- `src/maths` holds the arithmetic: partials, size, casting, tuning, changes. It knows nothing about the page.
- `src/lines/formations.ts` describes every shape of the five lines as pure functions. Each line always has 361 points, so any shape can blend into any other. `src/lines/canvas.ts` draws them on one canvas behind the page.
- `src/audio` turns a list of tones into Web Audio nodes. The orange of a row reads the same list, so what you see fades with what you hear.
- `src/markup.ts` fills in the page while it is built. Without JavaScript the figures and the five lines are still there.
- `src/bell` is the 3D bell. Its code is fetched only when you scroll towards it.

The first load is 15.5 kB of JavaScript, 5.1 kB of CSS and 8.0 kB of HTML, all gzipped, and a font of 100 kB. The 3D bell adds 138 kB later.

## Run it

Node 24 is what CI uses.

```sh
npm ci
npm run dev
```

```sh
npm run lint        # ESLint and Prettier
npm test            # unit tests
npm run build       # checks the types, then builds into dist/
npx playwright install chromium
npm run test:e2e    # browser tests against the build
```

## Accessibility

Everything works from the keyboard, and what a tool shows is also written as text. With reduced motion the lines stay straight, the rings lean by an angle instead of turning, and the bell hangs still. At every setting a point on the page changes between black and white less than three times a second. Without WebGL the bell is a drawing.

## What was tested, and what was not

- 116 unit tests. They compare the size rule with real bells in Dove's Guide, check each method row by row, and check that every formation of the lines fits the next.
- 44 browser tests in Chromium, at the size of a desktop and of a phone. They read the canvas pixel by pixel, render the sound offline and look for the partials in it, and run axe against WCAG 2.2 AA.
- Not tested: Firefox, Safari, a real phone, a screen reader with a person using it.
- Nobody who casts, tunes or rings bells has checked the page.

## Limits

- Small speakers cannot play the hum. Use headphones.
- A stroke is faded out after 32 seconds. A real hum would go on.
- The order form sends nothing and stores nothing.

## Licences

The code is under the [MIT licence](LICENSE). The size and weight rules were derived from [Dove's Guide for Church Bell Ringers](https://dove.cccbr.org.uk/), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); the eight tenors quoted in `tests/size.test.ts` come from the same data. [Mona Sans](https://github.com/github/mona-sans) is under the SIL Open Font License 1.1.
