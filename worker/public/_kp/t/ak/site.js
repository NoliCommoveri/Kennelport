// KennelPort template "ak": what the pages do, ported from the AK sample. Every
// page works without it (links, expanders and lists are plain HTML); this adds
// the flips, sliding sets, menu, filters, the packages opening on wide screens,
// and KennelOS's application form on the waitlist page.
(() => {
  const $ = (sel, el = document) => el.querySelector(sel);
  // strip-jpeg-meta:start (the same in public/_kp/m/photos.js and public/_kp/t/ak/site.js;
  // tests/jpegmeta.test.js checks both). iPhone browsers can't make WebP, and Apple's
  // JPEG encoder adds an EXIF block (APP1: size and colour, never location, since the
  // canvas holds only pixels). The server refuses any APP1, so drop it here.
  async function stripJpegMeta(b) {
    if (!b || b.type !== 'image/jpeg') return b;
    const u = new Uint8Array(await b.arrayBuffer());
    if (u[0] !== 0xff || u[1] !== 0xd8) return b;
    const parts = [u.subarray(0, 2)];
    let i = 2;
    while (i + 4 <= u.length && u[i] === 0xff && u[i + 1] !== 0xda) {
      const end = i + 2 + ((u[i + 2] << 8) | u[i + 3]);
      if (u[i + 1] !== 0xe1) parts.push(u.subarray(i, end));
      i = end;
    }
    parts.push(u.subarray(i));
    return new Blob(parts, { type: 'image/jpeg' });
  }
  // strip-jpeg-meta:end

  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  // Flip cards: tap to turn, again to turn back; Enter or Space from the keyboard.
  document.addEventListener('click', (e) => {
    if (e.target.closest('a, button, summary')) return;
    const f = e.target.closest('.flip');
    if (f) f.classList.toggle('flipped');
  });
  document.addEventListener('keydown', (e) => {
    const f = e.target.closest?.('.flip');
    if (f && e.target === f && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); f.classList.toggle('flipped'); }
  });

  // Two-column lists (site.css "Two-column lists"): a big card's details and health
  // results go in two columns only where one per line would make it grow: a flip card's
  // side taller than its other side and its least height, or the words beside a photo
  // (or under it, on a phone) longer than the photo. The longest list first, then the
  // next, while it still grows. A row too long for half the width takes the whole line,
  // before the short ones (site.css); an odd short one left over keeps to the left
  // column, blank beside it; a list with no two short rows to pair stays as it is; and if the words would then fill
  // under 30% of the card's height (the photo's, or the flip card's other side), they go
  // back to one per line rather than leave it looking empty. Health results keep each
  // kind together (twoCols), unless that alone would keep the card growing.
  const oneCol = (ul) => { ul.classList.toggle('cols', false); for (const li of ul.children) { li.classList.remove('wide', 'l', 'end', 'odd'); li.style.order = ''; } };
  // Two columns for one list. Health results come grouped by kind (data-kind, no
  // headings); with `kinds`, each kind keeps to its own rows: its long rows first, then
  // its short ones in pairs, its odd one out last with a blank beside it, so no pair mixes two kinds.
  const twoCols = (ul, kinds) => {
    oneCol(ul);
    ul.classList.toggle('cols', true);
    const runs = [];
    for (const li of ul.children) {
      const k = kinds ? li.dataset.kind ?? '' : '';
      if (!runs.length || runs.at(-1).k !== k) runs.push({ k, rows: [] });
      runs.at(-1).rows.push(li);
    }
    const shorts = runs.map((run, g) => {
      const short = run.rows.filter((li) => !(li.scrollWidth > li.clientWidth + 1 && li.classList.toggle('wide', true)));
      if (runs.length > 1) for (const li of run.rows) li.style.order = String(2 * g + (li.classList.contains('wide') ? 0 : 1));
      return short;
    });
    if (!shorts.some((short) => short.length > 1)) { oneCol(ul); return; }
    // The left column's rows, for the dotted line between the columns (site.css), down to
    // each run's last pair. An odd one out (.odd) has no line: nothing is beside it.
    for (const short of shorts) {
      const paired = short.length - (short.length % 2);
      short.forEach((li, i) => {
        if (i === paired) li.classList.add('odd');
        else if (i % 2 === 0) li.classList.add('l');
        if (i === paired - 2) li.classList.add('end');
      });
    }
  };
  const fitCols = () => {
    for (const card of $$('.flip, .dogrow, .story')) {
      const lists = $$('ul.tests[data-cols]', card);
      if (!lists.length) continue;
      lists.forEach(oneCol);
      if (!card.offsetParent) continue;
      // size(box): [how tall its words are, how tall the card is without them].
      let size;
      if (card.classList.contains('flip')) {
        const faces = $$('.face', card);
        const least = parseFloat(getComputedStyle(card).minHeight) || 0;
        size = (face) => {
          for (const f of faces) f.style.alignSelf = 'start';
          const own = face.offsetHeight;
          const other = Math.max(0, ...faces.filter((f) => f !== face).map((f) => f.offsetHeight));
          for (const f of faces) f.style.alignSelf = '';
          return [own, Math.max(least, other)];
        };
      } else {
        const pic = [...card.querySelectorAll('img, .ph-photo')].find((x) => !x.closest('.dr-info, .dr-under, .story-copy, .feature-acts') && !x.classList.contains('bg'));
        const ref = pic ? pic.offsetHeight : 430;
        size = (box) => [box.offsetHeight, ref];
      }
      const grows = (box) => { const [own, room] = size(box); return own > room + 1; };
      const boxOf = (ul) => ul.closest('.face, .dr-info, .dr-under, .story-copy') ?? card;
      for (const ul of [...lists].sort((a, b) => b.children.length - a.children.length)) {
        if (!grows(boxOf(ul))) continue;
        const kinds = new Set([...ul.children].map((li) => li.dataset.kind ?? '')).size > 1;
        twoCols(ul, kinds);
        // Each kind together where it fits; where the card would still grow and mixing
        // the kinds makes it shorter, they mix (the column rules come first).
        if (kinds && ul.classList.contains('cols') && grows(boxOf(ul))) {
          const apart = size(boxOf(ul))[0];
          twoCols(ul, false);
          if (!ul.classList.contains('cols') || size(boxOf(ul))[0] >= apart) twoCols(ul, true);
        }
      }
      for (const box of new Set(lists.map(boxOf))) {
        const here = lists.filter((ul) => boxOf(ul) === box);
        const [own, room] = size(box);
        if (here.some((ul) => ul.classList.contains('cols')) && own < 0.3 * room) here.forEach(oneCol);
      }
    }
  };
  fitCols();
  addEventListener('load', fitCols);
  document.fonts?.ready.then(fitCols);
  let fitW = innerWidth, fitT;
  addEventListener('resize', () => { if (innerWidth === fitW) return; fitW = innerWidth; clearTimeout(fitT); fitT = setTimeout(fitCols, 150); });

  // How to pay: Copy buttons (hidden until this script runs). Where the clipboard
  // isn't allowed, the details are selected instead, ready to copy by hand.
  for (const b of $$('.copy[hidden]')) b.hidden = false;
  document.addEventListener('click', async (e) => {
    const c = e.target.closest('.copy');
    if (!c) return;
    try { await navigator.clipboard.writeText(c.dataset.copy); c.textContent = 'Copied'; }
    catch { const r = document.createRange(); r.selectNodeContents(c.previousElementSibling); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); c.textContent = 'Selected'; }
    setTimeout(() => { c.textContent = 'Copy'; }, 1600);
  });

  // Sliding sets: snap track, arrows and "2 / 5".
  for (const s of $$('[data-slider]')) {
    const track = $('.track', s); const prev = $('.prev', s); const next = $('.next', s); const count = $('.count', s); const arrows = $('.arrows', s);
    if (!track || !prev || !next) continue;
    const step = () => { const c = track.children[0]; return c ? c.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 20) : 300; };
    const update = () => {
      const n = track.children.length; if (!n) return;
      const w = step(); const visible = Math.max(1, Math.round(track.clientWidth / w));
      const first = Math.round(track.scrollLeft / w) + 1;
      const max = track.scrollWidth - track.clientWidth - 2;
      if (count) count.textContent = n > visible ? `${Math.min(first, n)} / ${n}` : '';
      prev.disabled = track.scrollLeft <= 2; next.disabled = track.scrollLeft >= max;
      arrows.style.visibility = n > visible ? 'visible' : 'hidden';
    };
    prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
    next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
    track.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  // Menu: the phone toggle, and groups that open on tap.
  const nav = $('#main-nav'); const toggle = $('#menu-toggle');
  if (nav && toggle) {
    toggle.addEventListener('click', () => { const on = nav.classList.toggle('show'); toggle.setAttribute('aria-expanded', on); });
    for (const b of $$('.navtop', nav)) b.addEventListener('click', (e) => {
      const li = b.parentElement; const was = li.classList.contains('open');
      for (const o of $$('li.open', nav)) { o.classList.remove('open'); $('.navtop', o)?.setAttribute('aria-expanded', 'false'); }
      if (!was) { li.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
      e.stopPropagation();
    });
    document.addEventListener('click', (e) => { if (!nav.contains(e.target)) for (const o of $$('li.open', nav)) o.classList.remove('open'); });
  }

  // Dogs: the Show filter's groups (Girls / Boys, or any grouping), from the select or
  // from the address: #girls / #boys, or a group's own #g-<block>-<value> (a menu link).
  // Each card's data-sex holds its group's value, whatever the grouping.
  const dogFilter = $('#dog-filter');
  if (dogFilter) {
    const apply = () => { for (const c of $$('#all-dogs > [data-sex]')) c.hidden = dogFilter.value !== 'all' && c.dataset.sex !== dogFilter.value; };
    const fromHash = () => {
      const h = location.hash.slice(1);
      const o = h ? [...dogFilter.options].find((x) => x.dataset.hash === h) : null;
      if (o) dogFilter.value = o.value; else if (h === 'girls') dogFilter.value = 'female'; else if (h === 'boys') dogFilter.value = 'male';
      apply();
    };
    dogFilter.addEventListener('change', () => { apply(); fitCols(); });
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }

  // Reviews: by topic.
  const topic = $('#review-topic');
  if (topic) {
    const apply = () => { for (const r of $$('#all-reviews > [data-topic]')) r.hidden = topic.value !== 'all' && r.dataset.topic !== topic.value; };
    topic.addEventListener('change', apply);
    apply();
  }

  // Share your review: the photo is made smaller here before it's sent (WebP, or
  // JPEG where the browser can't make WebP), which also drops the camera's
  // location data. The server checks again. Without this script the form still
  // posts, and an oversized photo is refused with a reason.
  for (const form of $$('form[data-photo-form]')) {
    form.addEventListener('submit', async (e) => {
      const input = $('input[type=file]', form);
      const file = input?.files?.[0];
      if (!file || !window.createImageBitmap || form.dataset.sending) return;
      e.preventDefault();
      form.dataset.sending = '1';
      const button = $('button[type=submit]', form);
      if (button) { button.disabled = true; button.textContent = 'Sending…'; }
      const body = new FormData(form);
      try {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = (type, q) => new Promise((resolve) => canvas.toBlob(resolve, type, q));
        let out = await blob('image/webp', 0.82);
        if (!out || out.type !== 'image/webp') out = await stripJpegMeta(await blob('image/jpeg', 0.85));
        body.set('photo', out, 'photo');
      } catch { body.delete('photo'); }
      try {
        const res = await fetch(form.action, { method: 'POST', body });
        const html = await res.text();
        document.open(); document.write(html); document.close();
      } catch {
        delete form.dataset.sending;
        if (button) { button.disabled = false; button.textContent = 'Send review'; }
        alert("Your review couldn't be sent. Check your connection and try again; what you wrote is still here.");
      }
    });
  }

  // Her logo: a tap shows it full size in a dialog; a tap anywhere, Escape or ×
  // closes it. Without this script the link opens the picture itself.
  const zoom = $('#logo-zoom');
  if (zoom && zoom.showModal) {
    for (const a of $$('[data-logo-zoom]')) a.addEventListener('click', (e) => { e.preventDefault(); zoom.showModal(); });
    zoom.addEventListener('click', () => zoom.close());
  }

  // A pedigree: a tap on a dog opens its card, from the template beside its box; Escape, ×
  // or a tap outside closes it. On a phone, a button adds the fourth and fifth generations, a column on at first.
  const pedCard = $('#ped-card');
  if (pedCard && pedCard.showModal) {
    for (const b of $$('[data-ped]')) b.addEventListener('click', () => {
      $('[data-ped-in]', pedCard).replaceChildren(b.nextElementSibling.content.cloneNode(true));
      pedCard.showModal();
    });
    $('.x', pedCard).addEventListener('click', () => pedCard.close());
    // Its padding is the dialog too: outside is outside its edges.
    pedCard.addEventListener('click', (e) => {
      const r = pedCard.getBoundingClientRect();
      if (e.target === pedCard && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) pedCard.close();
    });
    $('[data-ped-more]')?.addEventListener('click', (e) => { $('.ped').classList.add('all'); e.target.closest('.ped-more').hidden = true; $('.ped-wrap').scrollLeft = $('.ped .g1 > .ped-box').offsetWidth + 12; });
  }

  // Where a pedigree comes from (render/breakdown.js): See breakdown opens it, from the
  // template beside the button, in a pop-up made the first time. A tapped piece of the chart
  // pops out, its country and share in a bubble beside it with a line between; tapped
  // again, or anywhere else, it goes back.
  if (window.HTMLDialogElement?.prototype.showModal) {
    let bd = null;
    const pick = (ring, el) => {
      const on = el && !el.classList.contains('on') ? el : null;
      const bub = $('.bd-bub', ring), lead = $('.bd-lead', ring);
      ring.classList.toggle('picked', Boolean(on));
      for (const p of $$('[data-bd-piece]', ring)) { p.classList.toggle('on', p === on); p.setAttribute('aria-pressed', String(p === on)); }
      bub.hidden = !on;
      lead.toggleAttribute('hidden', !on);
      if (!on) return;
      const a0 = Number(on.dataset.from), a1 = Number(on.dataset.to), mid = (a0 + a1) / 2;
      const sx = Math.sin(mid), sy = -Math.cos(mid), pop = on.tagName === 'circle' ? 0 : 5, right = sx >= -1e-6;
      on.style.setProperty('--px', `${pop * sx}px`);
      on.style.setProperty('--py', `${pop * sy}px`);
      $('strong', bub).textContent = on.dataset.name;
      $('em', bub).textContent = on.dataset.share;
      // The drawing is 208 wide, from 6 to 214, its middle at 110.
      const k = ring.clientWidth / 208, box = ring.getBoundingClientRect(), card = bd.getBoundingClientRect(), w = bub.offsetWidth, h = bub.offsetHeight;
      const x = Math.max(card.left - box.left + 6, Math.min(right ? ring.clientWidth + 10 : -10 - w, card.right - box.left - 6 - w));
      const y = Math.max(0, Math.min((104 + (104 + pop) * sy) * k - h / 2, ring.clientHeight - h));
      bub.style.left = `${x}px`;
      bub.style.top = `${y}px`;
      // The line meets the piece at its nearest point, so it never crosses it.
      const x2 = (right ? x : x + w) / k + 6, y2 = (y + h / 2) / k + 6;
      const far = ([px, py]) => Math.hypot(px - x2, py - y2);
      const [x1, y1] = Array.from({ length: 41 }, (_, i) => { const t = a0 + (a1 - a0) * (0.04 + (0.92 * i) / 40); return [110 + 106 * Math.sin(t) + pop * sx, 110 - 106 * Math.cos(t) + pop * sy]; })
        .reduce((p, q) => (far(q) < far(p) ? q : p));
      for (const [n, v] of Object.entries({ x1, y1, x2, y2 })) lead.setAttribute(n, v);
    };
    const open = (from) => {
      if (!bd) {
        bd = document.createElement('dialog');
        bd.className = 'ped-card bd';
        bd.setAttribute('aria-labelledby', 'bd-title');
        bd.innerHTML = '<button type="button" class="x" aria-label="Close">×</button><div></div>';
        document.body.append(bd);
        $('.x', bd).addEventListener('click', () => bd.close());
        bd.addEventListener('click', (e) => {
          const r = bd.getBoundingClientRect();
          if (e.target === bd && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) { bd.close(); return; }
          pick($('.bd-ring', bd), e.target.closest('[data-bd-piece]'));
        });
        bd.addEventListener('keydown', (e) => {
          const p = e.target.closest('[data-bd-piece]');
          if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick($('.bd-ring', bd), p); }
        });
      }
      bd.lastElementChild.replaceChildren(from.content.cloneNode(true));
      bd.showModal();
      bd.scrollTop = 0;
    };
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-bd]'); if (b) open(b.nextElementSibling); });
  }

  // An album's viewer: a tap on a photo opens it full size; previous and next by
  // buttons, arrow keys or a swipe; Escape, × or a tap outside the photo closes it.
  // Previous and next stay among the photos of the same set (data-gallery's value:
  // an album's photos share none; a Photo or Cards block's are its own), and a set
  // of one (a flyer) shows no arrows or count.
  const viewer = $('#viewer');
  const all = $$('[data-gallery]');
  if (viewer && viewer.showModal && all.length) {
    const pic = $('img', viewer);
    const count = $('.v-count', viewer);
    let shots = all;
    let at = 0;
    const show = (i) => {
      at = (i + shots.length) % shots.length;
      pic.src = shots[at].href;
      pic.alt = $('img', shots[at])?.alt ?? '';
      count.textContent = `${at + 1} / ${shots.length}`;
    };
    all.forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      shots = all.filter((x) => x.dataset.gallery === a.dataset.gallery);
      viewer.classList.toggle('one', shots.length === 1);
      show(shots.indexOf(a));
      viewer.showModal();
    }));
    $('.v-prev', viewer).addEventListener('click', () => show(at - 1));
    $('.v-next', viewer).addEventListener('click', () => show(at + 1));
    $('.v-close', viewer).addEventListener('click', () => viewer.close());
    viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });
    viewer.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
    let x0 = null;
    viewer.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    viewer.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1));
      x0 = null;
    });
  }

  // Videos and posts: the provider's player replaces the preview only when tapped,
  // so nothing loads from YouTube, Facebook and the rest before that. Without this
  // script the preview is a link to the original.
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('a[data-embed]') : null;
    if (!a) return;
    e.preventDefault();
    const f = document.createElement('iframe');
    f.src = a.dataset.embed;
    f.title = a.getAttribute('aria-label')?.replace(/^Play: /, '') ?? 'Video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    a.replaceWith(f);
  });

  // Share: the phone's own share sheet where there is one, otherwise the link copied.
  // A row with data-share-url shares that page instead (a Featured block's record).
  for (const row of $$('[data-share-row]')) {
    row.hidden = false;
    const say = $('[role=status]', row);
    $('[data-share]', row).addEventListener('click', async () => {
      const { shareUrl, shareTitle } = row.dataset;
      const data = { title: shareTitle || document.title, url: shareUrl ? new URL(shareUrl, location.href).href : location.href.split('#')[0] };
      if (navigator.share) { try { await navigator.share(data); } catch { /* closed */ } return; }
      try { await navigator.clipboard.writeText(data.url); say.textContent = 'Link copied.'; } catch { say.textContent = data.url; }
    });
  }

  // Homegoing packages: "What's included" starts open on wide screens.
  if (window.matchMedia('(min-width: 901px)').matches) for (const d of $$('.pkg details')) d.open = true;

  // The KennelOS list on the waitlist page (plan 3.8): find yourself by name or
  // number (as KennelOS's own list does: a number is a position, exactly; anything
  // else is looked for in the name, ignoring case and accents), and a tap on an ⓘ
  // shows its date (touch screens have no hover).
  const search = $('[data-wl-search]');
  if (search) {
    search.hidden = false;
    const input = $('input', search);
    const none = $('[data-wl-none]');
    const fold = (x) => String(x ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
    input.addEventListener('input', () => {
      const q = fold(input.value);
      let shown = 0;
      for (const tr of $$('tr[data-wl-row]')) {
        const hit = !q || (/^#?\d+$/.test(q) ? tr.dataset.pos === q.replace(/^#/, '') : fold(tr.dataset.name).includes(q));
        tr.hidden = !hit;
        if (hit) shown++;
      }
      if (none) { none.hidden = shown > 0; none.textContent = shown ? '' : `No one on the list matches "${input.value.trim()}".`; }
    });
  }
  document.addEventListener('click', (e) => {
    const tip = e.target instanceof Element ? e.target.closest('.added-tip') : null;
    for (const t of $$('.added-tip.open')) if (t !== tip) t.classList.remove('open');
    if (tip) tip.classList.toggle('open');
  });

  // kennelos-seal:start (the same as KennelOS's cloud/public/family/seal.js, which
  // shared/data/waitlistCrypto.js opens; tests/kennelosform.test.js opens what this
  // seals). The answers are sealed to her form key here, in the visitor's browser:
  // ECDH P-256 with a fresh key pair, HKDF-SHA-256, AES-GCM-256 with the key id as
  // additional data. Neither this website nor KennelOS's server can read them.
  async function sealToKennelos(publicKey, keyId, value) {
    const enc = new TextEncoder();
    const toB64 = (bytes) => {
      const u8 = new Uint8Array(bytes);
      let out = '';
      for (let i = 0; i < u8.length; i += 0x8000) out += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return btoa(out);
    };
    const subtle = crypto.subtle;
    const theirs = await subtle.importKey('raw', Uint8Array.from(atob(publicKey), (c) => c.charCodeAt(0)), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const mine = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const epk = new Uint8Array(await subtle.exportKey('raw', mine.publicKey));
    const shared = await subtle.deriveBits({ name: 'ECDH', public: theirs }, mine.privateKey, 256);
    const hkdf = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
    const key = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: epk, info: enc.encode('kennelos-waitlist/seal/v1') }, hkdf,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`kennelos-waitlist/v1/${keyId}`) }, key, enc.encode(JSON.stringify(value)));
    return btoa(JSON.stringify({ v: 1, kid: keyId, epk: toB64(epk), iv: toB64(iv), ct: toB64(ct) }));
  }
  // kennelos-seal:end

  // KennelOS's application form, drawn by the waitlist page (plan 3.8). What the
  // visitor types is read as KennelOS's own form page reads it, sealed above, and
  // sent from this browser straight to KennelOS; then the emailed code, sent there
  // too. KennelOS never hands this page the family's status link. Without this script (or WebCrypto) the page shows the link to KennelOS's
  // own application page instead.
  const kos = $('[data-kos-form]');
  if (kos && window.crypto?.subtle && window.fetch) {
    const d = kos.dataset;
    // The code step is a pop-up (a modal <dialog>) that can't be missed or closed by
    // accident: the application isn't sent until the code is in. Leaving the page
    // while it's open asks first.
    const dialog = $('[data-kos-dialog]', kos);
    const step = (name) => {
      for (const el of $$('[data-kos-step]', kos)) el.hidden = el.dataset.kosStep !== name;
      const faq = $('.kos-faq', kos);
      if (faq) faq.hidden = name !== 'form';
      if (name === 'confirm') { if (!dialog.open) dialog.showModal(); } else if (dialog.open) dialog.close();
    };
    dialog.addEventListener('cancel', (e) => e.preventDefault());
    window.addEventListener('beforeunload', (e) => { if (dialog.open) { e.preventDefault(); e.returnValue = ''; } });
    const form = $('[data-kos-step="form"]', kos);
    const problems = $('[data-kos-problems]', kos);
    const send = async (path, body) => {
      try {
        const res = await fetch(`${d.origin}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
      } catch { return { ok: false, status: 0, body: {} }; }
    };
    const fallback = ` You can also apply on our KennelOS page: ${d.applyUrl}`;
    const trouble = (r) => (r.status === 0 ? "Couldn't reach our waitlist. Check your connection and try again."
      : r.status === 429 ? 'Too many tries just now. Please wait a little and try again.'
        : `Something went wrong. Please try again.${fallback}`);
    $('[data-kos-fallback]', kos).hidden = true;
    step('form');

    const checked = (q) => [...q.querySelectorAll('input:checked')].map((el) => el.value);
    // Her questions asked only for some answers (data-showif-on / -any, from
    // applicationForm.js): shown while the earlier question is shown and its answer
    // is one of them (Looking for's values, a yes/no's Yes / No, or option text).
    function given(on) {
      if (on === 'pref_purposes') { const p = $('[data-pref="pref_purposes"]', form); return p ? checked(p) : []; }
      const q = $$('[data-q]', form).find((el) => el.dataset.q === on);
      if (!q || q.hidden) return null;
      const v = checked(q);
      return q.dataset.type === 'yes_no' ? v.map((x) => (x === 'yes' ? 'Yes' : x === 'no' ? 'No' : x)) : v;
    }
    function showConditional() {
      for (const q of $$('[data-showif-on]', form)) {
        let any = [];
        try { any = JSON.parse(q.dataset.showifAny || '[]'); } catch { any = []; }
        const g = given(q.dataset.showifOn);
        q.hidden = !(g && g.some((v) => any.includes(v)));
      }
    }
    if ($('[data-showif-on]', form)) { form.addEventListener('change', showConditional); showConditional(); }
    function read() {
      const answers = {};
      const missing = [];
      let privateRequest = false;
      for (const q of $$('[data-q]', form)) {
        if (q.hidden) continue;
        const type = q.dataset.type;
        if (type === 'notice') {
          if (!$('[data-notice]', q).checked) missing.push(q.dataset.label);
          privateRequest = Boolean($('[data-private]', q)?.checked);
          continue;
        }
        let value;
        if (type === 'yes_no' || type === 'single_choice') value = checked(q)[0] ?? '';
        else if (type === 'checkboxes') value = checked(q);
        else { const el = $('input, textarea', q); value = type === 'long_text' ? el.value : el.value.trim(); }
        answers[q.dataset.q] = value;
        const blank = Array.isArray(value) ? !value.length : !String(value).trim();
        if ('required' in q.dataset && blank) missing.push(q.dataset.label);
      }
      const pref = (key) => $(`[data-pref="${key}"]`, form);
      const prefs = {
        pref_sex: (pref('pref_sex') && checked(pref('pref_sex'))[0]) || 'any',
        pref_breed: pref('pref_breed')?.value || '',
        pref_purposes: pref('pref_purposes') ? checked(pref('pref_purposes')) : [],
        pref_colors: (pref('pref_colors')?.value || '').split(',').map((x) => x.trim()).filter(Boolean),
        ready_timing: (pref('ready_timing') && checked(pref('ready_timing'))[0]) || null,
      };
      if (pref('ready_timing') && !prefs.ready_timing) missing.push($('legend > span', pref('ready_timing')).firstChild.textContent.trim());
      const byKey = (key) => $(`[data-key="${key}"]`, form)?.dataset.q ?? key;
      const name = String(answers[byKey('name')] ?? '').trim();
      const email = String(answers[byKey('email')] ?? '').trim();
      return { answers, prefs, privateRequest, missing, name, email };
    }

    let email = '';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = read();
      const turnstile = $('input[name="cf-turnstile-response"]', form)?.value || null;
      const list = [];
      if (a.missing.length) list.push(`Please answer: ${a.missing.map((x) => x.replace(/[?.!:]+$/, '')).join('; ')}.`);
      if (a.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) list.push("Your email address doesn't look right.");
      if ($('.cf-turnstile', form) && !turnstile) list.push('Please wait for the check above the button to finish.');
      problems.textContent = list.join(' ');
      problems.hidden = !list.length;
      if (list.length) return;
      const button = $('button[type=submit]', form);
      button.disabled = true; button.textContent = 'Sending…';
      try {
        const sealed = await sealToKennelos(d.publicKey, d.keyId, { answers: a.answers, prefs: a.prefs, ...(a.privateRequest ? { private_request: true } : {}), sent_at: new Date().toISOString() });
        const r = await send(`/f/apply/${encodeURIComponent(d.publicId)}`, { key_id: d.keyId, sealed, name: a.name, email: a.email, turnstile });
        if (r.ok) {
          email = a.email;
          $('[data-kos-email]', kos).textContent = email;
          $('#k-code', kos).value = '';
          $('[data-kos-result]', kos).textContent = '';
          step('confirm');
          $('#k-code', kos).focus();
          return;
        }
        const code = r.body.error;
        problems.textContent = code === 'form_changed' ? `${d.kennel} just updated this form. Please reload the page and send it again (copy any long answers first).`
          : code === 'form_closed' || code === 'not_found' ? `${d.kennel} has stopped taking applications online.`
            : code === 'not_verified' ? 'The spam check failed. Please try it again.'
              : code === 'bad_email' ? "Your email address doesn't look right."
                : trouble(r);
        problems.hidden = false;
        if (window.turnstile && $('.cf-turnstile', form)) window.turnstile.reset($('.cf-turnstile', form));
      } catch {
        problems.textContent = `Your application couldn't be prepared in this browser.${fallback}`;
        problems.hidden = false;
      } finally {
        button.disabled = false; button.textContent = 'Send application';
      }
    });

    const confirm = $('[data-kos-step="confirm"]', kos);
    const result = $('[data-kos-result]', kos);
    confirm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const button = $('button[type=submit]', confirm);
      button.disabled = true;
      const r = await send('/f/verify', { public_id: d.publicId, code: $('#k-code', kos).value });
      button.disabled = false;
      if (r.ok && r.body.confirmed) {
        // KennelOS gives this page no status link and no session: the family signs
        // in on KennelOS's own page to see their private status page.
        step('done');
        kos.scrollIntoView({ block: 'start' });
        return;
      }
      const code = r.body.error;
      result.textContent = code === 'invalid_code' || code === 'bad_code' ? "That code didn't work. Check it, or tap Resend code." : trouble(r);
    });
    $('[data-kos-resend]', kos).addEventListener('click', async (e) => {
      const button = e.currentTarget;
      button.disabled = true;
      const r = await send('/f/code', { public_id: d.publicId, email });
      button.disabled = false;
      result.textContent = r.ok ? `A new code is on its way to ${email}.` : trouble(r);
    });
    // Back to the form, every answer still in it, to fix the address and send again.
    $('[data-kos-change]', kos).addEventListener('click', () => {
      step('form');
      const field = $('[data-key="email"] input', kos) || $('input[type=email]', kos);
      if (field) { field.focus(); field.select?.(); field.scrollIntoView?.({ block: 'center' }); }
    });
  }
})();
