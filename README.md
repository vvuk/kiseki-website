# The Kiseki web site

This repository holds the web site that introduces
[Kiseki](https://github.com/vvuk/kiseki), control software for 3D
printers: what it is, how it differs from a Klipper setup, and how to
try it. It is written for people who run Klipper or Kalico today.
Kiseki's guides stay the place for instructions; the site links to them
and repeats as little as it can.

| file | contents |
|---|---|
| `index.html` | the front page |
| `klipper.html` | "Coming from Klipper": what replaces what, moving a printer over, switching back, questions |
| `site/site.css`, `site/site.js` | the design, and the script (copy buttons, tabs, pictures at full size) |
| `site/img/` | the logo and the screenshots |
| `site/fonts/` | Inter and JetBrains Mono (SIL Open Font License 1.1, texts beside them), the faces of Kiseki's web interface |
| `tools/` | the scripts that take the screenshots and check the links |

The pages are plain HTML with one stylesheet. There is no generator and
no dependency: open `index.html` in a browser, or serve the directory as
it is. The site is dark only, in the colours of the logo.

Links to the guides go to the published guides,
`https://vvuk.github.io/kiseki/`. If the guides move, change that
address in both pages.

## Checking

```sh
node tools/check-links.mjs              # relative links and anchors
node tools/check-links.mjs --external   # also lists the links to other sites
```

The script does not fetch other sites. A link into the guides names a
chapter file and often a heading in it; when a guide renames either,
the link here breaks without this check noticing.

## What the site may say

The site describes Kiseki as it is, as the guides do. Every claim on it
must be true of the code and be found in a guide.

* A feature that is built but has not run on a real printer is not shown
  as proven. The "Where it stands" section and the note at the end of
  the safety section say what has not, and `klipper.html` answers plainly whether
  Kiseki is ready for a printer someone depends on. Change these when
  the guide's Hardware status chapter changes.
* What it says about Klipper is general knowledge, kept broad, as in the
  guide's "Kiseki compared with Klipper". Kiseki's clean-room rule holds
  here too: nothing is taken from Klipper's code or documentation.
* The commands and messages shown are those of the guides. When a guide
  changes one, change it here.

## Screenshots

```sh
KISEKI_REPO=/path/to/kiseki tools/shots.sh    # -> site/img/
```

The script works from a checkout of Kiseki (`KISEKI_REPO`, by default
`../kiseki`). It runs a simulated Sovol Zero in the middle of a print
and takes the web interface (Dashboard, Monitor, a phone) and Setup
(Components, Tree, the Firmware tab's table). It then draws the terminal
interface from the screens of the `screens` example of `kiseki-tui`, and
copies the touchscreen pictures from the user guide. Every picture is in
the dark scheme. The ones taken here are twice the size they are shown
at, and stored as WebP.

It needs, in the checkout, the release builds of `ks-printer`, `ks` and
`ks-fw` and the web app built; and on this computer Node 22, Python with
Pillow, the font DejaVu Sans Mono and a Chromium for `playwright-core`.
The script's header gives the commands. It takes about three minutes.
Look at every picture before you commit it.

Two things in the pictures are not what the daemon showed. The config's
path, a temporary directory, is rewritten to `~/.config/kiseki`. The
Firmware tab's picture is cut to the table's columns up to `image`: the
rest says why a simulated printer is not flashed from the page.

`site/img/logo.png`, `favicon.png` and `card.jpg` (the picture a link to
the site shows) are made by hand from `data/assets/` in the checkout.

## Licence

Mozilla Public License 2.0; see [`LICENSE`](LICENSE). The fonts are
under the SIL Open Font License 1.1.
