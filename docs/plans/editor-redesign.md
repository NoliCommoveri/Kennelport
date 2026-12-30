# Dog and litter editor redesign: what every field does

Grounding for the redesign of the dog, litter and puppy editors in the Site Manager.
Read from the code on 2026-12-30, not from the older plans. The owner's decisions are in
section 8. The next step is a prototype of
the editors in `docs/reference/`, with clearly labelled tiles; build from it once the owner
approves it.

**Scope:** the redesign will eventually cover every screen of the KennelPort Site Manager. These
three editors (dog, litter, puppy) are the top priority and go live before any others.

**What the owner dislikes today:** a switch *and* a separate section for Co-owned and for
Outside dog; long walls of help text (25 help lines, about 400 words, on the dog form; 16 and
about 340 on the litter form).

**Where the mess comes from:** `family-portal.md` 7.3 asked for every on/off setting together
at the end of a form. `fields()` in `manage/forms.js` does that by pulling out every yes/no
field, so a switch always sits apart from the fields it governs. This redesign replaces that rule
for these editors.

In the tables, **K** marks a field KennelOS owns on a record that comes from it: shown,
not editable. *K if sent* depends on what KennelOS sent for that dog. *K prices* applies with
Use my KennelOS prices on. "Blocks" means the owner's block conditions and tags by rule.
Where things show is the default layout; the owner can change it per site.

## 1. The main findings

1. **A section does nothing without its switch, and says nothing.** Owned by, Lives with,
   Co-owned with and Bred by are **erased on save** if their switch is off. Turning a switch off
   and saving erases them too. Rules: `content/records.js` `coOwnedRules`, `outsideRules`,
   `stageRules`, `litterOutsideRules`.
2. **Three switches answer one question: whose dog is it?** Co-owned, Lives with a co-owner
   and Outside dog only make four real states (section 3).
3. **Outside dog overrules other choices.** On save it clears everything co-owned and turns Up
   and coming or Looking for a home back into Breeding dog.
4. **Fields that change nothing a visitor sees by default:**
   - *Date of death*: saved, never published, shown nowhere.
   - *Breed*: only blocks read it. The dog's page and card always print the **kennel's** breed,
     so a different breed typed here still shows as the kennel's.
   - *Country of origin*: never printed on a card or page. Blocks can read it, and it helps work out Import-descended and Foreign
     bloodlines.
   - *Imported from*: used only while Imported is on, and then in the Origin line, which is off
     by default on both the card and the page.
   - *Asking price*: only for Looking for a home, with the site's Show prices of extras and
     adults on.
5. **Role and Life stage overlap.** Role is free text printed beside the breed ("Dam",
   "Retired"); Life stage decides where the dog shows. They can contradict each other.
