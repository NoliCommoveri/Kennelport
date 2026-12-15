# Outside litters

Status: **built 2026-12-15** (build log, that day). Migration 0048. No version bump:
nothing under `public/_kp/` changed (the card line reuses `.cowith`; the rest is
rendered HTML and Site Manager screens drawn by the worker).

## Why

The breeder sells foster pups. They're raised upstairs as a separate kennel with its own
waitlist. She wants to add them by hand to her website, on a custom page of their own,
without them turning up among her own litters (Home, the Puppies page, her waitlist's
litter question, Pup cards, Featured pup).

Litters have no way to say "not mine" today. Dogs do: an **outside dog** (migration 0029,
`dogs.outside`, `owner_name`, `owner_url`) is kept out of every group of hers and shows
only in a Dog cards block whose conditions ask for it (`residence` = Not my dog), with
"Owned by {kennel}" on its card. This plan does the same for litters.

## Decisions (all settled with the owner, 2026-12-15)

1. **Name.** "Outside litter" in the Site Manager, matching "Outside dog". Its kennel is
   typed as words plus an optional link to the kennel's website, like an outside dog's
   owner. The card's line is **Bred by {kennel}** (the owner, 2026-12-15: she raises
   them; the other kennel bred them).
2. **Where an outside litter's waitlist buttons go** (decided, the owner, 2026-12-15):
   each outside litter has its own **waitlist link**, a specific KennelOS waitlist
   address, separate from the kennel's website. Her waitlist links on that litter and its
   pups (the card's See the waitlist, a puppy's Ask about this puppy, a planned litter's
   deposit row) open it in a new tab instead of her own `/waitlist`. Not embedded. With
   no waitlist link they're left off, never sent to her own waitlist. On her foster page
   she can also add an ordinary Button block to the same address (a Button to an outside
   site works today).
3. **Breadcrumb** (decided, the owner, 2026-12-15). A litter's page links back to the
   Puppies page, where an outside litter isn't listed. An outside litter's page links
   back to her foster page instead: the first page she added (in her pages' order)
   that's showing and has a Litter cards or Pup cards block listing it or one of its
   pups, by that page's name. No such page: no breadcrumb. Its pups' pages keep their
   breadcrumb to the litter's page (as every pup's does); the menu marks the foster
   page as the section for both.
4. **Prices and full registration** (decided, the owner, 2026-12-15: she sells full
   rights on these pups). Kept as for any litter: the full-registration prices
   (`full_reg_female`, `full_reg_male`) under her Show prices switch, and the litter's
   Ask about full registration switch (`ask_full_reg`). On an outside litter its Ask
   about full registration button (`fullRegHref`) goes, like the waitlist buttons, to the
   litter's waitlist link in a new tab, not to her own contact form; with no waitlist
   link it's left off. Full rights are an upgrade on top of the limited price, as on her
   own litters (the owner, 2026-12-15), so the price, the surcharge line and the ask
   button all stay.

## The data (one migration)

`0048_outside_litters.sql`, or the statements added to the branch's migration if it
already has one (CLAUDE.md, "Migrations: one per merge"):

```sql
-- Outside litters: litters she lists for another kennel (her foster pups, raised
-- upstairs with their own waitlist). Kept out of her own litter sections unless a
-- block's conditions ask for them, as outside dogs are (0029). Additive only.
ALTER TABLE litters ADD COLUMN outside INTEGER NOT NULL DEFAULT 0;
ALTER TABLE litters ADD COLUMN outside_name TEXT;
ALTER TABLE litters ADD COLUMN outside_url TEXT;
ALTER TABLE litters ADD COLUMN outside_waitlist_url TEXT;
```

`outside_url` is the other kennel's website (the Bred by line's link);
`outside_waitlist_url` is the litter's own KennelOS waitlist (its waitlist buttons).

- `content/model.js` `LITTER_FIELDS`: `outside: BOOL`, `outside_name: S(80)`,
  `outside_url: URL_`, `outside_waitlist_url: URL_` (the import, export and backup follow the model).
- `content/records.js`: a `litterOutsideRules(l)` beside `outsideRules`: not outside →
  `outside_name`, `outside_url`, `outside_waitlist_url` cleared. Called where litters are saved and imported
  (`saveRecord`, `io.js`), as `outsideRules` is for dogs.
- `content/fields.js` `NOT_FOR_BLOCKS.litter`: add `outside_name`, `outside_url`, `outside_waitlist_url`.
- KennelOS: hand-made only. In `kennelos/bundle.js` a KennelOS litter never takes over
  an outside one with the same name (leave outside litters out of `candidate`'s list),
  and the sync never sets `outside`.

## Choosing them in a block (the external-studs way)

- `content/fields.js` `LITTER`: a field **Whose litter** (`kennel`), enum
  `{ mine: 'Mine', outside: 'Another kennel' }`, read from `l.outside`. It groups too, so
  one block could show both under two headings.
- `PUPPY`: `litter.kennel`, the same, read through `rc.litterOf(p)`, so a Pup cards or
  Featured pup block can show the foster pups.
- **The rule that keeps every existing block as it is:** an outside litter (or its pups)
  shows only in a block whose conditions name `kennel` / `litter.kennel`. A block that
  doesn't mention it reads as `kennel is Mine`. Put this in `blockRows`
  (`render/parts.js`) and in the Site Manager's preview list (`manage/builder/records.js`
  `allOf`), not by rewriting stored blocks: no data change, today's blocks show exactly
  what they do now.
