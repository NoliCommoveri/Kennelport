// Forms from the content model: one input per field, in the model's order, with
// the words a breeder sees (LABELS) kept here, next to the inputs. parseForm()
// turns a submitted form back into the values the model checks.
import { escapeHtml as esc } from '../lib/html.js';
import { FEATURE_ICONS, COLLAGE_LAYOUTS, FOCUS, collageLayout } from '../content/model.js';
import { spotPlaces, customPages, homeBadgesPlaced } from '../content/blocks.js';
import { SCHEMES } from '../render/schemes.js';

// [label, hint] per field name; kind-specific entries win over the shared ones.
export const SHARED = {
  slug: ['Web address', 'The last part of this page\'s address. Leave empty to make it from the name. Old addresses keep working if you change it.'],
  photo_id: ['Photo', null],
  bio: ['About', null],
  color: ['Color', null],
  sex: ['Sex', null],
  registry: ['Registry', 'For example AKC or CKC. Shown on your site where set.'],
  status: ['Status', null],
  show_on_site: ['Show on my website', null],
  eyebrow: ['Small label above the heading', 'The letter-spaced line, like "OUR PARENT DOGS". Leave it empty and nothing shows.'],
  heading: ['Heading', 'Leave it empty and nothing shows.'],
  lede: ['Line under the heading', 'Leave it empty and nothing shows.'],
  name: ['Name', null],
  description: ['Description', null],
};
export const LABELS = {
  site: {
    kennel_name: ['Kennel name', null], tagline: ['Line under the name', 'Shown small in the header, like "The American Gentleman".'],
    blurb: ['One or two sentences about you', 'For the footer and for search engines.'], breed: ['Breed', null],
    monogram: ['Monogram', 'Up to 3 letters in the diamond at the top of the page, when you have no logo of your own.'],
    logo_photo_id: ['Your logo', 'Shown in place of the monogram at the top and foot of every page. Tapping it shows it full size. A square or diamond logo works best.'], town: ['Town', 'Town and region only, never a street address.'], region: ['State or region', null],
    contact_email: ['Email for families', null], contact_phone: ['Phone', null], facebook_url: ['Facebook page address', null],
    facebook_label: ['Facebook page name', null], instagram_url: ['Instagram address', null],
    scheme: ['Colour scheme', 'Colours, fonts and the little ornaments by headings, each with a light and a dark version. Preview, then Publish, to see it on your site.'],
    dark_mode: ['Dark mode', 'Follow each visitor\'s phone or computer setting, or always show the light version.'],
    show_other_prices: ['Show prices of extras and adults', 'Extras, and dogs looking for a home. Off: visitors see "Contact us for pricing". Litter prices have their own switch on each litter.'],
    pill_style: ['Pill style', 'How small labels are drawn across your site: a puppy\'s status, tags, and a dog looking for a home.'],
    group_health: ['Group health results by kind', 'On each dog\'s page: genetic tests, OFA / PennHIP and other tests each under their own heading, sorted by KennelOS. Off: one list.'],
  },
  dogs: {
    tags: ['Tags', 'Shown as small labels on this dog\'s cards, where your site shows them.'],
    call_name: ['Call name', null], registered_name: ['Registered name', null], role: ['Role', 'For example Dam, Sire, or Retired.'],
    date_of_birth: ['Born', null], weight: ['Weight', 'For example "45 lb". Shown on the dog\'s card and page. Your website only: KennelOS never changes it.'], titles: ['Titles', 'For example CH, CGC.'],
    life_stage: ['Life stage', 'Breeding dog: with your girls and boys. Up and coming: a young dog you\'ve kept and aren\'t breeding yet. Looking for a home: an adult you\'re placing, with Ask about this dog. Retired and In memory: their pages come later. For a dog that isn\'t yours, only Breeding dog, Retired and In memory apply.'],
    price: ['Asking price, in dollars', 'Shown only with "Show prices of extras and adults" on under Kennel details; otherwise "Contact us for pricing".'],
    died_on: ['Date of death', 'For a dog in memory.'],
    health_display: ['Health results shown', 'Only results you tick below ever show.'],
    co_owned: ['Co-owned', 'Owned with another breeder. Its page says "Co-owned with" each of the kennels below.'],
    lives_away: ['Lives with a co-owner', 'On: it shows only under Co-owned on your Dogs page, not with your own dogs or on Home. Off: it lives with you and shows like your own dogs.'],
    lives_with_kennel_id: ['Lives with', 'The co-owner\'s kennel it lives with now.'],
    co_owned_with_ids: ['Co-owned with', 'Its co-owners\' kennels. Add them under Partner kennels.'],
    outside: ['Outside dog', 'Not your dog: another kennel\'s, like a stud you bred to, or a puppy you sold that you want to feature (set its sire or dam to your dog below). It never shows with your own dogs or on Home; a litter can name it as dam or sire, and a Dog cards block can list outside dogs.'],
    sire_id: ['Sire', 'One of the dogs on your site. If he isn\'t, leave this empty and type his name below.'],
    dam_id: ['Dam', 'One of the dogs on your site. If she isn\'t, leave this empty and type her name below.'],
    sire_name: ['Sire, if not one of your dogs', null],
    dam_name: ['Dam, if not one of your dogs', null],
    imported: ['Imported', 'Brought in from another country. Your site can tag imports and the dogs descended from them.'],
    import_country: ['Imported from', 'For an imported dog only: the country it was brought in from.'],
    country_of_origin: ['Country of origin', 'Where it was born and registered, whether or not it\'s an import.'],
    breed: ['Breed', 'Leave empty for your kennel\'s breed.'],
    import_descended_off: ['Leave out of Import-descended', 'On: this dog isn\'t counted as import-descended, even with an imported ancestor. For a pedigree that isn\'t complete.'],
    champion_descended_off: ['Leave out of Champion-descended', 'On: this dog isn\'t counted as champion-descended, even with a champion ancestor.'],
    owner_name: ['Owned by', 'The kennel that owns it, for example "Oakridge Bostons".'],
    owner_url: ['Owner\'s website', 'Their name links here on its page.'],
    co_owned_heading: ['Co-owned section heading', 'Leave empty for "Shared with friends". The section lists co-owned dogs living with a co-owner.'],
    co_owned_lede: ['Line under the Co-owned heading', 'Leave empty for "Dogs we co-own, living with partner kennels."'],
  },
  partners: {
    name: ['Kennel name', null],
    url: ['Their website', 'Their name and logo link here.'],
    photo_id: ['Their logo', 'Shown small beside their name. A square logo works best.'],
  },
  health: { test: ['Test', 'For example "Patellas (OFA)".'], result: ['Result', null], normal: ['This is a normal result', null], date: ['Date', null], verify_url: ['Link to check it', 'For example the OFA page for this result.'], show: ['Show on my website', null] },
  litters: {
    name: ['Name', 'For example "The Gem litter" or "Willow × Boone".'], stage: ['Stage', null],
    outside: ['Outside litter', 'Not one of your litters: another kennel\'s, like foster puppies you raise for them, with their own waitlist. It never shows on your Puppies page, on Home or in your forms; a Litter cards or Pup cards block shows it when you set "Whose litter" to Another kennel.'],
    outside_name: ['Bred by', 'The kennel that bred them, for example "Oakridge Bostons". Shown as "Bred by" on the litter\'s card and page.'],
    outside_url: ['Their website', 'Their name links here.'],
    outside_waitlist_url: ['Waitlist link', 'The waitlist for this litter, for example its KennelOS waitlist. See the waitlist, Ask about this puppy and Ask about full registration open it. Empty: those buttons don\'t show.'],
    plan_label: ['Label for a planned litter', 'For example "Planned pairing" or "Upcoming heat".'],
    dam_id: ['Dam', null], sire_id: ['Sire', null], dam_name: ['Dam, if not one of your dogs', null], sire_name: ['Sire, if not one of your dogs', null],
    born_on: ['Born', null], ready_on: ['Ready to go home', null], expected_label: ['Expected (planned litters)', 'For example "Mid-February 2027".'],
    ready_label: ['Going home (planned litters)', null], summary: ['A line about the litter', null],
    deposits_on: ['Deposits open', 'Until this day the litter shows under Coming up, and its Available puppies read "Available on" this date. Empty: available straight away.'],
    price_female: ['Price for a girl, in dollars', 'With limited registration. Leave one sex empty if girls and boys cost the same.'],
    price_male: ['Price for a boy, in dollars', null],
    full_reg_female: ['Full registration adds, for a girl', 'A puppy you have marked Full shows the total price, never "+$300". Everywhere else your site shows the limited price, and this amount under "Ask about full registration" as the Full Registration Surcharge.'],
    full_reg_male: ['Full registration adds, for a boy', null],
    deposit_female: ['Deposit for a girl', null], deposit_male: ['Deposit for a boy', null],
    price_note: ['A note under the prices', 'For example "Prices are our intended base prices and may change before the contract is signed."'],
    show_prices: ['Show prices', 'Off: this litter and its puppies show "Contact us for pricing".'],
    show_placed: ['Show placed puppies', 'They read Reserved on your site. Off: placed puppies leave the site.'],
    show_puppy_photos: ['Show each puppy\'s tagged photos on its page', 'On: a puppy\'s page shows the photos you\'ve tagged as that puppy, as its own album. Your photo tags are private otherwise, so this is what publishes them: tick it only where every tagged photo is one you\'d put on the site.'],
    ask_full_reg: ['Families can ask about full registration', 'On: each puppy with no registration set (you\'d sell it either way), and the litter page, show "Ask about full registration", which opens your contact form with the litter and puppy filled in. With Show prices on, the Full Registration Surcharge shows under it.'],
  },
  puppies: {
    name: ['Name', null], collar: ['Collar', 'For example "pink collar".'],
    registration: ['Registration', 'Leave it empty while it isn\'t settled, or when you\'d sell either way: your site then reads Limited and shows the limited price, and families can still ask about full registration if the litter\'s tick below allows it.'],
    price: ['Its own price, in dollars', 'Usually empty, to follow the litter\'s prices. Shown exactly as typed.'],
    more_photos_url: ['More photos link', 'Where the rest of THIS puppy\'s photos live \u2014 your Google Photos or Shutterfly share for it. Shown under its photos on its page as "See more photos".'],
  },
  reviews: {
    quote: ['Review', null], rating: ['Stars', '1 to 5.'], first_name: ['Name shown', 'First name or family name only, like "The Rivera family".'],
    town: ['Town', null], puppy_name: ['Their puppy\'s name', null], home_month: ['Month they brought the puppy home', null],
    topic: ['Topic', 'Optional: groups reviews in the filter, like "health" or "temperament".'],
    status: ['Shown', null],
  },
  steps: { heading: ['Step', 'Its heading. Leave it empty and nothing shows.'], body: ['Short text', null], detail: ['More detail (opens on tap)', null], pay_link: ['Link to "How to pay" under this step', null] },
  expander: {
    heading: ['Heading', null], body: ['Text', null], start_open: ['Open when the page loads', null],
    places: ['Also show this question at the top of', 'It stays on your FAQ page as well. Use it for a question families need where they meet it \u2014 "limited or full registration?" at the top of every litter\'s page, say.'],
  },
  extras: {
    kind: ['Kind', null], grp: ['Group', null],
    site_description: ['Description on my website', 'Shown on your website instead of the description above. Leave it empty to show that one.'],
    details: ['More details', 'Shown when a family taps "More details" under it, where your website has one.'],
    price_from: ['Price (or lowest price), in dollars', null], price_to: ['Highest price, for a range', null],
    weeks: ['Weeks (homegoing packages)', null], lead_in: ['Line above the checklist', 'For example "Your puppy will continue receiving:".'],
    checklist: ['What\'s included', 'One item per line.'], closing: ['Closing paragraph', null], featured: ['Mark as "most complete"', null],
    show_on_site: ['Show on my website', 'Off: it leaves your website and stays in the family portal.'],
  },
  products: {
    name: ['Name', 'For example "TLC Puppy Food".'], grp: ['Group', 'Optional, a small label above the name, like "Food" or "Toys".'],
    photo_id: ['Picture', 'A logo or product photo of your own. Not needed when the brand\'s picture is filled in below.'],
    image_url: ['The brand\'s picture', 'Filled in from the embed code, and shown straight from the brand, as their referral program intends. Only some brands\' addresses can be shown this way; for others, the picture is copied into Picture above. Empty it to use your own picture instead.'],
    link_url: ['Your referral link', 'Where tapping it goes, in a new tab.'], link_label: ['Button wording', 'Leave empty for "Shop now".'],
    code: ['Discount or referral code', 'For example "AKBOSTON10". Shown as "Use code …".'], code_note: ['Line after the code', 'For example "for 10% off your first order".'],
    home_badge: ['Show as a badge on my home page', 'Its picture shows right under your banner, with its name and web address under it, linked to your referral link. Up to 2; they sit side by side, on phones too.'],
    website_url: ['Its website', 'Shown under its badge as a short address, like "skynanny.com". Leave empty to show your referral link\'s.'],
    badge_places: ['Also show its badge on', 'Its picture, name and web address, in a "We recommend" row on each page you tick. Up to 2 per page.'],
    transport: ['This is a transport service', 'A flight nanny or ground transporter: it shows as a badge on your Getting your pup home page, and not on Recommended products.'],
    show_on_site: ['Show on my website', 'Off: it leaves your website and stays in the family portal, with its codes.'],
  },
  pickup: {
    pickup_heading: ['Pickup: heading', 'Leave empty for "Picking up your puppy".'], pickup_text: ['How pickup works', 'Where and when families collect their puppy, what to bring, how long to allow. Leave a blank line between paragraphs.'],
    transport_heading: ['Transport: heading', 'Leave empty for "If you can\'t come to us".'], transport_text: ['How transport works', 'Flight nanny, ground transport, meeting halfway, fees and booking. Your transport services show as badges under this.'],
    travel_heading: ['Travel day: heading', 'Leave empty for "On the way home".'], travel_text: ['On travel day', 'What comes with the puppy, the health certificate, tips for the ride.'],
    badges_heading: ['Above your transport services', 'Leave empty for "Transport we trust".'], badges_note: ['Line under it', 'Optional, for example "We may earn a small commission when you book through these links."'],
  },
  products_page: { note: ['Note under the products', 'For example "We may earn a small commission when you order through these links."'] },
  hero: {
    banner_photo_id: ['Banner photo', 'A wide strip right under the menu, across the whole page. Make it 1600 × 640 px (5:2) for a sharp fit. Remove it for none.'],
    banner_focus: ['Banner: which part to keep', 'If the photo is taller than the strip: the part that shows.'],
    headline: ['Headline', 'Leave it empty and nothing shows.'], script: ['Script line', 'The handwritten-style line, like "and tuxedos to match". Leave it empty and nothing shows.'], intro: ['Intro', null],
    layout: ['Photo layout', 'Pick the boxes, then a photo for each box below. With fewer photos than boxes, your site uses a layout for that many.'],
    frame: ['Frame', 'In your site\'s colours.'],
    photos: ['Photos', null], primary_label: ['Waitlist button', null], secondary_label: ['Puppies button', null],
  },
  facts: { items: ['Facts', 'Up to 3 pairs, like "8 wks" / "Before going home".'] },
  story: {
    photo_id: ['Photo', 'A tall photo (4:5) beside your words: best at 1280 × 1600 px. With no photo, your words take the whole width.'],
    photo_frame: ['Frame round the photo', 'In your site\'s colours, like the frames on your Home page photos.'],
    script: ['Script word', null], text: ['Text', null], features: ['Three features', null], link_label: ['Link to your story', null],
  },
  waitlist: {
    line: ['Line', null], button_label: ['Button', null],
    closed: ['Waitlist closed', 'On: the application form is replaced by your message below, and no applications can be sent.'],
    closed_message: ['Message while closed', 'For example "Our waitlist for 2027 is full. Check back in the spring." Leave empty for a general one.'],
    form_heading: ['Application form heading', 'Leave empty for "Apply to join the waitlist".'],
    form_intro: ['Line under the form heading', 'For example "Your place on the list is set the day your application fee is received."'],
    offer_message: ['Offer pups email', 'What Offer pups on Your waitlist fills in, after "Hi <name>,". Leave empty for "It\'s your turn to choose a pup! Please review the available puppies on our website and reach out to us with your selection." A link to your Puppies page and your kennel name follow.'],
  },
  albums: {
    title: ['Title', 'For example "The Gem litter, week 6".'], description: ['A line about it', null],
    litter_id: ['Litter', 'Its litter\'s page links to it, and that litter\'s photos are offered first below.'],
    cover_photo_id: ['Cover photo', 'With none, the album uses its first photo.'],
    photos: ['Photos', 'Add or change photos opens all your photos, and can upload more. They show newest first.'],
    more_photos_url: ['More photos link', 'Where the rest of these photos live \u2014 your Google Photos or Shutterfly share, say. Shown under the album as "See more photos".'],
    show_on_site: ['Show on my website', null],
  },
  questions: {
    type: ['Kind of answer', null],
    label: ['Question', 'For example "Preferred sex" or "Tell us about your home".'],
    hint: ['Help text', 'Optional, shown small under the question, like "Who lives with you, other pets, your yard".'],
    required: ['Families must answer this', 'Off: it shows as "(optional)".'],
    options: ['Choices (for "A choice from a list")', 'One per line. The first is picked to begin with unless families must answer, so a first choice like "Either" or "Any color" works well.'],
  },
  about: { photo_frame: ['Frame round the photo', 'In your site\'s colours, like the frames on your Home page photos.'], text: ['Your story', 'Leave a blank line between paragraphs.'], facts: ['Facts', 'Pairs like "Litters a year" / "One or two".'] },
  contact: { location_note: ['Note about your location', 'For example "Exact address shared once your pickup is booked."'] },
  extras_page: { note: ['Note under the packages', null] },
  payment: {
    show_on_site: ['Show on my website', 'Off until you turn it on. It shows on your waitlist page under How to pay.'],
    show_methods: ['Show my payment methods here', 'The payment methods you take for this in KennelOS, for families to choose from. Off: your payment link and note instead.'],
    title: ['Heading', 'Leave empty for the usual name.'],
    due_note: ['When it\'s due', 'For example "after we approve your application" or "within 48 hours of choosing your puppy".'],
    methods: ['Ways to pay', 'One per row: the way, then what families need to pay that way, like "Venmo" and "@ak-bostons", or "Check" and "Payable to AK Boston Terriers". Amounts appear only if you type them here.'],
    note: ['What to write in the payment note', 'For example "your full name and AK application".'],
    pay_url: ['Link to your own payment page', 'Optional: Stripe, Square or PayPal. Shows as a button.'],
    pay_label: ['Button wording', 'Leave empty for "Pay online".'],
  },
  safe_notice: {
    enabled: ['Show the safe-payment notice', 'On your waitlist page and every puppy page. It warns families about scams that copy breeders\' photos and names.'],
    text: ['Wording', null],
  },
};

