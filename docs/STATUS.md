# KennelPort: where things stand

The one place for progress. Keep it short: one line per item, a link to where the detail
is. When a step is built, change its line here and add the detail to the build log
([`log/BUILD_LOG.md`](log/BUILD_LOG.md)); the plans describe intent, not progress.

Last updated 2026-11-26. Released on `main`: Site Manager (`APP_VERSION`) 19 (20 on the Family Home branch: the owner's admin nav on a phone, a More menu), site
template (`ASSET_VERSION`) 40 (the pedigree breakdown, 2027-01-02).

## Platform

- **Production is live** at `kennelport.com`: every built migration applied, every key
  and service connected (Resend, push, Turnstile). Work is deployed straight to
  production: a merge to `main` deploys it (Workers Builds), and a migration it carries
  applies itself (2026-11-12); `/ops` is needed only if one fails. Setup steps, for a rebuild: [`plans/setup.md`](plans/setup.md).
- **Staging** (`kennelport-staging.kennelport.workers.dev`) still deploys from `main` but
  isn't used regularly.
- Custom domains are connected by hand ([`plans/setup.md`](plans/setup.md), Custom domains); the `*/*` route for domains at a breeder's own registrar is in `wrangler.toml` (2026-12-01).
- **Full backup and restore** in `/ops` (2026-11-10): every row and file of a site in one
  zip, and back in ([`plans/backup-format.md`](plans/backup-format.md)). Back up each
  site before any change that could lose data.
- The tests run on every pull request and push (`.github/workflows/test.yml`). Requiring
  them to pass before a merge: **descoped** (the owner, 2026-11-12).
- `/ops` sign-in: 10 wrong tokens an hour from one address, then that address is refused
  for the hour (2026-11-12).

## Version 1, the first family site ([`plans/kennelport.md`](plans/kennelport.md) 8.1)

| Phase | State |
|---|---|
| 0. Set up | Done; production live |
| 1. Renderer + ops | Built |
| 2. Breeder login, the Site Manager | Built; photo upload tried on a real Android and iPhone. One notice for all unpublished changes, and dogs and litters needing a photo in Needs you (2026-12-27) |
| 3. The first site's pages | Built |
| 4. The KennelOS link | Done: built on both sides and working with KennelOS on production. Her payment methods for every stage of a sale (contract C11, section `pay_methods`, migration 0047) built 2026-11-25 on its branch: the fee and deposit cards show theirs. Her own names for them built (plan step 1). KennelOS's questions asked only for some answers (`show_if`) drawn on her form, 2026-12-14. What each method pays and her words per stage (contract C13, section `pay_charges`, in 0047) kept and in the snapshot. **Next:** step 2, the Ways to pay block's records ([`plans/payment-blocks.md`](plans/payment-blocks.md)) |
| 5. Albums, embeds, sharing | Built, apart from KennelOS shares carrying album links |
| 6. Customisation and schemes | Built, and now carried further by the site builder (below) |

Open decision: 9, content rules and suspension, waits until KennelPort is offered to
anyone outside the family.

## Site builder ([`plans/site-builder.md`](plans/site-builder.md), "Building it, in steps")

| Step | State |
|---|---|
| 1. Display and timing rules | Built (pup, registration, price, date and timing rules; health tests' short names on cards, 2026-11-24; dog cards' details always, registries' short names and two-column lists, 2026-11-24, `ASSET_VERSION` 31); health results grouped by kind on cards, no headings, each kind kept together in two columns, 2026-11-24 `ASSET_VERSION` 32 on this branch (the owner's yes); the dog rules, fixed wording, formats and how KennelOS data lands still to come |
| 2. The breeder's instructions (`manage/wording.js`) | 2.1–2.4 built: **2.4 done** 2026-11-25 (`manage/wording-portal.js`): every portal screen of hers (Today, the tabs, Families, a family's screen, Portal settings, the checklist and timeline, the Dogs tab, the notes) and the errors they show (`error.portal.*`) |
| 3. Pages, blocks, menu | Built: 3.1–3.8 (3.5 page addresses and 3.8 the forms' fields, 2026-11-14, migration 0035) |
| 4. The owner's own blocks and styling | Banners, buttons, dividers, spacers, photos, collages, photo beside words, text over a photo, text, gallery strip, block backgrounds and spacing built. **Next, the photo system:** albums from photos she has, then the duplicate check. Still to come: videos as blocks, links to a dog/litter/puppy, fonts and the font library, text size on built-in blocks |
| 4a. Extras, Cards, documents | Built 2026-11-18 (migration 0038): the **Extras block** (step cards by default, package cards or expanders; a big figure, More details, a highlighted one, her own description); the **Cards block** (free cards: photo, figure, labels, heading, words, button); **Documents** (a site's PDFs in the admin view; any button can open one). `ASSET_VERSION` 28 (on `main`). The gaps (storage, reordering cards, menu links, the breeder's documents, covers, full-size flyers) are planned in [`plans/documents-cards-gaps.md`](plans/documents-cards-gaps.md); **flyers (step 6) built 2026-11-18**: the whole photo on the Photo block, Opens full size on a tap, Full detail on upload (`ASSET_VERSION` 29, `APP_VERSION` 19 on this branch). Build log, 2026-11-18. |
| 4b. Text sizes | Planned 2026-11-18 ([`plans/text-sizes.md`](plans/text-sizes.md)): text roles with today's sizes, one change per role, components under each; three questions for the owner. Not started. |
| 4c. Outside litters | **Built 2026-12-15** ([`plans/done/outside-litters.md`](plans/done/outside-litters.md), migration 0048): a litter marked as another kennel's (her foster pups) shows only in a Litter cards or Pup cards block that asks for it (Whose litter is Another kennel), never on her Puppies page, Home or forms; Bred by on its card and page; its waitlist and full-registration buttons open its own waitlist link; its page links back to her foster page. No version bump. |
| 4d. Outside dogs from KennelOS | Built 2026-12-30 on its branch ([`plans/kennelos-contract.md`](plans/kennelos-contract.md), `outside_dogs`): a sire or dam that isn't hers comes with the litters and pairings she shows and leaves with them; one she added by hand is offered as a match. No migration, no version bump. KennelOS's side is on its own branch; merge this one first. |
| 4e. Dog and litter editor redesign | **Built 2026-12-30** on `claude/dog-litter-puppy-editors`, to the approved prototype ([`reference/editor-prototype.html`](reference/editor-prototype.html), [`plans/done/editor-redesign.md`](plans/done/editor-redesign.md) section 8). Not merged: it adds migration 0051. `APP_VERSION` is bumped to 22. A health result's Type (genetic, OFA / PennHIP, breed-specific) shows there, hers to set on results added by hand (2027-01-01, `APP_VERSION` 23). **Open:** whether the website prints a breed on litter and puppy cards. |
| 5. Templates (save, apply, reset) | **Descoped** (the owner, 2026-11-25): every breeder builds from the standard; no saving or applying templates |
| 6. The family portal's build | Timing rules built 2026-11-25 (`portal/timing.js`, the owner's Timing screen): the vet reminders' days and hours, red, the Vet visit tab's hours, a stay's start, Overdue; per site, today's by default, live with no Publish. No migration. **Home's order and cards built** 2026-11-25 (`portal/home.js`, the owner's Family Home screen): the sections' order, each card always, only once home or never, until N days after pickup; live, no migration, no version bump. The checklist's days before go-home is a Timing rule too (14 by default). Suggested tasks (2026-11-26): the puppy shots one tap each on any timeline, and nothing suggested or in the ready-made picker that's already on her list, in any wording. The tabs and her components stay as built |
| 7. After the KennelOS review | Planned in [`plans/kennelos-contract.md`](plans/kennelos-contract.md). Steps 1 and 2 built: blocks over any field (conditions, order, groups, the colour picker; Pup cards new; a dog's Life stage and Lives), 2026-11-12. Featured offspring (B6) built too: a dog's sire and dam (migration 0030), offspring chained on its page, her Pedigree card with Make a dog record, and one Life stage on her dog form. Step 3 built (migration 0031): she unticks any record on any data block, and picks, orders and sets dates for a new Featured dog or Featured pup block that turns over by itself (2026-11-12). Featured's share row built 2026-11-14 (template 26). Step 4 built (migration 0033): KennelOS's raw disposition, litter status, test type and account type, with the owner's rules for a pup's status and a product's place, and as block fields; and its two display rules, a litter card's line by KennelOS status and a dog's health results grouped by kind, her switch on Kennel details (2026-11-13). Step 5 built: titles as rows with organization and date, and tags (the owner's Tags screen, by rule and for her to tick on a dog), in the same migration 0033; and pill styles (six, one per site) with each pill's colour from its scheme's named colours, everywhere a site has pills (2026-11-13). Step 6 built (migration 0034, 2026-11-14): origin and lineage, Import and Import-descended as fields (the import tags are tag rules), the Origin card item, the Pedigree part of a dog's page, and Make a dog record for a KennelOS ancestor; Champion-descended too (KennelOS now sends every ancestor's titles); and country of origin (`origin_country`) with Import-descended and Foreign bloodlines as the owner defined them (reply to KennelOS: [`plans/done/kennelos-origin-country-reply.md`](plans/done/kennelos-origin-country-reply.md)). A dog's tag can be its card's ribbon; Tags and Origin can go on a dog's page; Origin sits among a card's Details; the wavy pill styles draw again (template 33) (2026-11-25). The Dogs page's built-in sections (Up and coming, Looking for a home, Shared with friends) show a dog's tags (2027-01-01). Flags on the flip cards of imported and import-descended dogs (2027-01-01, `render/flags.js`), `ASSET_VERSION` 36. One button confirms every ancestor with no country of origin as the breeder's own (2027-01-02, migration 0055, on its branch). Champion-descended counts foreign championships (RO CH) from pedigree-only ancestors (2027-01-01); needs KennelOS's fix that sends those ancestors. The Tags screen offers five conditions, the rest descoped (`content/descoped/`, 2027-01-01). **Next:** step 7, waitlist facts (C9). Step 2's Girls and boys is now a block grouped by sex as a Show filter, with the menu's Girls and Boys following it; the menu can link to any group of any block (2026-11-13). |

