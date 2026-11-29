# jsTimer

A speedcubing timer with an **X-Cross Trainer for white-cross solvers**.

jsTimer is an unofficial fork of [csTimer](https://github.com/cs0x7f/cstimer) (GPLv3, by Shuang Chen). The timer,
scramblers, statistics and hardware support are csTimer's, built from its source. This fork adds the trainer, a
graded scramble bank and a new default look.

Scrambles are assumed to be applied with **white on top and green in front**; the cross is solved with **white on the bottom**.

## What is added

### X-Cross Trainer

Open **TOOLS** (on by default) and pick **X-Cross Trainer** in a tool slot.

- **Hints, not answers.** `hint` turns a 3D cube into your solving grip and lights up only the pieces that matter:
  the four white cross edges and one corner + edge pair. Further hints say where those pieces are, which slot they go
  to and the shape of the solution. Only the fourth hint names a move, and only the first one.
- **Tutorial.** `tutorial` opens an animated walkthrough of an X-cross for the current scramble. Every move has a
  *why* (what it places, connects, sets up or protects) and a *fingers* note, and the solution is split into stages.
  Step with the buttons or arrow keys, space plays and pauses.
- **Hands on the cube.** Two hands hold the 3D cube. The finger that makes each move is drawn in its hand's colour
  and animated: index and ring flicks, thumb pushes, wrist turns that carry the hand with the layer. When the next
  move cannot be reached from the current grip, the hand lets go, rolls and grips again before the cube turns, and
  the step is marked **Regrip**. Parts of a hand behind the cube are shown through it.
- **Free rotation.** Drag the cube to any orientation (there is no tilt limit); double-click returns to the default
  view. The three faces pointing away from you are shown as mirrored panels.
- **Principles** for building an X-cross on any scramble, each with a line about the current one, and **Other
  pairs**: the best X-cross for each of the four pairs, plus plain cross and cross-then-pair for comparison.

The solver picks the pair and the front colour (white stays on the bottom) for the best mix of move count,
comfortable turns, few regrips and a solution that builds up step by step. The front colour can be fixed in the
dialog or under options → tools.

How the finger model works: each hand is in one of three grips, named by where its thumb is (front, top,
underneath). Wrist turns move the hand from one grip to the next; flicks need a particular grip. The cheapest way
through the whole solution, including which grip to start in, is found by search. It is a right-handed,
home-grip model written for this project, not a transcription of any one person's technique.

### X-cross scramble bank

Scramble type **3x3x3 CFOP → X-cross bank (10,000)**: 10,000 random-state scrambles (made with csTimer's own
scrambler), each graded by the length of its shortest white X-cross. The length box sets the difficulty: one digit
is the longest allowed X-cross (`6` = 6 moves or fewer, 1,091 scrambles), two digits a range (`78` = 7 or 8 moves).
The ordinary WCA scramble type is unchanged and still generates a fresh random scramble every time.

### jsTimer design

A new default look: floating cards, hairline borders, one type family, light and dark colour schemes that follow
your system setting. The classic csTimer look is still there: options → display → UI design → *Normal*, and
options → color → *Style 1*.

## Run it

Static build (no server-side code), committed in `docs/`:

```
python3 -m http.server 8000 -d docs
```

then open http://localhost:8000/. Any static host works, e.g. GitHub Pages serving the `docs/` folder.

Development (uncompiled sources, needs PHP for the page template):

```
php -S localhost:8080 -t src
```

Rebuild `docs/` after changes (needs `make`, Java for the bundled Closure compiler, and PHP at build time):

```
./build-static.sh
```

Tests:

```
node test/xcsolver.test.js && node test/xcexplain.test.js && node test/xcfingers.test.js && node test/xcbank.test.js
```

Regenerate the scramble bank (`make module` first, to build csTimer's scrambler for Node):

```
node tools/gen-xcbank.js 10000
```

## Where the new code lives

| File | Role |
| --- | --- |
| `src/js/tools/xcross/xcsolver.js` | sticker-level cube model, cross / X-cross IDA* solver, ergonomic move cost |
| `src/js/tools/xcross/xcfingers.js` | which hand and finger makes each move, grips and regrips |
| `src/js/tools/xcross/xcexplain.js` | replays a solution, tracks the six pieces, writes hints, explanations, principles |
| `src/js/tools/xcross/xccube3d.js` | dependency-free 3D cube on a 2D canvas: turns, piece highlighting, mirrored faces, hands |
| `src/js/tools/xcross/xctrainer.js` | the tool panel and tutorial dialog |
| `src/js/tools/xcross/xcbank.js`, `xcbankscr.js`, `xcscrdata.js` | the scramble bank, its scramble type and menu entry |
| `src/css/style.css` | sections "X-Cross trainer" and "jsTimer design" |
| `tools/gen-xcbank.js`, `build-static.sh`, `test/` | bank generator, static build, tests |

Other changes to csTimer: renamed to jsTimer in the interface (logo, title, About, app icon), tools panel on by
default with the trainer in the second slot, no analytics snippet in the static build, and start-up no longer fails
when the page is embedded where workers, service workers or storage are blocked. Translations other than English
keep csTimer's original texts.

Online features that depend on cstimer.net (accounts, server backup, online competitions) belong to the original
site and are not expected to work on other hosts.

## License

GPLv3, same as csTimer. See `LICENSE`.

---

The original csTimer README follows.

# csTimer

Professional Speedcubing/Training Timer

# Versions and Update Policy

Main version: https://cstimer.net/

Latest version: https://cstimer.net/new/

Source version: https://cstimer.net/src/

The [Latest version](https://cstimer.net/new/) and the [Source version](https://cstimer.net/src/) are always kept in sync with the [master](https://github.com/cs0x7f/csTimer/tree/master) branch of this project, while the [Main version](https://cstimer.net/) tracks the [released](https://github.com/cs0x7f/csTimer/tree/released) branch.

New features are first implemented in the [Latest version](https://cstimer.net/new/). After a few days of testing, the [Main version](https://cstimer.net/) is updated if appropriate, depending on user feedback on the new features.

HTTPS is recommended when visiting csTimer. HTTP still works, but some features may not function correctly, e.g. the Stackmat timer or WCA login.

# Using as a Native App

csTimer can work as a native app on mobile devices thanks to [Progressive Web Apps](https://developers.google.com/web/progressive-web-apps/). When you open csTimer in Chrome or another modern browser on a mobile device, it will ask whether to add csTimer to your home screen. You can then use csTimer like a native app, including offline.

# Translation

[![Crowdin](https://badges.crowdin.net/cstimer/localized.svg)](https://crowdin.com/project/cstimer)

If you would like to help translate csTimer into your native language, go to [this page](https://crowdin.com/project/cstimer) and select your language. If your language is not listed, contact me and I will add it.

# Data Storage

Currently, all data (including settings, session data, etc.) is stored in the browser. More specifically, settings are stored in localStorage, while session data (except session metadata) is stored in IndexedDB, or in localStorage if IndexedDB is unavailable.

As a result, all data will be lost if you clear the browser cache. To avoid data loss, use the "export" function to export or import all your data to/from a file, csTimer's server or Google Storage.

# Data Imported to csTimer's Server / Google Storage

Since [8280fda](https://github.com/cs0x7f/cstimer/commit/8280fdab9628c605c9abc1bc4a127e3e84016542), you can download backups other than the most recent one from csTimer's server or Google Storage, which is useful if you uploaded data by mistake. Google Storage keeps the 10 most recent uploads. csTimer's server keeps at least 10 recent uploads; older ones may be deleted due to limited disk space.

# Third-party Deployment

Some features of csTimer may not work properly on domains other than "cstimer.net", especially online export/import, due to callback URL verification. If you want to use csTimer as part of your own website, embedding it via an `<iframe>` is recommended.

# csTimer Module

Since [cb6c4266](https://github.com/cs0x7f/cstimer/commit/cb6c42667dc5e68717b2d5ac8fb0623f87a5f1cd), you can use some csTimer features through the npm package [cstimer_module](https://www.npmjs.com/package/cstimer_module), e.g. generating large amounts of scrambles. For usage details, refer to the npm page. If you run into any problems, please open an issue in this repository.