6. **A health result needs three yeses:** its own Show on my website, This is a normal result
   (unless the dog's setting is All ticked results), and the dog's setting not None. The setting
   is far from the results.
7. **Some help text points the wrong way.** Co-owned says "the kennels below" and Outside dog
   says "set its sire or dam below"; both are above.
8. **Dam and Sire lists offer every dog**, either sex, on dogs and on litters.
9. **Unsaved edits are lost without warning.** Videos, health results, puppies, Make a dog
   record and Remove are separate forms or pages from the main Save.
10. **A new record shows only the main form.** Its videos, pedigree, health or puppies appear once it
    is saved, and Add returns to the list, not to the new record.

## 2. The dog editor

| Field | What it controls | |
|---|---|---|
| Call name | Name everywhere, including a litter's parents and a family's portal; makes the web address. Required | K |
| Sex | Girls or Boys on the Dogs page; card and page. Required | K |
| Registered name | Under the name on card and page; parent card on a litter's page | K |
| Born | "Born" on the page; age in blocks | K |
| Color | Card, page, parent card | K |
| Weight | Card, page | hers |
| Role | Beside the breed on card and page | hers |
| Registry | Card, page, parent card | K |
| Titles | Card, page, parent card, pedigree; decides Champion-descended for its descendants | K |
| Sire, Dam | Links on its page; puts it under Offspring on the parent's page; pedigree and descent | K if sent |
| Sire / Dam, if not one of your dogs | The parent's name as plain text | K if sent |
| Country of origin | Nothing printed (finding 4) | K if sent |
| Imported from | Origin line, only with Imported on | K if sent |
| Breed | Blocks only (finding 4) | K if sent |
| Photo | Card, page, parent circles on litters. Without one, her dog is listed in Needs you | hers |
| About | Back of the card, page, search description | hers |
| **Life stage** | Where it shows: Breeding dog in the main list; Up and coming and Looking for a home in their own sections (the latter with Ask about); Retired and In memory in no default section, though their page still opens | K |
| Health results shown | Normal only, All ticked, or None | hers |
| Asking price | Finding 4 | hers |
| Date of death | Nothing (finding 4) | K |
| Tags | Pills where the owner places them, a ribbon if the owner made it one. No field if the owner allows no tags | hers |
| Lives with | Partner kennel named on its card and page, and its logo in the Co-owned section. Needs Co-owned **and** Lives with a co-owner | K |
| Co-owned with | "Co-owned with" on its page. Needs Co-owned. The list is Partner kennels | K |
| Owned by, Owner's website | "Owned by" on its page, linked. Needs Outside dog | K if sent |
| Show on my website | Off: no card or page; litters and offspring still print its name, unlinked | hers |
| Co-owned | Allows the two co-owned fields; alone it changes nothing visible | K |
| Lives with a co-owner | On: only in the Dogs page's Co-owned section, not in the main list or on Home | K |
| Outside dog | On: in none of her groups. Shows by its own page, as a litter's parent, as offspring, or in a block that asks for it | K if sent |
| Imported | "Import" in the Origin line; makes its descendants Import-descended | K if sent |
| Leave out of Import-descended | Never counted or labelled as import-descended | hers |
| Leave out of Champion-descended | Likewise for champion; blocks only | hers |
| Web address | Page address; empty makes one from the name; old ones redirect | hers |

**Separate cards under the form, each saving on its own:** Remove this dog; Videos and posts
(up to 12); Pedigree (four generations, with Make a dog record for a parent known only by
name); Health results (list, opens its own screen).

**A health result:** Test, Result, Date, Link to check it (makes the result a link on the dog's
page) and This is a normal result are K. Show on my website is hers, and starts **off**. Date is
saved but not printed.

## 3. Whose dog it is: the four real states

| State | Stored as | Extra fields that apply | Where it shows |
|---|---|---|---|
| Mine | all off | none | By Life stage |
| Co-owned, lives with me | `co_owned` | Co-owned with | Like mine, plus "Co-owned with" on its page |
| Co-owned, lives with them | `co_owned` + `lives_away` | Co-owned with, Lives with | Co-owned section only |
| Another kennel's | `outside` | Owned by, Owner's website | None of her groups |

One choice of four, revealing only its own fields, can replace three switches and two sections
with **no change to what is stored**. Life stage already works this way: one choice written to
three columns (`manage/screens/dogform.js`).

## 4. The litter editor

| Field | What it controls | |
|---|---|---|
| Name | Heading of its card, page and section; makes the web address. Follows KennelOS's name until she changes it | hers |
| **Stage** | Planned: Coming up. Born: the Puppies page, once it has a puppy that shows. Past: off the Puppies page, no litter price or deposit; still on its parents' pages. Decides which other fields matter | K |
| A line about the litter | Planned card, litter page, its section on the Puppies page. **Not** on a born litter's card | hers |
| Dam, Sire (and "if not one of your dogs") | Names, circles and parent cards; linked when the dog is on the site; the parents in a family's portal | K |
| Born | Heading of its page and section, card, puppy pages, portal | K |
| Ready to go home | "Going home"; the day after it, its available puppies become Older puppies; portal | K |
| Deposits open | Until that day: Available soon or Coming up, and puppies read "Available on…". Empty: available now | K |
| Label for a planned litter | Small line over a planned litter's name | hers |
| Expected | "Expected" on a planned card | K |
| Going home (planned) | "Going home" on a planned card | hers |
| Price, girl / boy | Puppy prices and the litter's range. One left empty copies the other | K prices |
| Full registration adds, girl / boy | Added to the price of a puppy marked Full; otherwise the surcharge line under Ask about full registration | K prices |
| Deposit, girl / boy | "Deposit" on card and page | K prices |
| A note under the prices | Under the prices | hers |
| Show prices | Off: no price, deposit, surcharge or price note is published; reads "Contact us for pricing" | hers |
| Show placed puppies | Off: placed puppies leave the site; on, they read Reserved | hers |
| Families can ask about full registration | The Ask link on the litter and on each available puppy with no registration set. Needs the Contact page on (or an outside litter's waitlist link) | hers |
| Show each puppy's tagged photos | **Publishes** photos she tagged as a puppy, otherwise private. Keep that warning | hers |
| Show on my website | Off: the litter and its puppies leave the site | hers |
| Outside litter | Another kennel's: never on her Puppies page, Home or forms; only in a block that asks for it | hers |
| Bred by, Their website | "Bred by" on card and page. Needs Outside litter | hers |
| Waitlist link | Where that litter's waitlist and Ask buttons go; empty hides them. Needs Outside litter | hers |
| Web address | As for a dog | hers |

**Separate cards:** Remove, Videos and posts, Puppies (list, own screens), Photos of this litter
(view only; chosen on the Photos screen).

**Fields that matter by stage:** Planned uses the label, Expected and Going home (planned),
not Born, Ready or Deposits open. Born is the reverse. Past shows only Born and Ready to go home.

## 5. The puppy editor

| Field | What it controls | |
|---|---|---|
| Name, Sex | Card, page, portal. Both required | K |
| Collar | Card, page | K |
| Color | Card, page, portal | K |
| **Status** | Available, Placed (reads Reserved), Joining our program, Still deciding (new ones start here), Hidden. The owner's rules set each one's words, colour, price and Ask button. It is the puppy's only on/off: there is no Show switch | K |
| Registration | Limited or Full; empty reads Limited and allows the Ask link. Full raises the price. Also in the portal | K |
| Registry | Card, page, portal | K |
| Its own price | Replaces the litter's price; needs the litter's Show prices | hers |
| Photo | Card, page, portal | hers |
| About | Card, page | hers |
| More photos link | "See more photos" on its page | hers |
| Web address | As for a dog | hers |

Status can also be changed on the quick Puppies screen (`/puppies`).

## 6. What the redesign must keep

- **Every save sends the whole record.** A missing tick means off and a missing field means empty.
  A tile hidden or folded must still post its fields; a tile that saves by itself needs a
  partial save on the server first.
- **Warn before erasing** (section 8, decision 5). Today the text is erased at save with no message.
- **Locked fields** stay readable, and the server keeps KennelOS's values whatever is posted.
  Say "from KennelOS" once per tile, not on every line. On a linked dog most of About is locked,
  so a tile needs a good read-only state.
- **A field nobody placed still shows** (today under More), so a new one is never lost.
- **Wording is the owner's.** Labels and help lines are `LABELS` in `manage/forms.js`, and the
  owner may have reworded them. Section titles are hard-coded in `GROUPS`; move new tile titles
  to `manage/wording.js`. Shorter help is new wording for the owner to approve.
- **No inline styles or scripts** (`MANAGE_CSP`). CSS and JS live in `worker/public/_kp/m/`, and a
  change there needs the `APP_VERSION` question.
- **The form code is shared.** `fields()` also draws reviews, extras, products, albums, partners
  and kennel details.
- Dropped fields come off the form only: leave their columns, and keep accepting what KennelOS
  sends. The only migration this may need is for a litter's breed and the kennel's country (decisions 2 and 4).

## 7. A starting point for the tiles (a suggestion, not decided)

- **Dog:** header with photo, name, life stage and on/off · *About* · *Whose dog* (section 3) ·
  *Where it shows* (Life stage; price only for Looking for a home) · *Parents and pedigree* (one
  tile) · *Health* (the results with the setting beside them) · *Where it's from* (decision 4;
  leave-outs under More) · *Story and videos* · Web address and Remove last.
- **Litter:** header with name, stage and on/off · *Parents* · *Dates* (only this stage's) ·
  *Prices* (Show prices at its top) · *Puppies* · *Families can see* (placed puppies, full
  registration, tagged photos) · *Photos, words and videos* · *Whose litter* · address and Remove.
- **Help text:** at most one short line per field, only where the label isn't enough; the rest
  behind a small "?" or gone.

Components to reuse, from `docs/reference/portal-prototype.html`: `admEdit` (the puppy editor),
`admDogs`, the tile grid, segmented toggle, calendar page, photo rows and pinned action bar.

## 8. The owner's decisions (2026-12-30)

These win over sections 1 to 7, which describe today's code.

1. **Date of death goes.** KennelPort doesn't need it.
2. **A dog shows its own breed** where it differs from the kennel's, on its card and page. Today
   the kennel's breed is one text box in Kennel details (`sites.breed`), printed on every dog, so a
   kennel with two breeds can't be right. The owner calls that a bad design. **Decided**
   (answers of 2026-12-30, after the prototype):
   - KennelOS already sends each dog's breed (`lineage`, `siteExport.js`) and KennelPort stores it
     (`dogs.breed`); only the site ignores it. The card and page print it, locked like the rest.
   - A dog that didn't come with one: a Breed box, suggesting the breeds her dogs already have. A new
     dog's starts filled when all her dogs share one breed (ours).
   - **No list of breeds.** Kennel details keeps its one breed line, about the kennel.
   - A litter's breed comes from its parents ("Boston Terrier × French Bulldog"), **and she can type
     over it** ("Frenchton"). A parent with no breed: none shows until she types it. Needs a litter
     breed column.
   - Family Home uses the puppy's litter's breed, not the kennel's (`portal/family.js`).
   - When building: dogs and litters already live with no breed of their own must not lose the breed
     they show today (fill it in from the kennel's, or fall back to it).
3. **Role goes.** The line beside the name is the breed alone; the light card's line is the sex
   alone. The Dogs list shows Life stage in its place. Before removing it, check whether any
   site's blocks or tags by rule use Role (`content/fields.js`).
4. **Country of origin and Imported from stay two things**, and country of origin shows on the
   dog's page. The case: Cassius lives in Romania. She imported a dam already pregnant by him, so
   he is foreign but was never imported. He should show his country, with a "Foreign" tag or
   similar. **Agreed:** one question, Where is this dog from?, revealing only what it needs:

   | Choice | Fields | Stored as | On its page |
   |---|---|---|---|
   | Here | none | `imported` off, no foreign country | nothing |
   | Imported | Imported from; Country of origin if different | `imported` on | "Import • Romania" |
   | Lives abroad | Country | `imported` off, `country_of_origin` | "Foreign • Romania" |

   Foreign means not imported, with a country of origin other than the kennel's own country. That
   country is an owner setting today (`rules.dogs.home_country`), empty. **Decided:** the breeder sets
   it, Your country in Kennel details, starting as United States.
5. **A field that needs a choice isn't displayed until the choice is made.** If she changes
   the choice and something filled in would be erased, warn her first and name what goes
   ("Owned by: Crazy Cry's"). No warning when nothing is filled in. This includes the asking price
   when Life stage leaves Looking for a home, and a litter's stage-only fields.
6. **One Save, pinned at the bottom**, for the whole screen.
7. **Tiles are tapped** (after the first prototype, same day). A tile opens its own view; it isn't a
   section of a long page. A record's first screen is its tiles, on one phone screen.
8. **Whose dog stays at the top level, above the tiles, and decides which tiles there are.** No
   co-owner tile unless the dog is co-owned, and so on. **Agreed:** three answers (Mine, Co-owned,
   Another kennel's), with who a co-owned dog lives with asked in its Co-owner tile (stored as in
   section 3); no Life stage tile on another kennel's dog; Whose litter works the same way.
9. **Agreed as in the prototype:** Not my dog? stays on a dog from KennelOS; the Sire list shows boys
   and the Dam list girls (a dog with no sex filled in shows in both); a Past litter has no Prices
   tile, and its prices come back with Born; On your website beside the tiles on a computer and
   behind See it on a phone.

## Where the code is

`manage/forms.js` (`LABELS`, `GROUPS`, `field`, `fields`, `parseForm`) · `manage/screens.js`
(`collection`, `embedsCard`, `withChildren`, `litterPhotos`) · `manage/screens/dogform.js` ·
`content/model.js` (fields) · `content/records.js` (save rules) · `kennelos/bundle.js` (`OWNED`,
`ownedLineage`) · `publish.js` (what reaches the site) · `render/parts.js`, `render/pages.js`,
`render/pages/puppy.js` (where it shows) · `public/_kp/m/app.css` (`.fgroup`, `.switches`).
