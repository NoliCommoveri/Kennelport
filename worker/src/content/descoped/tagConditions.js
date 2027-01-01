// Tag conditions the owner descoped (2027-01-01): not offered on the Tags screen. Page
// blocks still offer them, and a tag made with one before keeps it. To bring one back, move
// its line to TAG_CONDITIONS in content/tags.js (README.md here).
//
// Each: its field (content/fields.js) and what it asks, shown under it on the screen; `ops`
// limits what it can ask, where that helps.
export const DESCOPED_TAG_CONDITIONS = Object.freeze({
  dog: [
    // Titles
    { field: 'has_titles', help: 'It has a title of any kind, a championship or not.' },
    { field: 'title', help: 'It has the one title you name, exactly: CH doesn\'t find a GCH.' },
    { field: 'titles', help: 'The text of its titles, anywhere in it: "ch" also finds RATCHX.' },
    { field: 'title_organization', help: 'It has a title from the organization you name.' },
    // Where it's from
    { field: 'country_of_origin', help: 'It comes from the country you name, imported or not.' },
    { field: 'import_country', help: 'It was imported, from the country you name.' },
    { field: 'foreign_bloodlines', help: 'An ancestor comes from another country, whether or not it was imported.' },
    { field: 'ancestor_country', help: 'An ancestor comes from the country you name.' },
    // Its pedigree
    { field: 'ancestor_title', help: 'An ancestor has the one title you name.' },
    { field: 'parent', help: 'Its sire or dam is the dog you name.' },
    { field: 'sire.call_name', help: 'Its sire is the dog you name.' },
    { field: 'dam.call_name', help: 'Its dam is the dog you name.' },
    // On the site
    { field: 'life_stage', help: 'Where it is on the Dogs page: breeding, up and coming, retired and so on.' },
    { field: 'residence', help: 'It lives with her, with a co-owner, or isn\'t hers.' },
    { field: 'co_owned', help: 'It is co-owned, wherever it lives.' },
    { field: 'co_owned_with', help: 'It is co-owned with the kennel you name.' },
    { field: 'lives_with', help: 'It lives at the co-owner\'s kennel you name.' },
    { field: 'owner_name', help: 'Its owner, for a dog that isn\'t hers.' },
    { field: 'price', help: 'Its price, while it shows one.' },
    // Health
    { field: 'has_health', help: 'Any health result shows on the site.' },
    { field: 'test_kind', help: 'It shows a health test of the kind you name.' },
    // About the dog
    { field: 'call_name', help: 'Its call name.' },
    { field: 'registered_name', help: 'Its registered name.' },
    { field: 'sex', help: 'Girl or boy.' },
    { field: 'color', help: 'Its color.' },
    { field: 'breed', help: 'Its breed.' },
    { field: 'registry', help: 'The registry it is registered with.' },
    { field: 'age', help: 'Its age in whole years.' },
    { field: 'date_of_birth', help: 'Born before or after a date.' },
    { field: 'weight', help: 'Its weight, as written.' },
  ],
  puppy: [
    { field: 'name', help: 'Its name.' },
    { field: 'collar', help: 'Its collar.' },
    { field: 'sex', help: 'Girl or boy.' },
    { field: 'color', help: 'Its color.' },
    { field: 'status', help: 'Its status, as the site shows it.' },
    { field: 'disposition', help: 'Its disposition in KennelOS, which Status already follows.' },
    { field: 'registration', help: 'Limited or full registration.' },
    { field: 'registry', help: 'The registry it is registered with.' },
    { field: 'price', help: 'Its own price.' },
    { field: 'litter.name', help: 'Its litter\'s name.' },
    { field: 'litter.stage', help: 'Its litter\'s stage, as the site shows it.' },
    { field: 'litter.kennelos_status', help: 'Its litter\'s status in KennelOS, which the stage already follows.' },
    { field: 'litter.born_on', help: 'Its litter was born before or after a date.' },
    { field: 'litter.kennel', help: 'Her litter, or another kennel\'s.' },
  ],
});