export const ENUM_WORDS = {
  sex: { female: 'Female', male: 'Male' },
  // Where a question or a badge can show (model.js PLACE_KEYS): the tick boxes on a
  // FAQ question and a product list the ones the owner has placed (placeChoices).
  place: {
    home: 'Home page', about: 'Our story page', reviews: 'Reviews page', contact: 'Contact page', dogs: 'All our dogs page', litters: 'Puppies page',
    older: 'Older puppies page', albums: 'Photo albums page', how_it_works: 'The steps page', extras: 'Extras page', products: 'Recommended products page',
    pickup: 'Getting your pup home page', policies: 'Policies page', faq: 'FAQ page', waitlist: 'Waitlist page', waitlist_help: 'The "Using your status page" page',
    dog: "Every dog's profile", litter: "Every litter's page", puppy: "Every puppy's profile",
  },
  life_stage: { breeding: 'Breeding dog', upcoming: 'Up and coming', for_sale: 'Looking for a home', retired: 'Retired', remembered: 'In memory' },
  status_puppies: { available: 'Available', placed: 'Placed (shows as Reserved)', staying: 'Joining our program', coming_soon: 'Still deciding', hidden: 'Hidden' },
  registration: { limited: 'Limited', full: 'Full' },
  status_reviews: { approved: 'Shown', hidden: 'Hidden' },
  health_display: { normal_only: 'Normal results only', all: 'All ticked results', none: 'None' },
  stage: { planned: 'Planned', current: 'Born (current)', past: 'Past' },
  banner_focus: { top: 'The top', middle: 'The middle', bottom: 'The bottom' },
  frame: { mat: 'A soft mat around each photo', double: 'A mat with a fine inner line, like a framed print', sprig: 'A leafy vine round each photo', none: 'No frame' },
  photo_frame: { none: 'No frame', mat: 'A soft mat around the photo', double: 'A mat with a fine inner line, like a framed print', sprig: 'A leafy vine round the photo' },
  kind: { item: 'Extra', homegoing: 'Extended homegoing package' },
  dark_mode: { auto: 'Follow the visitor\'s setting', light_only: 'Light only' },
  scheme: Object.fromEntries(SCHEMES.map((x) => [x.id, x.name])),
  type_questions: { text: 'A short answer', paragraph: 'A longer answer (a few lines)', choice: 'A choice from a list', yes_no: 'Yes or no', litter: 'Which litter (your planned and current litters)', phone: 'A phone number', town: 'A town' },
};