## Family portal ([`plans/family-portal.md`](plans/family-portal.md))

- Phase 1: all six build chunks built (2026-11-04), and KennelOS's side of the feed; the
  family Home, Today and Families in the prototype's look (2026-11-05).
- The feed takes each placement's registration (the sale's), screening tests and the pup's own
  health tests (migration
  0043, `portal_takes` in the link facts); health records she removes stay removed for that
  family only, so a resold pup's next family gets them (2026-11-23).
- She removes a photo from one family's portal (a photo of the wrong pup) on their screen,
  and can put it back; the website stays as it is. Migration 0044 (2026-11-23).
- Phase 1's gate (one litter run from signed contract to the vet visit with no fixes by
  hand, plan section 6): **passed** (the owner, 2026-11-24).
- Still open from "Before building" (plan section 14): her programs list, vet-visit
  wording, guarantee periods, handbook and food details, baseline sign-up rates,
  application-to-buyer mapping, photo and video package details, R2 and HEVC checks.
- Phase 2 started 2026-11-21 (before phase 1's gate, the owner's call): **the handbook built**,
  migration 0040 (`portal_chapters`). Her chapters on the Portal tab; families read it as a flipbook
  with search; chapters she writes with Claude upload as a file, styled, with her photos; Read next and a quick link, shown only once a chapter has words. `PORTAL_VERSION` 4 on this
  branch. Build log, 2026-11-21. Tables, tick boxes and urgent (red) notes in chapters,
  2026-11-24, `PORTAL_VERSION` 8 (on `main`). A swipe turns the page on a phone, and the
  book fits under her preview band, `PORTAL_VERSION` 9.
