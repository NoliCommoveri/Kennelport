# Reference builds

Published copies (claude.ai artifacts, with the photos):
- The AK sample, shared with the first breeder: https://claude.ai/artifact/CP9T5ouidYfr1KfLvTY18D
- The scheme lab (private): https://claude.ai/artifact/XzWppS7x8epbNHA1uicRDh
- The portal prototype: https://claude.ai/artifact/ELrT2DnhfmSbPe72SwVG28
- The portal's two mockup looks, Forest and Cream (`portal-looks.html`, 2026-11-21): https://claude.ai/artifact/9APC1R1PumMwC9xU88etDe
  It is `portal-prototype.html` with a layer added at the ends of its style and script
  (`The mockup look`, `The Forest look`); Home, Timeline, Vet visit and Records are redrawn.
  Its third look, Current, is the live portal itself: `worker/scripts/portal-current-snapshots.mjs`
  renders the real pages for the Reeds and Opal on the prototype's four dates, and
  `portal-looks-current.json` (published beside the page as `current.json`) holds them with
  `portal.css` (`:root` as `:host`, `body` as `.kp-body`), shown in a shadow root. Re-run it after
  a portal change to refresh the Current look. The Handbook (a sample of four chapters) is
  the live flipbook in every look, `handbook.js` running in the shadow root with a stand-in
  for the document (`runHandbook`); the old prototype's handbook screen is no longer shown.
- The dog, litter and puppy editors, for the owner's approval (private, 2026-12-30): https://claude.ai/artifact/AkqX7JRZDYUUKpx2EGKG4N