// The colour schemes as cards: four swatches each (light ground and button, dark
// ground and button), its name, and its fonts. Drawn as SVG: the app allows no
// inline styles.
function schemePicker(name, label, h, current) {
  const fonts = (s) => [s.display, s.body, s.script].filter(Boolean).join(' · ');
  const swatch = (s) => `<svg viewBox="0 0 88 28" width="88" height="28" aria-hidden="true">${[s.light.bg, s.light.accent, s.dark.bg, s.dark.accent].map((c, i) => `<rect x="${i * 22}" y="0" width="22" height="28" fill="${c}"/>`).join('')}<rect x=".5" y=".5" width="87" height="27" fill="none" stroke="#8884"/></svg>`;
  return `<fieldset class="layouts"><legend>${esc(label)}${h}</legend>${SCHEMES.map((s) => `<label class="layout-opt"><input type="radio" name="${name}" value="${esc(s.id)}"${s.id === current ? ' checked' : ''}>${swatch(s)}<span><b>${esc(s.name)}</b><br>${esc(fonts(s))}${s.darkFirst ? '<br>Dark first' : ''}</span></label>`).join('')}</fieldset>`;
}

// [label, hint] for a field: the owner's wording (ctx.say, manage/wording.js) over
// the defaults here.
export function labelFor(kind, name, say = null) {
  const key = LABELS[kind]?.[name] ? `f.${kind}.${name}` : SHARED[name] ? `f.${name}` : null;
  const [label, hint] = LABELS[kind]?.[name] ?? SHARED[name] ?? [name.replace(/_/g, ' '), null];
  if (!key || !say) return [label, hint];
  return [say(key) || label, say(`${key}.hint`) || null];
}

