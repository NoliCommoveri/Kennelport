# A dog's pedigree on the website

Status: **built 2027-01-01** on both sides, for the next merge. Look: [`../../reference/pedigree-mockup.html`](../../reference/pedigree-mockup.html)
(the site's own stylesheet with the proposed `.ped` rules; change its scheme link to see another scheme).

**Modified 2027-01-01** (the owner): up to five generations, not four (a phone still shows three, the rest on a tap); a dog
with any title is highlighted in the scheme's second colour, with a key under the chart. The mockup shows neither.

**Modified 2027-01-01** (the owner): only whole generations are shown. With all sixteen of the fourth known and two of the
fifth, the chart stops at the fourth. So nothing is ever drawn as Unknown, and the page needs both parents, not one.

## What was asked

- A link to a dog's pedigree, drawn almost exactly as KennelOS draws it, but smaller and with less scrolling.
- Names on the chart. Clicking an ancestor opens a small popup: sex, country of origin, registry, registration number, titles.
- Works for pedigree-only dogs. A dog with its own page on the site also gets **See profile** at the bottom of the popup.
- The breeder chooses it dog by dog.
- Reached from the dog card and the dog's page, and styled like the rest of the site.

## What's there now

- KennelOS already sends up to four generations of ancestors, pedigree-only ones included: names, titles, country of
  origin (`lineage`, `titles_detail`, `origin_country`). `content/fields.js` `pedigreeOf` joins them with the site's own dogs.
- An ancestor's sex isn't sent, and needn't be: its place says it (a sire is male, a dam female).
- **Missing: an ancestor's registry, and every registration number.** Neither crosses today.
- The dog page has an optional Pedigree part (off by default): lists by generation, no chart, no popup.

## What gets built

### 1. The page: `/dogs/<dog>/pedigree`
- Its own page, so it can be shared, and Back works. The dog, then its sire and dam, and on, left to right with elbow
  lines and dashed Unknown boxes, as in KennelOS: sire above dam, a coloured left edge for each.
- **Computer:** the dog and four generations in the page's width, 1,068 × 532 px in the mockup (KennelOS's chart at four
  generations is 1,134 × 1,184). The call name, with the registered name and titles under it (championships in front, the rest after); the fourth generation, one line.
- **Phone:** the dog is the heading and three generations fill the width, about 400 px tall, no sideways scrolling.
  **Show one more generation** adds the fourth, which then scrolls sideways.
- A dog with no call name goes by its registered name. Long names are cut short; the popup has them whole.
- An end with nothing known past it stops at one Unknown box for each missing parent, as KennelOS does. Columns with
  nobody known in them aren't drawn.
- Layout is nested lists and CSS only (the site's CSP allows no inline styles): colours, fonts, corners and dark mode
  come from the scheme's variables, so every scheme works.

### 2. The popup
- One `<dialog>`, in the style of the site's code popup (accent bar on top). Call name, registered name, then the rows,
  **leaving out any that's empty**. A registry with no number shows just the registry, never "not registered".
- Sex uses the site's own words (Male/Female or Boy/Girl). Titles are written as elsewhere on the site.
- **See profile** only where the ancestor is a dog shown on the site (`dog_id` in the snapshot).
- Closes with ×, Escape or a click outside. Boxes are real buttons, so the keyboard works.

### 3. Dog by dog
- **Show its pedigree** on the dog's screen in the Site Manager, off to start with, whether or not the site is linked to
  KennelOS. With no parent known, a line there says to add a sire or dam.
- On and with a parent known: the page exists and the links show. Otherwise no link, and the address is a 404.

### 4. The links
- **Card:** `Pedigree →` beside **View profile**, wherever a card shows that. No block needs changing. Small
  Co-owned/offspring cards are one link already, so they have none.
- **Dog's page:** a **Pedigree** button beside Share.
- The old Pedigree part is retired: its lists and the chart would say the same thing twice.

### 5. From KennelOS: one new section, `registration_numbers`
- Sent only to a KennelPort that lists it: `registration_number` on a dog, `registry` and `registration_number` on an
  ancestor. Both are already in KennelOS, pedigree-only dogs included. Update website lists the change first, as always.
- An ancestor's own record on the site fills in what its pedigree entry lacks.
- A site not linked to KennelOS: a Registration number field on the dog, and the chart from its own dogs and typed parent names.
- **Privacy:** contract C7 limits other people's dogs to names and titles; this adds registry and number. A number is
  published only inside a pedigree that's switched on, and never an owner or an ancestor's birthday.

### 6. Data
- Migration: `dogs.show_pedigree` (default 0) and `dogs.registration_number`. If 0053 (Not home yet) hasn't merged, they
  go in that file. Ancestors are JSON already, so their new keys need no column.

## Order

1. KennelPort: migration, bundle section, the switch, the page, popup and links, tests (pedigree-only ancestor, gaps, a
   dog off the site has no See profile, switch off is a 404, old bundles still accepted). Linked sample filled in.
2. KennelOS: the section in `siteExport.js`, its `bundleChanges` words, tests, guide. No schema change.
3. Check in every scheme, light and dark, at 390 px and on a computer, against the mockup and KennelOS's chart.

KennelPort goes live first. Without step 2 everything works but the registry and number rows. `site.css` and `site.js`
change (`ASSET_VERSION`), and the dog editor (`APP_VERSION`): ask the owner before either bump.

## Settled by the owner, 2027-01-01 (yes to all three)

1. Ancestors' registration numbers on a public page, other people's dogs included (proposed: yes, as asked).
2. Retire the old Pedigree lists (proposed: yes).
3. Three generations first on a phone, the fourth on a tap (proposed: yes).