To change either, update the file here and republish it to the same link (pass the link
as the artifact's `url`) so the shared address keeps working.

## Finding a screen without reading the whole file

The prototypes are 100–200 KB each. Read only the part you need: find it below, then
`grep -n` its comment or function name (line numbers move when a file is edited; the
names don't) and read that range. Each file is one `<style>`, an SVG `<symbol>` sprite,
then one `<script>`; CSS sections start with a `/* Name */` comment line.

**`portal-prototype.html`** (family portal and her Site Manager)
- CSS (lines 1–486). Colours, type and text size: 1–140. Components, by comment: `The tile
  grid` (141), `Pup card`, `Calendar page`, `Ring`, `Quick links`, `Steps`, `Photo-top
  cards`, `Stay`, `Gallery`, `Her Site Manager` (269), `Gauges`, `Numbered steps`,
  `Photo rows`, `Side-scrolling cards`, `Highlights`, `Segmented toggle`, `Pinned action
  bar`, `Messages`.
- Sample data and state: `const KENNEL` to `function reset()` (536–720).
- Family view (`// ---------- Family view`, 763): Home's tiles `heroTile` … `vetStepsTile`;
  section types `gauge`, `numSteps`, `foodBand`, `programsList`, `bookCarousel`,
  `actionBar`; pages `famHome`, `famTimeline`, `famStay`, `famPhotos`, `famRecords`,
  `famBook`, `famHandbook`, `famPicks`, `famLost`, `famMessages`.
- KennelOS's status page: `kosPage` (1084).
- Her Site Manager (`// ---------- Her Site Manager`, 1101): `admToday`, `admVet`,
  `admFamilies`, `admFamily`, `admDogs`, `admEdit`, `admDrafts`, `admWebsite`,
  `admPortal`, `admReports` (charts: `miniBars`, `hbars`).
- Routing and rendering: `route`, `render` (1474 on).

**`site-builder-prototype.html`** (the owner's admin view)
- CSS (lines 1–652): lines 1–485 are the portal prototype's stylesheet, copied unchanged;
  the builder's own follows: `Build screens` (editor beside a phone preview), `Movable
  rows`, `Status pills`.
- Sample builds: `BLOCKS`, `websiteBuild`, `portalBuild`, `TEMPLATES`, `SITES` (727–900).
- Phone preview: `pvBlock`, `pvSite`, `pvPortal`, `pvManager`.
- Shared controls: `sw` (switch), `seg`, `sel`, `txt`, `fld`, `chipsMulti`, `mvBtns`.
- Admin screens (`// ---------- Admin screens`): `aSites`, `aTemplates`, `aPages`,
  `blockRow`, `aPage`, `aMenu`, `aRules`, `aTiming`, `aPortal`, `aTemplate`, `shell`.
- The breeder's side: `bWebsite`, `bPage`. Dialogs: `dlgAddBlock`, `dlgNewPage`, `dlgAddItem`.

**`editor-prototype.html`** (the redesigned dog, litter and puppy editors)
- CSS: the portal prototype's stylesheet, copied unchanged; the editors' own follows `The dog,
  litter and puppy editors`: `Head`, `The tiles`, `Whose dog, Whose litter`, `A switch on its own`, `A choice`, `KennelOS's facts`,
  `Parents`, `Dates as calendar pages`, `Prices as one small table`, `Rows`, `Pedigree`.
- Script: samples `seed`; what KennelOS owns `OWN`, `locked`; what each choice needs `NEEDS`,
  and the warning `losing`, `setChoice`; the points to decide `Q`; each record's tiles and views
  `dogPage`, `litterPage`, `pupPage` (lists of `part`), drawn by `recordPage` and `hubTile`; which
  tile holds which field `IN`; `kennelPage`, `dogsPage`; the website card `siteCard`; `save`.

**`ak-sample.html`** (her website)
- CSS (lines 1–390), by comment: `Header + nested menu`, `Ornament`, `Hero`, `Story +
  features`, `Slider`, `Flip cards`, `Litter cards`, `Reviews`, `CTA band`, `Expanders`,
  `Steps`, `Extended homegoing packages`, `Filter row`, `Waitlist`, `How to pay`,
  `Review form`, `Apply form`, `Contact`, `Footer`.
- Pages: `<section data-view="home">`, `about`, `residents`, `puppies`, `how`,
  `waitlist` (with How to pay and the apply form), `applicant-help` (421–668).
- Script (669 on): sample data, `flipCard`, `litterCard`, the waitlist's `listHtml`, the
  sliders, the menu, `route`.

**`scheme-lab.html`** is `ak-sample.html` plus the scheme switcher (`Scheme switcher` in its
CSS, and its `SCHEMES` list); `worker/src/render/schemes.js` is now the source of truth for
the schemes, so you rarely need it.

**`ak-sample.html`** is the working sample of the first site, AK Boston Terriers: the
target for version 1 (plan, top and section 8.1). It's one page with hash routing
(`#home`, `#residents`, `#puppies`, `#how`, `#extras`, `#waitlist`, …), built to be
published as a claude.ai artifact, so it has no `<html>`/`<head>` wrapper of its own.

- **Photos aren't in this repository.** The page expects `img/willow.jpg`, `ziva`,
  `peaches`, `pearl`, `ruby`, `onyx`, `opal` and `contessa`, cropped from the kennel's own
  Facebook posts. This repository is public, so they stay out unless the kennel agrees.
  Without them the page works with broken images.
- **Real:** the kennel name, the dogs Willow, Ziva, Peaches, Onyx, Opal, Diamond and
  Contessa, and the three extended-homegoing packages (names, prices, checklists).
- **Draft:** the Using your status page outline (`#applicant-help`); the breeder writes the real text.
- **Made up:** the payment details in How to pay (`@AK-Bostons-Sample`, `payments@akbostons.example`), names marked * (Pearl, Boone), registered names, parents of each litter,
  health results, reviews, policies, FAQ answers, and every waitlist family. The 16-week
  checklist past "Crate-training foundations" is filled in from the package's own
  description.
**`scheme-lab.html`** is the same sample with a bar for switching between the colour
schemes (design direction section 7: the six, and Tuxedo, proposed) and Auto, Light and
Dark. Its header shows AK's own logo (`img/ak-logo.jpg`, tap for full size), which, like
the photos, isn't in this repository: it's only in the published artifact. Its `SCHEMES` list holds
each scheme's light and dark colours, fonts and ornament, the starting point for the
template's scheme files.

In `ak-sample.html`:
- **The waitlist** mirrors KennelOS's public list (`cloud/public/family/list.js` and
  `common.js` in KennelOS): same rows, names, Wants wording, gap note and ⓘ added date.

**`kennelport-manager-icon.png`** is the KennelPort Site Manager app icon, from the owner's
artwork with its outer border removed (phones round icons themselves). The app's icon
sizes in `worker/public/_kp/m/icon-*.png` are made from it; the maskable one keeps the
art in Android's middle 80%.

**`portal-prototype.html`** is a clickable prototype of the Puppy Parent Portal
([`../plans/family-portal.md`](../plans/family-portal.md) section 7): the family
pages, the KennelOS status page they hand off from, and her Site Manager as one app for her website and the portal (Today, Families with the
waitlist, Dogs, Website, Portal, Reports), in the AK sample's Lawn scheme, light and dark. A bar at
the top switches between the Family and Breeder views and four dates (before go-home, the
vet window, weeks 1–8, the first birthday); everything is in memory and resets when
the date changes. Like the AK sample it has no `<html>`/`<head>` wrapper (artifacts add one); it is published at the link in this file's list above.

- **Real:** the kennel name, the Gem litter, its birth date and go-home date, Willow, and
  the puppies Opal, Onyx and Diamond.
- **Made up:** every family and email, the families' messages and notes, the website's messages, review, waitlist and unpublished changes, Boone (as in the AK sample), pickup and booking
  times, the microchip, the food, the programs and their wording, the discount code,
  health records, the weights and the baby book text. Photos are placeholders (this
  repository is public).
- **The journey (plan sections 1, 3.4 and 7.4):** a third view, **Status page**, is the
  KennelOS family status page in its own plainer look: before pickup it keeps pickup,
  extras and messages and opens the portal with one tap; after pickup it shows only the
  portal link. The **Opal, before pickup** buttons show the quiet page for a puppy who dies
  or fails a health check, and the way back to the status page. Her side shows the invite
  after a signed contract, the note she writes after a loss, messages from pickup on,
  pickup history, **Last from KennelOS**, and (on Dec 24) Diamond's pickup that she
  didn't mark, with the vet clock started from the booked time.
- **Not shown:** littermates' birthdays; a family's program status on her side; life
  status after pickup. Its Dogs screen offers **Staying**, KennelPort's word for a puppy
  she keeps, never an extended stay (plan section 7.3).

**`site-builder-prototype.html`** is a clickable prototype of the owner's site builder
([`../plans/site-builder.md`](../plans/site-builder.md)), the admin view of the Site Manager.
It has no prototype of its own, so it is built from the portal prototype's components: that
file's whole stylesheet is copied in unchanged, and the builder's additions follow it. Like
the others it has no `<html>`/`<head>` wrapper, and everything is in memory, reset on reload.
A bar at the top switches between **You (admin)** and **The breeder**, between two sites, and
between Auto, Light and Dark.

- **Admin:** every site with no invites; the two starting templates; per site, Pages (each
  page's blocks in order, with filters for KennelOS data, and a one-tap Dams and Sires
  split), Menu, Display rules (one card per pup status KennelOS sends), Timing, the Family
  portal (Family Home's sections per stage, tabs, quick links, and her Site Manager's tabs
  and Today lists) and Template (what changed, Reset to template, Save as a template). A
  phone preview of the breeder's website follows every change.
- **The breeder:** her Site Manager in the order the owner set, with Pages and wording:
  each page on or off, its menu name and address (old addresses redirect), each block on
  or off and reworded, FAQ questions per spot, hide prices, and the litter switches. No
  moving.
- **Real:** A-K's name, its dogs from the AK sample and the Gem litter. **Made up:** names
  marked *, the second kennel (Hollow Creek Goldens*), prices and the FAQ list.

**`editor-prototype.html`** is a clickable prototype of the redesigned dog, litter and puppy
editors ([`../plans/editor-redesign.md`](../plans/editor-redesign.md), section 8), waiting for the
owner's yes. A record opens on its tiles, one phone screen; tapping a tile opens that part as its own
view (`#cassius-owner`). Whose dog is asked above the tiles and decides which there are. A bar at the top switches between the examples, a kennel with one breed or two, From
KennelOS or Added by hand for the record on screen, KennelOS prices, and Auto, Light and Dark.
Everything is in memory; Start over resets it. "Today" is Dec 18, 2026, as in the portal prototype.
Numbers in amber mark what the owner is asked to decide (**Read them** lists all eight). Unlike the
others it's a whole HTML document, which publishing now needs.

- **Real:** the kennel, Willow, Ziva, Peaches, the Gem litter and its puppies, and that Cassius is
  owned by Crazy Cry's and lives in Romania. **Made up:** names marked *, and every other detail
  (dates of birth, weights, colors, health results, registered names, prices, tags, Cassius's color
  and breed). Photos are one drawn dog on six colours.
- **Beyond the three editors:** a Dogs list (Life stage where Role was) and the two new parts of
  Kennel details (Breeds, Your country). Families, Website and the rest aren't in it.