// Each box shape: what it's called, and the photo size that fills it sharply
// (uploads are resized to 1600 px on the long side).
export const BOX_WORDS = {
  wide: { name: 'Wide', ratio: '4:3', size: '1600 × 1200' },
  tall: { name: 'Tall', ratio: '4:5', size: '1280 × 1600' },
  square: { name: 'Square', ratio: '1:1', size: '1600 × 1600' },
};
export const boxHint = (shape) => `${BOX_WORDS[shape].name} box (${BOX_WORDS[shape].ratio}): best at ${BOX_WORDS[shape].size} px.`;
const FOCUS_WORDS = { top: 'The top', middle: 'The middle', bottom: 'The bottom' };

// Each layout's little drawing: its boxes as [x, y, w, h] in a 50 × 40 frame.
const LAYOUT_RECTS = {
  one_wide: [[5, 5, 40, 30]],
  one_tall: [[13, 5, 24, 30]],
  two_tall: [[3, 5, 21, 30], [26, 5, 21, 30]],
  two_wide: [[8, 1, 34, 18.5], [8, 20.5, 34, 18.5]],
  tall_two_wide: [[2, 4, 22, 32], [26, 4, 22, 15], [26, 21, 22, 15]],
  wide_two_square: [[9, 1, 32, 20], [9, 23, 15, 15], [26, 23, 15, 15]],
  four_square: [[6, 1, 18, 18], [26, 1, 18, 18], [6, 21, 18, 18], [26, 21, 18, 18]],
};
const layoutSvg = (key) => `<svg viewBox="0 0 50 40" width="75" height="60" aria-hidden="true">${LAYOUT_RECTS[key].map(([x, y, w, h], i) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2"/><text x="${x + w / 2}" y="${y + h / 2 + 3}" text-anchor="middle" font-size="9" fill="currentColor">${i + 1}</text>`).join('')}</svg>`;
// The layouts as pictures to pick from (data-layouts: app.js shows that many
// boxes, .box[data-box], when the layout changes). Home's collage and a collage block.
export const layoutChoice = (name, current, label, h = '') => `<fieldset class="layouts" data-layouts><legend>${esc(label)}${h}</legend>${Object.keys(COLLAGE_LAYOUTS).map((k) => `<label class="layout-opt"><input type="radio" name="${name}" value="${esc(k)}" data-boxes="${COLLAGE_LAYOUTS[k].boxes.join(',')}"${k === current ? ' checked' : ''}>${layoutSvg(k)}<span>${esc(COLLAGE_LAYOUTS[k].label)}</span></label>`).join('')}</fieldset>`;
const chosenLayout = (values) => values?.layout ?? collageLayout(null, (values?.photos ?? []).length) ?? 'tall_two_wide';

const enumWords = (kind, name, v, say = null) => {
  const group = ENUM_WORDS[`${name}_${kind}`]?.[v] != null ? `${name}_${kind}` : ENUM_WORDS[name]?.[v] != null ? name : null;
  if (!group) return v;
  return (say && group !== 'scheme' ? say(`c.${group}.${v}`) : null) || ENUM_WORDS[group][v];
};

// ctx: { kind, say, photoUrl(id), library: {list, upload, tags, alt} (photoSlot), dogs: [{id, call_name}] }
// Photos chosen in a form are tagged with the record when it's saved (screens.js tagFromForm).
// A field KennelOS owns while linked (plan 5.3): shown, not editable. The save
// keeps what's stored (screens.js), whatever the form sends.
function lockedField(name, f, value, ctx, label) {
  let shown;
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) shown = '—';
  else if (f.type === 'bool') shown = value ? 'Yes' : 'No';
  else if (f.type === 'dogid') shown = (ctx.dogs ?? []).find((d) => d.id === value)?.call_name ?? '—';
  else if (f.type === 'kennelid') shown = (ctx.partners ?? []).find((k) => k.id === value)?.name ?? '—';
  else if (f.type === 'list' && f.item === 'kennel') shown = value.map((id) => (ctx.partners ?? []).find((k) => k.id === id)?.name).filter(Boolean).join(', ') || '—';
  else if (f.type === 'enum') shown = enumWords(ctx.kind, name, value, ctx.say);
  else if (Array.isArray(value)) shown = value.join(', ');
  else shown = String(value);
  return `<p class="locked"><b>${esc(label)}</b><br>${esc(shown)} <span class="muted small">· from KennelOS, change it there</span></p>`;
}

export function field(name, f, value, ctx) {
  // Home's badges, with no badge row on Home (the owner's): kept as they are, not offered.
  if (f.spot === 'home' && ctx.places && !ctx.places.home) return value ? `<input type="hidden" name="${name}" value="1">` : '';
  const [label, hint] = labelFor(ctx.kind, name, ctx.say);
  if (ctx.locked?.has(name)) return lockedField(name, f, value, ctx, label);
  const id = `f-${name}`;
  const h = hint ? `<span class="hint">${esc(hint)}</span>` : '';
  const req = f.required ? ' required' : '';
  const v = value ?? '';
  if (f.ui === 'scheme') return schemePicker(name, label, h, value ?? f.values[0]);
  switch (f.type) {
    case 'bool':
      return `<label class="check"><input type="checkbox" name="${name}" value="1"${value ? ' checked' : ''}> <span>${esc(label)}${h}</span></label>`;
    case 'enum': {
      // A required choice with no default starts on "Choose…", not on its first
      // value, so a new dog's sex (or a litter's stage) is never saved by accident.
      const unset = value === null || value === undefined || value === '';
      const blank = !f.required && !f.default ? '<option value=""></option>'
        : f.required && !f.default && unset ? '<option value="" selected disabled>Choose…</option>' : '';
      return `<label for="${id}">${esc(label)}${h}<select id="${id}" name="${name}"${req}>${blank}${f.values.map((x) => `<option value="${esc(x)}"${x === ((f.was && Object.hasOwn(f.was, value) ? f.was[value] : value) ?? f.default) ? ' selected' : ''}>${esc(enumWords(ctx.kind, name, x, ctx.say))}</option>`).join('')}</select></label>`;
    }
    case 'litterid': {
      const litters = ctx.litters ?? [];
      return `<label for="${id}">${esc(label)}${h}<select id="${id}" name="${name}"><option value="">None</option>${litters.map((l) => `<option value="${esc(l.id)}"${l.id === value ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>`;
    }
    case 'kennelid': {
      const partners = ctx.partners ?? [];
      return `<label for="${id}">${esc(label)}${h}<select id="${id}" name="${name}"><option value="">—</option>${partners.map((k) => `<option value="${esc(k.id)}"${k.id === value ? ' selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>`;
    }
    case 'dogid': {
      // A dog's own form doesn't offer the dog as its own parent.
      const dogs = (ctx.dogs ?? []).filter((d) => !(ctx.kind === 'dogs' && ctx.values?.id && d.id === ctx.values.id));
      return `<label for="${id}">${esc(label)}${h}<select id="${id}" name="${name}"><option value="">—</option>${dogs.map((d) => `<option value="${esc(d.id)}"${d.id === value ? ' selected' : ''}>${esc(d.call_name)}${d.outside && ctx.say ? ` (${esc(ctx.say('doglist.outside'))})` : ''}</option>`).join('')}</select></label>`;
    }
    case 'photo':
      return photoSlot(name, label, hint, value ? [value] : [], ctx);
    case 'layout':
      return layoutChoice(name, chosenLayout(ctx.values), label, h);
    case 'list':
      if (f.item === 'focus') return '';
      // Partner kennels: one tick box each, from her list.
      if (f.item === 'kennel') {
        const on = new Set(value ?? []);
        const partners = ctx.partners ?? [];
        return `<fieldset><legend>${esc(label)}${h}</legend>${partners.length ? partners.map((k) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(k.id)}"${on.has(k.id) ? ' checked' : ''}> <span>${esc(k.name)}</span></label>`).join('') : '<p class="muted small">No partner kennels yet.</p>'}</fieldset>`;
      }
      // Where a question or badge shows: a tick box for each place the owner has
      // made on her site (ctx.places, placeChoices). One she ticked whose spot the
      // owner has taken away is kept, unseen, for if it comes back.
      if (f.item === 'place') {
        const on = new Set(value ?? []);
        const offer = ctx.places?.[f.spot] ?? [];
        const keys = new Set(offer.map(([k]) => k));
        const kept = [...on].filter((x) => !keys.has(x)).map((x) => `<input type="hidden" name="${name}" value="${esc(x)}">`).join('');
        const none = ctx.say ? ctx.say('lists.place.none') : 'No page of your site has a place for these yet.';
        return `<fieldset><legend>${esc(label)}${h}</legend>${offer.length ? offer.map(([x, w]) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(x)}"${on.has(x) ? ' checked' : ''}> <span>${esc(w)}</span></label>`).join('') : `<p class="muted small">${esc(none)}</p>`}${kept}</fieldset>`;
      }
      // Her tags: one tick box for each the owner allows the site (ctx.tags); none
      // allowed, no field. One ticked that the owner has taken away is kept, unseen.
      if (f.item === 'tag') {
        const offer = ctx.tags ?? [];
        if (!offer.length) return '';
        const on = new Set(value ?? []);
        const kept = [...on].filter((x) => !offer.some((t) => t.id === x)).map((x) => `<input type="hidden" name="${name}" value="${esc(x)}">`).join('');
        return `<fieldset><legend>${esc(label)}${h}</legend>${offer.map((t) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(t.id)}"${on.has(t.id) ? ' checked' : ''}> <span>${esc(t.words)}</span></label>`).join('')}${kept}</fieldset>`;
      }
      // A list of fixed keys: one tick box each, in the model's order.
      if (f.item === 'enum') {
        const on = new Set(value ?? []);
        const words = f.words ?? {};
        return `<fieldset><legend>${esc(label)}${h}</legend>${f.values.map((x) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(x)}"${on.has(x) ? ' checked' : ''}> <span>${esc(words[x] ?? x)}</span></label>`).join('')}</fieldset>`;
      }
      if (f.item === 'photo' && f.boxes) {
        // One photo per box, in box order, each with which part to keep. Boxes the
        // layout doesn't have are hidden (app.js shows them when the layout changes).
        const boxes = COLLAGE_LAYOUTS[chosenLayout(ctx.values)].boxes;
        const focus = ctx.values?.focus ?? [];
        return Array.from({ length: f.max }, (_, i) => {
          const shape = boxes[i] ?? 'square';
          return `<div class="box" data-box="${i}"${i < boxes.length ? '' : ' hidden'}>${photoSlot(`${name}.${i}`, `Box ${i + 1}`, boxHint(shape), value?.[i] ? [value[i]] : [], ctx, { shape })}
            <label>Box ${i + 1}: which part to keep<span class="hint">If the photo is a different shape from the box: the part that shows.</span><select name="focus.${i}">${FOCUS.map((x) => `<option value="${x}"${x === (focus[i] ?? 'middle') ? ' selected' : ''}>${FOCUS_WORDS[x]}</option>`).join('')}</select></label></div>`;
        }).join('\n');
      }
      if (f.item === 'photo') return photoSlot(name, label, hint, value ?? [], ctx, { multiple: true, max: f.max });
      return `<label for="${id}">${esc(label)}${h}<textarea id="${id}" name="${name}" rows="6">${esc((value ?? []).join('\n'))}</textarea></label>`;
    case 'pairs': {
      const rows = [...(value ?? [])];
      while (rows.length < f.max) rows.push(['', '']);
      return `<fieldset><legend>${esc(label)}${h}</legend>${rows.map(([a, b], i) => `<div class="pair"><input name="${name}.${i}.0" value="${esc(a)}" aria-label="${esc(label)} ${i + 1}, ${esc(f.names?.[0] ?? 'value')}" maxlength="${f.keyMax}"${f.placeholders && !i ? ` placeholder="${esc(f.placeholders[0])}"` : ''}><input name="${name}.${i}.1" value="${esc(b)}" aria-label="${esc(label)} ${i + 1}, ${esc(f.names?.[1] ?? 'label')}" maxlength="${f.valueMax}"${f.placeholders && !i ? ` placeholder="${esc(f.placeholders[1])}"` : ''}></div>`).join('')}</fieldset>`;
    }
    case 'features': {
      const rows = [...(value ?? [])];
      while (rows.length < f.max) rows.push({ icon: 'heart', title: '', text: '' });
      return `<fieldset><legend>${esc(label)}${h}</legend>${rows.map((x, i) => `<div class="feature-row">
        <select name="${name}.${i}.icon" aria-label="Icon ${i + 1}">${FEATURE_ICONS.map((ic) => `<option${ic === x.icon ? ' selected' : ''}>${ic}</option>`).join('')}</select>
        <input name="${name}.${i}.title" value="${esc(x.title)}" placeholder="Title" aria-label="Feature ${i + 1} title" maxlength="40">
        <input name="${name}.${i}.text" value="${esc(x.text)}" placeholder="One line" aria-label="Feature ${i + 1} text" maxlength="160"></div>`).join('')}</fieldset>`;
    }
    case 'date':
      return `<label for="${id}">${esc(label)}${h}<input id="${id}" type="date" name="${name}" value="${esc(v)}"${req}></label>`;
    case 'month':
      return `<label for="${id}">${esc(label)}${h}<input id="${id}" type="month" name="${name}" value="${esc(v)}" placeholder="YYYY-MM"${req}></label>`;
    case 'int':
      return `<label for="${id}">${esc(label)}${h}<input id="${id}" type="number" inputmode="numeric" name="${name}" value="${esc(v)}" min="${f.min}" max="${f.max}"${req}></label>`;
    case 'url':
      return `<label for="${id}">${esc(label)}${h}<input id="${id}" type="url" name="${name}" value="${esc(v)}" placeholder="https://"${req}></label>`;
    case 'email':
      return `<label for="${id}">${esc(label)}${h}<input id="${id}" type="email" name="${name}" value="${esc(v)}"${req}></label>`;
    case 'slug':
      return `<label for="${id}">${esc(label)}${h}<input id="${id}" name="${name}" value="${esc(v)}" pattern="[a-z0-9\\-]*" autocapitalize="none" spellcheck="false"></label>`;
    default:
      return f.multiline
        ? `<label for="${id}">${esc(label)}${h}<textarea id="${id}" name="${name}" rows="${f.max > 1000 ? 10 : 4}" maxlength="${f.max}"${req}>${esc(v)}</textarea></label>`
        : `<label for="${id}">${esc(label)}${h}<input id="${id}" name="${name}" value="${esc(v)}" maxlength="${f.max}"${req}></label>`;
  }
}

