# Descoped

Things the owner took off a screen but may want back. Nothing here is loaded by the
site. `tests/tags.test.js` checks that each descoped tag condition still works, so one can
be brought back at any time.

- **`tagConditions.js`**: every tag condition no longer offered on the Tags screen
  (2027-01-01), with its name and what it asks. To bring one back, move its line to
  `TAG_CONDITIONS` in `content/tags.js`. For a pup's, also set `PUP_TAGS` there to true.
  The code that reads each one is still in `content/fields.js`, because page blocks use it.
- **`championList.js`**: the owner's list of titles that make a champion, replaced by
  any championship (`content/champions.js`). How to bring it back is at its top.
