# Families' vet documents, albums and share links: plan

Asked for 2026-12-27 (the owner). Three things:

1. **Vet documents:** families add any vet paper, at any time, not only the first visit's
   record. The breeder sees all of them, and the page says so.
2. **Albums:** families add their own photos, in albums they name, and choose for each
   album whether the breeder can see it.
3. **Share links:** a view-only web link to one album, for people with no KennelPort account.

Vet documents and albums are built (2026-12-27); share links aren't. Written from a read of the code that day. Builds on
[`family-portal.md`](family-portal.md) sections 7 to 10; section 5 lists what it changes
there. Lines marked **(Q1)** and so on follow the owner's answers in section 7.

## 1. What the code does today

| Today | Where | Why it matters |
|---|---|---|
| The only family upload is the first visit's record | `portal/family.js`, `/family/vet/proof` | Everything here is new |
| Each upload takes the last one's place: only the newest is linked, on both sides | `store.js` `saveFile`, `proof_file_id` | A follow-up paper pushes the first visit's record out of sight |
| Once she accepts the record, the upload form is gone | `family.js` `vetPage` | This is the follow-up papers problem families have now |
| An upload marks the first visit's record as in, and waiting for her again | `saveFile` | A later paper must never go this way |
| `portal_files` already allows a third kind, `record`, that nothing saves, and families are refused it | migration 0023, `family/files.js` `serveFile` | Room for vet documents without rebuilding the table |
| Records shows one puppy: the open placement, else the latest | `store.js` `placementFor` | A family's second puppy would hide the first one's papers |
| **See their portal** draws exactly what the family sees | `portal/view.js` | It would show her the albums they hid from her |
| Photos on Photos and Records are the breeder's only | `pups.js` `photosOf` | Family photos need their own place |

## 2. Vet documents (built 2026-12-27)

Built as written below, with these differences: "First vet visit (your contract's)" is a
choice in **What is it?** rather than a second question; "New vet document" clears when she
opens the document, not the family's screen; a document's photos are 25 MB together at most;
the server takes the camera's data out of a photo rather than refusing it, and refuses only
an iPhone HEIC the browser couldn't convert. Added at the owner's ask: every document and
photo opens on a page with **Back** (`portal/viewer.js`), for her and for families.

### 2.1 The family

**Records gets a Vet documents card**, and its own page, `/family/documents`, with a Quick
link on Home from pickup on. It is not a sixth tab.

**Add a document:**

1. What is it? **Vet visit · Vaccines · Test results · Surgery or treatment · Receipt ·
   Insurance · Other**.