// A photo spot (docs/plans/site-builder.md, decision 20): only the photo that's there
// now, with Replace (or Choose a photo) and Remove; choosing and uploading happen in
// the one photo library window (photos.js), the same on every screen. A spot that
// takes several shows them small, with Add or change photos. The form posts the
// hidden inputs, so it saves as before. ctx.say: the Site Manager's wording (the owner's
// screens pass its defaults). ctx.library: { list, upload, tags, alt }, the
// window's and the upload's addresses and what a new photo is tagged as.
const SLOT_SHOWN = 24;
export function photoSlot(name, label, hint, chosen, ctx, { multiple = false, max = null, shape = null } = {}) {
  const { say } = ctx;
  const lib = ctx.library ?? {};
  // A removed photo has come off every spot (decision 20): it isn't shown or posted.
  const live = ctx.photos ? new Set(ctx.photos.map((p) => p.id)) : null;
  const cur = chosen.filter((id) => id && (!live || live.has(id)));
  const pic = (id) => `<img src="${esc(ctx.photoUrl(id))}" alt="" loading="lazy">`;
  const shown = cur.slice(0, multiple ? SLOT_SHOWN : 1).map(pic).join('') + (cur.length > SLOT_SHOWN && multiple ? `<span class="ph-more-n">+${cur.length - SLOT_SHOWN}</span>` : '');
  const inputs = multiple ? cur.map((id) => `<input type="hidden" name="${esc(name)}" value="${esc(id)}">`).join('') : `<input type="hidden" name="${esc(name)}" value="${esc(cur[0] ?? '')}">`;
  const button = multiple ? say('slot.choose_many') : cur.length ? say('slot.replace') : say('slot.choose');
  const data = Object.entries({ name, mode: multiple ? 'many' : 'one', max: max ?? '', library: lib.list ?? '', upload: lib.upload ?? '', tags: lib.tags ?? '', alt: lib.alt ?? '', choose: say('slot.choose'), replace: say('slot.replace'), none: say('slot.none'), count: say('slot.count', { n: '{n}' }), failed: say('library.failed'), cancel: say('library.cancel') })
    .map(([k, v]) => ` data-${k}="${esc(String(v))}"`).join('');
  return `<fieldset class="ph-slot${multiple ? ' many' : ''}${shape ? ` ${shape}` : ''}" data-slot${data}>
    <legend>${esc(label)}${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</legend>
    <div class="ph-cur">${shown || `<span class="ph-none">${esc(say('slot.none'))}</span>`}</div>${inputs}
    ${multiple && cur.length ? `<p class="small muted" data-count>${esc(say('slot.count', { n: cur.length }))}</p>` : ''}
    <div class="row"><button type="button" class="button small" data-replace>${esc(button)}</button>${multiple ? '' : `<button type="button" class="link small" data-remove${cur.length ? '' : ' hidden'}>${esc(say('slot.remove'))}</button>`}</div></fieldset>`;
}