- The family feed takes in each family on its own: one that fails is logged and named in
  the answer, and the rest still land (2026-11-27).
- The Vet visit tab goes 24 hours past the deadline, or as soon as a record is in; she can
  decline a record, which brings it back (2026-11-24, migration 0045). Build log, 2026-11-24.
- A missed vet visit leaves her Today once she closes it (They went / Close as missed) or after 7 days
  (a Timing rule), and families add their own shots and deworming, offered when they tick a shot
  task: built 2026-12-31 on `claude/bold-mendel-0g26p0`, migration 0052, no version bump. Not merged.
- **Looks** (2026-11-21, migration 0042): each breeder picks Classic, Forest or Cream in
  her portal settings; Forest and Cream are the owner's mockups (`docs/reference/portal-looks.html`).
  `PORTAL_VERSION` 6 on this branch. Forest and Cream drawn as the prototype draws them
  (2026-11-21, `family/mk.js`, the looks' CSS a port of the prototype's), measured by
  `scripts/portal-looks-check.mjs`. `PORTAL_VERSION` 7 on this branch (the owner's yes). Build log, 2026-11-21.
- Card colours (2026-11-21): paper, green and a new sand, fixed per card, no two alike
  one above the other on any tab; the food band above the contacts. `PORTAL_VERSION` 6 on this branch.
- Phase 2: **the go-home bag built** 2026-11-21, migration 0041
  ([`plans/done/portal-go-home-bag.md`](plans/done/portal-go-home-bag.md)): her bag on the
  Portal tab (cost, an expense column, where from, a program and her button words), Sent
  home with on each family's screen, What came home in their puppy's bag on Records from
  pickup; KennelOS sends her items (`bag_items` in the bundle) and gets what went home back
  in the feed's facts. Released: on `main` with `PORTAL_VERSION` 7.
  For KennelOS: plan sections 4a and 4b. Build log, 2026-11-21. Next in phase 2: to choose.
- Home's food band, two across (the owner, 2026-11-21): her bowl picture on the food card;
  beside it, stacked, the insurance card (her shield picture, "Activate {pup}'s pet
  insurance" and a button to the program shown as Insurance; "{pup} is protected!" once
  marked done) and a slim card for one more program with a link. `PORTAL_VERSION` 5 on
  `main` (the owner's yes). Her referral programs are no longer listed under "Included with": Home lists only those not on the band, as "Recommended for {pup}". No migration. Build log, 2026-11-21.
- The looks' plain pages (Account, Messages, Photos, Stay, the handbook): header and tab bar laid out as on Home (2026-11-25), `PORTAL_VERSION` 11 on this branch (the owner's yes).
- The families' tabs (2026-11-25): five; the handbook second from last whenever she has one, Photos in the Vet visit tab's place once it goes, or fifth with no handbook. `PORTAL_VERSION` 10 on this branch (the owner's yes).
- Phase 3: not started.
- **Resources and the potty schedule:** built 2026-11-25 ([`plans/portal-resources-potty.md`](plans/portal-resources-potty.md)): three Quick-link pages (Resources, the potty schedule, Training from Furever's AKC content), her Resources and Potty guide screens, the potty task; in migration 0046. Not built: families ticking off training skills.
- **Families' vet documents, albums and share links** ([`plans/portal-family-uploads.md`](plans/portal-family-uploads.md)): vet documents built 2026-12-27 (migration 0049), with a page with Back for every opened document and photo; `PORTAL_VERSION` 14. **Albums built** 2026-12-27 (migration 0050) on their branch; `PORTAL_VERSION` 15 (the owner's yes). **Next:** share links (section 4; its questions are answered).
- **More than one breeder:** planned 2026-11-24 ([`plans/portal-multi-breeder.md`](plans/portal-multi-breeder.md)).
  The data is already per site, and KennelOS's side works for any linked kennel (checked
  2026-11-25). Built 2026-11-25 (migration 0046): the vet rule as any count (hours or days)
  in Portal settings; no invite or vet reminder until she has saved them once; the suggested
  timeline in date order with the US puppy shots and the microchip; reminders wait for a family's
  invite; her optional automatic invites; a remove for her contract, messages, a mistaken loss
  and its note. The owner's answers (2026-11-24): decision 9
  parked while she approves every breeder; starting content copied per breeder by her; no
  portal-only sites; her switch, no sign-up. Step 5 descoped; step 6's timing rules and 2.4 done.
  **Next:** the second breeder (Central time, KennelOS Pro, 72 hours) once this is released; the
  rest of the setup flow (plan 2.5) and copying content between sites when wanted.
- The same family twice, and deleted families (2026-11-13): the feed links a family's only
  typed placement; **Merge** for a typed placement or family into KennelOS's; **Delete
  now**; **Let KennelOS send them again** for a family deleted for good. Migration 0032
  (tombstone labels). No version bump. Build log, 2026-11-13.
- Portals started early from KennelOS (no signed contract yet) and Publish from KennelOS
  (`POST /v1/publish`): built 2026-11-18. No migration, no version bump.
- Seeing a family's portal as they see it (read-only, live): built 2026-11-13
  ([`plans/done/family-view.md`](plans/done/family-view.md)). No migration, no version bump.
- Open your status page, signed in (no code, 90 days on KennelOS), and Home's band in the
  owner's wording (payments, additional services, pickups): built 2026-11-18, with KennelOS
  cloud migration 0029. See their portal fixed for the owner the same day. Build log, 2026-11-18.
- A family's puppy kept after its litter leaves the website, and each puppy's own vet:
  built 2026-11-19, **migration 0039** ([`plans/portal-kept-pups.md`](plans/portal-kept-pups.md)).
  Closed litters now leave on time even with families. KennelOS's half (a vet on each
  placement) is in the plan's last section. No version bump. Build log, 2026-11-19.