2. The date on it (today, unless they change it) and a short title ("Ear infection
   follow-up"). Clinic and a note if they like.
3. One PDF, or up to 10 photos as its pages, 10 MB each. Several pages stay one document.
4. Above the button, always: **"{Kennel} can see every document you add here."** The same
   line sits at the top of the page. It's a plain notice, not a box to tick.

**The list** is newest first, grouped by year, each with its date, the puppy's age that day
("14 months") and **Open**. The first visit's record and the contract stay where they are;
the current first visit record is listed here too. A record she declined, or one replaced by
a newer upload, doesn't appear: nothing tells a family theirs was turned down, as now.

- **No end date.** It works for the first two years, the length of the guarantee, and after.
- **Every puppy of theirs.** With more than one, a switch by name at the top.
- **After a death, a return or a rehoming**, the papers stay readable. After a death past
  pickup they can still add: a guarantee claim may need the vet's last report. Today's
  `active()` check would close this, so the page must not use it.
- **Removing:** they can remove a document they added, and it goes for both sides. The first
  visit's record can't be removed, only replaced until it's accepted, as now. **(Q1)**

### 2.2 The first visit keeps its own path

The Vet visit page's upload stays what answers the contract: it alone marks the visit's
record as in, and she alone accepts or declines it. A document added on the new page
**never** touches the deadline, the reminders or the acceptance.

- When no first visit record is in and they choose **Vet visit**, the form asks **"Is this
  {puppy}'s first visit, the one your contract asks for?"** Yes sends it the first visit's
  way. Without this, a family could file it in the wrong place and look like they missed it.
- Once a record is in, the Vet visit page gains **Add a follow-up document**, opening the
  new form. That fixes the real case families hit now.

### 2.3 The breeder

- **On the family's screen:** a Vet documents card for each puppy, under the Vet visit card,
  with the family's list, the puppy's age at each one, **Open**, and a filter by type.
  Earlier uploads of the first visit's record, hidden today, are listed for her here.
- **Today:** "New vet document: Opal", under Needs you, until she opens it. Several from one
  family are one line. Activity lists each one added or removed.
- **There's nothing to accept.** She reads them; only the first visit has Accept and Decline.
- **Health records stay hers.** A document doesn't add a row to Shots, tests and vet visits.
  (Since 2026-12-31 a family can add their own shots and deworming there: build log.)
  Beside a document, **Add to health records** opens her existing form with its date and type
  filled in.
- Her new lines go in `manage/wording-portal.js`.

### 2.4 Storage

`portal_files`, kind `record`, with added columns: `doc_id` (pages of one document share
it), `doc_type`, `title`, `clinic`, `note`, `dated_on`, `seen_at`. They're all nullable, so
it's safe on live data. An index on (`site_id`, `kind`, `seen_at`) serves Today.

- `saveFile` keeps its checks (type by the file's first bytes, 10 MB). `serveFile` lets a
  family open their own `record` files.
- A photographed page can carry where it was taken. The browser re-saves photos before
  sending, which drops it, and the server refuses a photo that still has it, as
  `photos.js` does. PDFs go as they are.
- Limits: 200 documents and 500 MB a puppy, with a plain message at the limit.
- Merging two puppy records already moves `portal_files`; deleting a family already removes
  the files. Both need a test with the new kind.

## 3. Albums (built 2026-12-27, migration 0050)

Built as below, with these differences:

- **Newest first,** albums and photos both, so neither table has a `sort` column; there's no
  reordering. `portal_albums` has `seen_from` (when she was last let see it) and the photos'
  date is `added_at`.
- **The photo is made smaller by the portal's own script** (`public/_kp/f/portal.js`), sharing the vet
  documents' code, not `photos.js`. One goes up at a time. The server checks both pictures
  and takes out the camera's data (`portal/camera.js`).
- **Every read says who is asking** (`portal/albums.js`, FAMILY or BREEDER; none given is an
  error), and for the breeder the album's switch is part of the query.
- **Her screens that show an album aren't kept for offline use** (`vary: *`): the Site
  Manager's app keeps the last copy of each screen it opens, and an album turned off would
  have still opened with no signal. That includes the family's own screen while it shows albums.
- **Activity doesn't name the album.** Photos added before it was turned on count from then.
- **Nothing on Photos says there are no albums, or how full they are,** since "See their
  portal" would then be saying something about the hidden ones.
- **Link on** waits for share links.

### 3.1 The family

The **Photos** page keeps the breeder's photos of their puppy first, then **Your albums**: a
cover, name, count and who can see it, and **New album**.

- **New album:** a name, and **"Can {Kennel} see this album?" No / Yes**, starting at
  **No**. It can be changed any time, for that whole album.
- **In an album:** Add photos (several at once, with progress), a caption, choose the cover,
  move to another album, remove, download one. Rename or delete the album.
- A pill on every album says who can see it: **Just you**, **{Kennel} can see**, and **Link
  on** when a share link is live. The page never says "private" while a link is on.
- Albums belong to the **family**, not to one puppy, so they last through a second puppy or
  a loss. After a loss before pickup they stay under Photos, one of the two tabs left.
- Photos only. Video waits for the photo package work (`family-portal.md` 8.3).
- Her photos of the puppy can't go in a family's album in this version: a share link would
  then give out her photos.

### 3.2 The breeder

- **On the family's screen:** an Albums card with only the albums they've let her see, to
  view. With none, no card, and no count of the others. **(Q2)**
- **Turning it off takes the album away from her at once.** She sees it while it's on; she
  has no copy in her library.
- **Seeing isn't permission to post.** The card says **"Ask the family before posting these."**
  A family's "OK to post" is still the main plan's phase 3, with its consent record.
- **See their portal leaves hidden albums out**, their counts and share links too, enforced
  where the album is read, not only in the page. An address typed by hand answers Not found.
- **Today's Activity** says "Added 12 photos" only for an album she can see. No Needs you line.

### 3.3 Storage

Two new tables, both with `site_id`, in `SITE_TABLES` and the backup format doc:

- `portal_albums`: `id`, `family_id`, `name`, `cover_id`, `breeder_sees` (0 by default),
  `sort`, `created_at`, `updated_at`.
- `portal_album_photos`: `id`, `album_id`, `family_id`, `r2_key`, `thumb_key`, `type`,
  `bytes`, `width`, `height`, `caption`, `sort`, `uploaded_at`. Files go under
  `sites/<site>/portal/family/<family>/`, so closing a site removes them.

**Never in the site's `photos` table:** that one feeds her photo library, the handbook's
picker and the website, so a hidden family photo could turn up there. It also keeps families
from using up her site's photo limit.

- The browser resizes to 2400px plus a 400px thumbnail, using the shared code in
  `public/_kp/m/photos.js`; `checkPhoto` checks both on the server. Adding photos needs the
  script; everything else works without it.
- **Limits:** 30 albums and 500 photos a family, 3 MB a photo. **(Q3)** At about 1.2 MB each, 100
  families all at the limit is about 60 GB: under $1 a month at R2's price, checked 2026-12-27
  ($0.015 per GB-month, the first 10 GB free, no charge for downloads).
- The page says **"Keep your own copy of the photos that matter most."**

## 4. Share links

### 4.1 What it does

On an album: **Share with a link** opens a sheet that says **"Anyone with this link can see
this album, without signing in. They can't add or change anything."** Then **Make the link**,
**Copy link** and the phone's own share menu.

- **Turn off the link** works at once. Turning it on again makes a new link, so an old one
  passed around never comes back to life.
- It has no end date; the pill **Link on** and its start date show on the album. **(Q4)**
- One link, one album. Photos added later show on it too, and the sheet says so.
- It's separate from **Can {Kennel} see**: the two switches never move each other. If the
  breeder is sent the link, she can open it like anyone else.

**The visitor sees** the album's name, its photos and captions, tap for full size, and the
kennel's logo at the foot, linked to its website. No family name, address, puppy records or
other albums. View only means no changes: nobody can stop a visitor saving a picture, so the
sheet doesn't promise that.

### 4.2 How it's kept safe

- **Address:** `/family/shared/<link>`, already the portal's, so no page of hers can clash.
  It's routed **before** sign-in and her view cookie, and never reads either.
- **The link** is the share's id plus a signature made with `EMAIL_HMAC_KEY`, as
  `portal/view.js` does. It can't be guessed, can be copied again later, and isn't stored.
- **Every request**, page and photo, checks that the share is on, the album and the family
  are there, and the portal is on. A photo is served only if it's in that album.
- `noindex`, no referrer, GET only, and photos kept by a browser for 5 minutes at most, so
  turning it off means off. A wrong, old or turned-off link all give the same page: "This
  album isn't shared any more."
- The preview in a text message shows the album's name and the kennel's, not a photo.
- **Table** `portal_album_shares`: `id`, `site_id`, `album_id`, `family_id`, `created_at`,
  `ended_at`. No list of visitors is kept.

### 4.3 Someone else's photos on her website's address

These pages are public, on the breeder's own domain, and she may not be able to see what's
on them. So before links ship:

- **Portal settings: "Families can share albums with a link"**, hers to turn off. Off stops
  every link at once; on again brings them back. **(Q5)**
- **Report this album** at the foot of the page, to KennelPort's support address.
- `/ops` can end one share or remove an album.
- Family uploads are part of the parked content rules
  ([`portal-multi-breeder.md`](portal-multi-breeder.md) 2.1). Terms section 12 already bars
  harmful content, which covers the first breeder; the fuller rules come before open sign-up.

## 5. What changes in decisions already made

| Now | Becomes | Why |
|---|---|---|
| A photo shared with her is **copied** into her albums (main plan 10.4) | She sees it while it's shared, no copy. A copy is made only with "OK to post", when that's built | A switch that leaves a copy behind isn't a real choice |
| An account unused for 12 months is deleted (10.1; not built) | Never while it holds vet documents or albums, unless the family or she deletes it | A family may only come back in year two, with a guarantee claim |
| Sharing with relatives is "a later option" (8.3) | Built here for family albums; the photo package can use the same link | |
| Erasing an account keeps the contract and first visit record | Keeps **every vet document** for her too; albums, photos and links go at once **(Q1)** | They may be needed for the guarantee |

**So the words change too**, in the same build as the feature:

- **Delete our account** must name vet documents among what the kennel keeps, and say albums
  and share links go for good.
- **Privacy policy section 5** (`front.js`) says what families added is deleted at once.
  With documents kept, that would be untrue. It also needs albums, share links and that
  KennelPort's own staff can reach stored files (the `/ops` full backup holds them all).
- So nothing says "only you can ever see this". **Just you** is about who the portal shows it to.

## 6. Building it

Three branches, each useful alone. Each carries **one migration, which applies itself to the
live sites on merge**; all three only add.

| # | Branch | Holds |
|---|---|---|
| 1 | **Vet documents** | Section 2, the delete-account and privacy words for documents, the puppy switch |
| 2 | **Albums** | Section 3, the See their portal rule, the 10.1 and 10.4 changes, the photo words |
| 3 | **Share links** | Section 4, her setting, Report, the `/ops` controls |

**Wherever data is moved or deleted**, both new kinds must be handled: `deleteFamily`,
`eraseFamily`, `mergeFamily` (albums and shares move by `family_id`), `mergePlacement`,
`SITE_TABLES`, `backup-format.md`. A family she deletes keeps everything through the 30 undo
days, but its share links stop at once.

**The look:** the prototype's `famPhotos` (gallery and tiles) for albums, `famRecords` (the
document tiles) for documents, and `admFamily` for her cards. The add forms and the share
page have no prototype screen; they're built from its parts. Checked at 390px and on a
computer in Classic, Forest and Cream, and Classic's card colours in turn.

**Versions:** each branch changes `public/_kp/f/`, so `PORTAL_VERSION` will need the owner's
yes; `APP_VERSION` too if her screens need new CSS.

**Tests that must exist:**

- A follow-up document leaves the deadline, reminders and acceptance alone, and the first
  visit's record stays linked.
- One family can't open another's document, album or photo, by id.
- A hidden album is out of her family screen, Activity and See their portal, and its photo
  addresses answer Not found to her.
- A turned-off link stops the page **and** its photos; a new link doesn't revive the old one.
- A share never serves a photo from another album.
- Erase keeps documents and removes albums, their files and links. Merge loses nothing.
  A backup restores all of it.

**Not in this plan:** video, comments or likes, a visitor adding photos, families' albums on
the website, reading documents automatically, sending documents to KennelOS.

## 7. Questions for the owner

All answered by the owner on 2026-12-27.

1. **Answered 2026-12-27: yes to both.** **Documents: can a family remove one, and does she keep them after they delete their
   account?** Recommended: yes to both. They can fix a mistake while they're here; after
   that she keeps what's left for the guarantee, and the page says so first.
2. **Answered 2026-12-27: no.** She isn't told that hidden albums exist, or how many. **Should she know hidden albums exist?** Recommended: no. A count invites an awkward
   question.
3. **Answered 2026-12-27: yes,** start with 30 albums and 500 photos a family. **Are 500 photos and 30 albums a family right?** Recommended: start there; it's easy to raise.
4. **Answered 2026-12-27: no.** The family can turn one off any time. **Should a share link end by itself?** Recommended: no. Grandparents keep the link, and
   it can be turned off any time.
5. **Answered 2026-12-27:** on for the first breeder's site once she agrees; off for any other breeder until they turn it on. **Are share links on for a breeder from the start?** Recommended: on for the first
   breeder once she's agreed to it, off for any other until they turn it on, since the pages
   sit on their own web address.