// The long forms in sections (docs/plans/family-portal.md section 7.3): what belongs
// together under a heading, short fields two to a row, and every on/off setting gathered
// at the end as switches instead of scattered between the inputs. A field a group doesn't
// name still shows, under More, so a new field is never lost. Kinds without groups keep
// the one plain list.
const GROUPS = {
  dogs: [['About', ['call_name', 'sex', 'registered_name', 'date_of_birth', 'color', 'weight', 'role', 'registry', 'titles']], ['Parents', ['sire_id', 'dam_id', 'sire_name', 'dam_name']], ['Origin', ['country_of_origin', 'import_country', 'breed']], ['Photo and story', ['photo_id', 'bio']], ['Where they show', ['life_stage', 'health_display', 'price', 'died_on', 'tags']], ['Co-owned', ['lives_with_kennel_id', 'co_owned_with_ids'], (v) => Boolean(v?.co_owned)], ['Outside dog', ['owner_name', 'owner_url'], (v) => Boolean(v?.outside)]],
  partners: [['The kennel', ['name', 'url', 'photo_id']]],
  litters: [['The litter', ['name', 'stage', 'summary']], ['Parents', ['dam_id', 'sire_id', 'dam', 'sire', 'dam_name', 'sire_name']], ['Dates', ['born_on', 'ready_on', 'deposits_on']], ['For a planned litter', ['plan_label', 'expected_label', 'ready_label'], (v) => v?.stage === 'planned'], ['Prices', ['price_female', 'price_male', 'full_reg_female', 'full_reg_male', 'deposit_female', 'deposit_male', 'price_note']], ['Outside litter', ['outside_name', 'outside_url', 'outside_waitlist_url'], (v) => Boolean(v?.outside)]],
  puppies: [['The puppy', ['name', 'collar', 'sex', 'color', 'status', 'registration', 'registry', 'price']], ['Photo and story', ['photo_id', 'bio', 'more_photos_url']]],
  site: [['Your kennel', ['kennel_name', 'breed', 'tagline', 'monogram', 'blurb', 'logo_photo_id']], ['Where families find you', ['town', 'region', 'contact_email', 'contact_phone', 'facebook_url', 'facebook_label', 'instagram_url']], ['Look', ['scheme', 'dark_mode', 'pill_style']]],
  health: [['The result', ['test', 'result', 'date', 'verify_url']]],
  reviews: [['The review', ['quote', 'first_name', 'rating', 'town', 'puppy_name', 'home_month', 'topic', 'photo_id']], ['Shown', ['status']]],
  extras: [['The extra', ['kind', 'name', 'grp', 'description', 'site_description', 'details', 'photo_id']], ['Price and length', ['price_from', 'price_to', 'weeks']], ['What\u2019s included', ['lead_in', 'checklist', 'closing']]],
  products: [['The product', ['name', 'grp', 'description', 'photo_id', 'image_url', 'website_url']], ['Link and code', ['link_url', 'link_label', 'code', 'code_note']], ['Badges on other pages', ['badge_places']]],
  albums: [['The album', ['title', 'litter_id', 'litter', 'description', 'cover_photo_id']], ['Photos', ['photos', 'more_photos_url']]],
};
const SWITCHES_TITLE = { health: 'This result' };
// Two to a row: numbers, dates, choices, and one-line text of 80 characters or fewer.
const half = (f) => !f.ui && (['int', 'date', 'month', 'enum', 'dogid', 'dogref', 'litterid', 'litterref', 'kennelid'].includes(f.type) || (f.type === 'text' && !f.multiline && (f.max ?? 999) <= 80));
const group = (title, inner, cls = '') => `<section class="fgroup${cls}"><h2>${esc(title)}</h2><div class="fgrid">${inner}</div></section>`;

