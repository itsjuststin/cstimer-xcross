# csTimer + X-Cross Trainer

An unofficial fork of [csTimer](https://github.com/cs0x7f/cstimer) (GPLv3, by Shuang Chen). The timer is the
original csTimer, built from its source; this fork adds one tool: an **X-Cross Trainer for white-cross solvers**.

Scrambles are assumed to be applied with **white on top and green in front**; the cross is solved with **white on the bottom**.

## What the trainer does

Open **TOOLS** (it is on by default in this fork) and pick **X-Cross Trainer** in a tool slot.

- **Hints, not answers.** `hint` first turns a 3D cube into your solving grip and lights up only the pieces that
  matter: the four white cross edges and one corner + edge pair. Further hints say where those pieces are, which slot
  they go to, and the shape of the solution (when the pair comes together, in which order the cross edges settle).
  Only the fourth hint names a move, and only the first one.
- **Tutorial.** `tutorial` opens an animated walkthrough of an X-cross for the current scramble:
  the cube is turned move by move, every move has a *why* (what it places, connects, sets up or protects) and a
  *fingers* note, and the solution is split into stages with a goal each. Step with the buttons or arrow keys,
  space plays/pauses, drag the cube to look around. The three hidden faces are shown as mirrored panels so the
  white face stays visible.
- **Principles.** The same dialog lists the rules for building an X-cross on any scramble, each with a line about how it
  shows up in the current one.
- **Other pairs.** All four pairs are solved; the tab shows the best X-cross for each, plus the plain cross and
  "cross, then pair" for comparison.

The solver picks the pair and the front colour (white stays on the bottom) that give the best mix of move count,
comfortable turns (few B moves, opposite faces together) and a solution that builds up step by step. The front colour can be
fixed in the dialog or under options → tools.

## Run it

Static build (no server-side code), already committed in `docs/`:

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

Tests for the solver and the explanation generator:

```
node test/xcsolver.test.js && node test/xcexplain.test.js
```

## Where the new code lives

| File | Role |
| --- | --- |
| `src/js/tools/xcross/xcsolver.js` | sticker-level cube model, cross / X-cross IDA* solver, ergonomic move cost |
| `src/js/tools/xcross/xcexplain.js` | replays a solution, tracks the six pieces, writes hints, per-move explanations, finger tricks, principles |
| `src/js/tools/xcross/xccube3d.js` | dependency-free 3D cube on a 2D canvas (animation, piece highlighting, mirrored hidden faces) |
| `src/js/tools/xcross/xctrainer.js` | csTimer tool + tutorial dialog |
| `src/css/style.css` | styles (section "X-Cross trainer") |
| `build-static.sh` | builds the PHP-free site into `docs/` |

Other changes to csTimer: the tools panel is on by default with the trainer in the second slot, an "unofficial fork"
notice in the About text, no analytics snippet in the static build, and start-up no longer fails when the page is
embedded where workers, service workers or storage are blocked.

Online features that depend on cstimer.net (accounts, server backup, online competitions) belong to the original site
and are not expected to work on other hosts.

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