- Her foster page then holds a Litter cards block with **Whose litter is Another
  kennel** (and a Pup cards block with **Litter's kennel is Another kennel** if she wants
  the pups too). Stage conditions work as usual.
- **Add a block** (the owner's page builder) offers "Litter cards: other kennels'
  litters", which starts with that condition set. A block that asks for outside
  litters has no View all puppies button (her Puppies page doesn't list them).

## Kept out of her own places

Each of these reads `snap.litters` directly and gets `!l.outside` (a helper,
`ownLitters(snap)` in `render/parts.js`, used everywhere below):

- The Puppies page's built-in sections, Available, Coming soon, Upcoming, Older
  (`render/pages.js` `litters`, the older-pups set).
- The menu's `litters#available`, `#upcoming`, `#soon` checks and `case 'litters'` "has
  any" (`render/parts.js`), so her Puppies links don't appear for foster pups alone.
- Her waitlist's litter question and the contact form's litter/puppy list
  (`litterChoices`, `render/pages/formParts.js`): the foster pups have their own
  waitlist.
- A dog's page listing its litters (`render/pages.js`, `snap.litters.filter(... dam_id
  ...)`): left out unless the owner wants them (unlikely to matter; foster parents will
  normally be outside dogs or names only).
- The Site Manager's Home tile counts and "leaving your site" note: counted with the
  rest (they're hers to manage), no change.

Still shown as for any litter: its own page and its pups' pages (`/litters/<slug>`), the
sitemap, its albums, Featured and embeds that name it.

## What the cards and pages show

- **Litter card** (`litterCard`, `render/parts.js`): on an outside litter with a name, a
  line "Bred by {kennel}" (linked to `outside_url` when set), in the eyebrow's place or
  under the pair, as the card's `where` line does for outside dogs. The words come from
  `content/rules.js` (`outside_litter`: 'Bred by {kennel}', the breeder can reword),
  next to `outside_owner`.
- **Its page**: the same line in the facts (`outside_litter_fact`: 'Bred by'), as an
  outside dog's page has Owned by.
- **Waitlist buttons** (decision 2): one helper, `waitlistHref(snap, ctx, l)` in
  `render/parts.js`, used by the litter card (`see_waitlist`), the puppy card
  (`ask_puppy`) and the litter page: her own `/waitlist` (or contact) for her litters;
  `outside_waitlist_url` with `target="_blank" rel="noopener"` for an outside one; none
  when an outside litter has no waitlist link.
- **Breadcrumb** (decision 3): `outsideHome(snap)` in `render/parts.js` finds her
  foster page; the litter page (`render/pages.js` `litter`) and the puppy page
  (`render/pages/puppy.js`) link to it instead of the Puppies page.
- No new CSS: the line reuses the card's existing `where` styling. Check each changed
  card at 390px and on a computer against `docs/reference/ak-sample.html` (litter cards).

## The Site Manager

- Litter form (`manage/forms.js` LABELS `litters`, and its groups at the
  `litters: [['The litter', ...` line): an **Outside litter** tick in The litter, with its
  kennel's name, website and waitlist link shown only when ticked (the dogs form's
  pattern).
  - Label: 'Outside litter'. Hint (owner's wording, to confirm): 'Not one of your
    litters: another kennel's, like foster puppies with their own waitlist. It shows
    only where a block asks for outside litters.'
  - 'Bred by (kennel name)' / 'Their website' / 'Waitlist link' (hint: 'The KennelOS
    waitlist for this litter. Its waitlist buttons open it.'). Both links must start
    https://, checked as a button's outside link is.
- Litters list (`manage/screens.js`): its sub line says 'Outside litter', from
  `say('litterlist.outside')` in `manage/wording.js`, as `doglist.outside` does.
- The condition's field and values show in the block editor's condition picker by
  themselves once they're in `FIELDS`.
- New breeder-facing lines go in `manage/wording.js` (or `forms.js` LABELS for the
  field labels); none mention how it's stored.

## Tests

- `blockRows`: a litter block with no `kennel` condition leaves an outside litter out;
  with `kennel is outside` shows only it; with `one_of [mine, outside]` shows both.
  The same for Pup cards and `litter.kennel`.
- The Puppies page, Home's default litters block, the menu checks and `litterChoices`
  leave an outside litter out.
- `litterOutsideRules` clears the name and both links when not outside.
- An outside litter's and its pups' pages link back to the foster page; none without one.
- An outside litter's full-registration prices show with Show prices on, and its Ask
  about full registration goes to its waitlist link (none without one).
- An outside litter's card, pup cards and page send their waitlist buttons to its
  waitlist link in a new tab, and show none without one; her own litters' still go to
  `/waitlist`.
- A KennelOS litter with an outside litter's name doesn't take it over.
- The import/export round trip keeps the three fields.
- `versions.test.js` will fail for the template and manage files: the cue to ask.

## Steps

1. Migration, model, rules, import/export, KennelOS guard, with tests.
2. The `kennel` fields and the block rule, with tests.
3. `ownLitters` in every place listed above, with tests.
4. Bred by line, waitlist and full-registration buttons, breadcrumb.
5. Site Manager form, list line, Add-a-block shortcut, wording.
6. Check at 390px and desktop; log, STATUS, CODE_MAP if a file is added; ask about
   both version bumps.