// The web address goes last, folded away: most people never change it.
export function fields(list, values, ctx) {
  const draw = (n) => field(n, list[n], values?.[n], { ...ctx, values });
  const groups = GROUPS[ctx.kind];
  if (!groups) {
    const entries = Object.entries(list).sort(([a], [b]) => (a === 'slug') - (b === 'slug'));
    return entries.map(([n]) => draw(n)).join('\n');
  }
  const used = new Set(['slug']);
  const cell = (n) => { used.add(n); return `<div class="f${half(list[n]) ? ' half' : ''}">${draw(n)}</div>`; };
  const out = [];
  // A group with a test folds away unless the test holds (planned-litter wording on a
  // born litter, say); it opens with a tap either way.
  for (const [title, names, openIf] of groups) {
    const here = names.filter((n) => list[n] && list[n].type !== 'bool');
    if (!here.length) continue;
    const inner = here.map(cell).join('');
    out.push(openIf ? `<details class="fgroup fold"${openIf(values) ? ' open' : ''}><summary>${esc(title)}</summary><div class="fgrid">${inner}</div></details>` : group(title, inner));
  }
  const rest = Object.keys(list).filter((n) => !used.has(n) && list[n].type !== 'bool');
  if (rest.length) out.push(group('More', rest.map(cell).join('')));
  const bools = Object.keys(list).filter((n) => list[n].type === 'bool');
  if (bools.length) out.push(group(SWITCHES_TITLE[ctx.kind] ?? 'On your website', bools.map((n) => { used.add(n); return draw(n); }).join(''), ' switches'));
  if (list.slug) out.push(`<details class="fgroup advanced"><summary>Web address</summary><div class="fgrid">${draw('slug')}</div></details>`);
  return out.join('\n');
}