- Ready-made timeline tasks (registration, and a wording to choose for each program with
  its link), and a warning on a template task that names one puppy: built 2026-11-21. No
  migration, no version bump. Build log, 2026-11-21. Insurance now starts at 1 day after
  pickup (2026-11-24).

## Finished feature plans

- Co-owned dogs: KennelPort's half built 2026-11-04 ([`plans/done/co-owned-dogs.md`](plans/done/co-owned-dogs.md)).
- A dog's pedigree page, turned on dog by dog, up to five generations (whole ones only) with titled dogs highlighted: built 2027-01-01 ([`plans/done/pedigree-page.md`](plans/done/pedigree-page.md)).
- See breakdown (the countries behind a pedigree, a ring or a filled chart), one flag per dog card for where its parents were born, with the breeder's own switch, and import/champion descent to five generations: built 2027-01-02. Migration 0054. `ASSET_VERSION` 40.
- Dogs not home yet: built 2027-01-01 (bundle section `not_home`, migration 0053; in `plans/kennelos-contract.md` Part C).
- Linked sample and the demo site: built ([`plans/done/linked-sample.md`](plans/done/linked-sample.md)).
- Seeing a family's portal as they see it: built 2026-11-13 ([`plans/done/family-view.md`](plans/done/family-view.md)).
- **Preview your portal** (2026-11-25): her portal with a made-up family and puppy before she adds
  anyone, from the Portal tab and Portal settings; a band moves the day (a week before, the day
  after, a month after, a day or week either way). Nothing stored. No migration, no version bump.