// A submitted form → values for the model. Checkboxes absent mean off; empty
// inputs mean "not set"; lists, pairs and features are rebuilt from their parts.
export function parseForm(list, form) {
  const out = {};
  for (const [n, f] of Object.entries(list)) {
    switch (f.type) {
      case 'bool': out[n] = form.has(n); break;
      case 'int': { const s = String(form.get(n) ?? '').trim(); out[n] = s === '' ? null : Number(s); break; }
      case 'list':
        if (f.item === 'focus') { out[n] ??= []; break; }
        if (f.item === 'enum' || f.item === 'kennel' || f.item === 'place' || f.item === 'tag') { out[n] = [...new Set(form.getAll(n).map(String).filter(Boolean))]; break; }
        if (f.item === 'photo' && f.boxes) {
          // The layout's boxes in order; an empty box is skipped, so the photos
          // after it move up (the site then uses a layout for that many).
          const count = COLLAGE_LAYOUTS[form.get('layout')]?.boxes.length ?? f.max;
          const ids = []; const focus = [];
          for (let i = 0; i < count; i++) {
            const id = String(form.get(`${n}.${i}`) ?? '');
            if (!id) continue;
            ids.push(id);
            const fx = String(form.get(`focus.${i}`) ?? '');
            focus.push(FOCUS.includes(fx) ? fx : 'middle');
          }
          out[n] = ids;
          out.focus = focus;
          break;
        }
        out[n] = f.item === 'photo' ? form.getAll(n).filter(Boolean) : String(form.get(n) ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
        break;
      case 'pairs': {
        const rows = [];
        for (let i = 0; i < f.max; i++) {
          const a = String(form.get(`${n}.${i}.0`) ?? '').trim();
          const b = String(form.get(`${n}.${i}.1`) ?? '').trim();
          if (a || b) rows.push([a, b]);
        }
        out[n] = rows;
        break;
      }
      case 'features': {
        const rows = [];
        for (let i = 0; i < f.max; i++) {
          const title = String(form.get(`${n}.${i}.title`) ?? '').trim();
          const text = String(form.get(`${n}.${i}.text`) ?? '').trim();
          if (title || text) rows.push({ icon: String(form.get(`${n}.${i}.icon`) ?? 'heart'), title, text });
        }
        out[n] = rows;
        break;
      }
      default: { const s = form.get(n); out[n] = s === null ? null : String(s); }
    }
  }
  return out;
}

// The places a site offers for questions (faq) and badges, as her tick boxes list
// them: [key, words] in order (content/blocks.js spotPlaces), and whether Home has
// its badge row. A page of the owner's goes by its name (lists.place.page).
export function placeChoices(build, say) {
  const names = new Map(customPages(build).map((c) => [c.id, c.name]));
  const words = (k) => (names.has(k) ? say('lists.place.page', { page: names.get(k) }) : say(`c.place.${k}`) || ENUM_WORDS.place[k] || k);
  return {
    faq: spotPlaces(build, 'faq').map((k) => [k, words(k)]),
    badges: spotPlaces(build, 'badges').map((k) => [k, words(k)]),
    home: homeBadgesPlaced(build),
    words,
  };
}