- The go-home bag: built 2026-11-21 ([`plans/done/portal-go-home-bag.md`](plans/done/portal-go-home-bag.md)).

## Review ([`review/senior-review-2026-11.md`](review/senior-review-2026-11.md), 2026-11-10)

Verdict: keep the code, fix how it reaches production. Done: backup, tests on every
change, a plain page for unexpected errors, migrations applying themselves (item 1), a
limit on wrong `/ops` tokens (item 4). Descoped (the owner): required checks before a
merge. The portal's phase 1 gate passed 2026-11-24.

## Loose ends ([`loose-ends.md`](loose-ends.md))

- Step 1, the quick finishes, built 2026-11-14 (#1, #11, #12, #13, #17, #18), with
  `ASSET_VERSION` 26.
- Step 2, one sign-in, not two (#15), built 2026-11-14: breeder and family sign-in share
  `signin.js`; the KennelOS copies checked against KennelOS and held by a test. For
  KennelOS: refuse `<` and `>` in an email address, as KennelPort does.
- Step 3, page addresses (#2) and the forms' fields (#3), built 2026-11-14 on one branch:
  the breeder's Address beside her menu name, old addresses redirect from Publish; Forms
  in the admin view (fields on or off, required, order, words, her own questions).
  Migration 0035 (`site_pages.path`, `stories.answers`). No version bump.
- Step 4, the parked code review (#14), started 2026-11-15: session 1 (the bundle contract)
  done, [`review/findings/01-bundle-contract.md`](review/findings/01-bundle-contract.md):
  2 S1, 1 S2, 4 S3. Both S1s fixed 2026-11-15 (migration 0036, `products` and `extras`
  `hidden_by_kennelos`): a product or extra KennelOS stops sending is hidden, not deleted, and
  stays in the portal; a dog's last KennelOS health result can be removed. No version bump.
  Session 2 (link lifecycle, findings `02-link-lifecycle.md` on branch `ccr-a5707191-duiaog`):
  its data-loss findings 1, 2, 4 and 5 fixed 2026-11-15 (migration 0037, `products` and
  `extras` `show_on_site`): Unlink makes a hidden product or extra hers, off by her own switch;
  stopping the last device no longer unlinks; extras, steps and health results match on a
  relink instead of doubling; Unlink asks first; a slid session re-sends its cookie. Findings
  3, 6, 7 and 8 still open. No version bump.
  **Next:** the other sessions (`review/session-prompts.md`), then 10.

## Parked

- The version-1 code review ([`review/plan.md`](review/plan.md)): written 2026-11-03; session 1
  ran 2026-11-15 (KennelOS paths for session 1 checked). Brought up to date 2026-11-14 (file lists, then questions for every
  feature built since 3 November, sessions 11 and 12, prompts and index); targets `main`
  at the merge of page addresses and the forms. **Next:** sessions 2 to 12.
  KennelOS paths for sessions 2, 4, 5 and 9 are still unchecked.
- After version 1: [`plans/backlog.md`](plans/backlog.md).
