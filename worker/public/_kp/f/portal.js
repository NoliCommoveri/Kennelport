// The family portal's one script (src/portal/family.js): the Aa text size,
// remembered on this device, and deadlines shown in the family's own time zone
// when it differs from the breeder's. The pages work without it.
(() => {
  const root = document.documentElement;
  const KEY = 'kp-family-zoom';
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const z = read();
  if (z === '2' || z === '3') root.dataset.zoom = z;
  // Her logo, when it can't load (a site not yet published): the monogram under it shows.
  const gone = (img) => img.classList.add('gone');
  document.addEventListener('error', (e) => { if (e.target.matches?.('.logo img')) gone(e.target); }, true);
  // A file picked or a box ticked sends its form (the looks' Upload buttons and checklist,
  // family/mk.js); without the script, the button beside it in <noscript> does.
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!el.matches?.('[data-send]') || !el.form) return;
    if (el.form.requestSubmit) el.form.requestSubmit(); else el.form.submit();
  });
  // Vet documents: a page's photo is made smaller here before it's sent, which also takes out
  // where it was taken. Photos chosen one after another add up, as a phone's camera gives
  // one at a time. Whatever can't be read here goes as it is, for the server to judge.
  const pages = new WeakMap();
  const draw = (bmp, max, quality) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((done) => c.toBlob(done, 'image/jpeg', quality));
  };
  const smaller = async (file) => {
    if (!file.type.startsWith('image/') && !/\.hei[cf]$/i.test(file.name)) return file;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const b = await draw(bmp, 2400, 0.85);
      bmp.close();
      return b ? new File([b], `${file.name.replace(/\.\w+$/, '')}.jpg`, { type: 'image/jpeg' }) : file;
    } catch { return file; }
  };
  const put = (el, list) => {
    const dt = new DataTransfer();
    for (const f of list) dt.items.add(f);
    el.files = dt.files;
    pages.set(el, list);
    const say = el.form.querySelector('[data-pages-say]');
    say.textContent = list.length ? `${list.length} ${list.length === 1 ? 'page' : 'pages'} ready. Choose again to add more. ` : '';
    if (list.length) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn text small', textContent: 'Start over' });
      b.addEventListener('click', () => put(el, []));
      say.append(b);
    }
  };
  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (!el.matches?.('[data-pages]')) return;
    const chosen = [...el.files];
    if (!chosen.length) { put(el, pages.get(el) ?? []); return; }
    const send = el.form.querySelector('button.solid');
    send.disabled = true;
    el.disabled = true;
    el.form.querySelector('[data-pages-say]').textContent = 'Getting your pages ready…';
    const list = [...(pages.get(el) ?? [])];
    for (const f of chosen) list.push(await smaller(f));
    el.disabled = false;
    try { put(el, list); } catch { /* an old browser sends them as chosen */ }
    send.disabled = false;
  });
  // An album's photos (family/albums.js): made smaller here, which also takes out where they
  // were taken, then sent one at a time. One that can't be read is passed over; a refusal
  // that would meet every photo after it (the albums full, no signal) stops there.
  const FITS = 2.9e6;
  const forAlbum = async (file) => {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    let full = null;
    for (const [max, q] of [[2400, 0.85], [2400, 0.7], [2000, 0.7], [1600, 0.6]]) {
      full = await draw(bmp, max, q);
      if (full && full.size <= FITS) break;
    }
    const thumb = await draw(bmp, 400, 0.8);
    bmp.close();
    if (!full || !thumb) throw new Error('unread');
    const body = new FormData();
    body.append('full', full, 'photo.jpg');
    body.append('thumb', thumb, 'small.jpg');
    return body;
  };
  let adding = false;
  addEventListener('beforeunload', (e) => { if (adding) e.preventDefault(); });
  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (!el.matches?.('[data-album-add]')) return;
    const files = [...el.files];
    if (!files.length) return;
    const say = document.querySelector('[data-album-say]');
    let added = 0;
    let missed = 0;
    let stopped = '';
    el.disabled = true;
    adding = true;
    for (const [i, file] of files.entries()) {
      say.textContent = files.length > 1 ? `Adding ${i + 1} of ${files.length}…` : 'Adding your photo…';
      let body;
      try { body = await forAlbum(file); } catch { missed += 1; continue; }
      let res;
      try { res = await fetch(el.dataset.albumAdd, { method: 'POST', body, credentials: 'same-origin' }); } catch { stopped = 'No connection just now.'; break; }
      if (res.redirected) { adding = false; location.href = res.url; return; }
      if (res.ok) { added += 1; continue; }
      stopped = (await res.json().catch(() => null))?.message || 'That didn\'t work. Try again in a minute.';
      break;
    }
    adding = false;
    el.disabled = false;
    el.value = '';
    if (added && !missed && !stopped) { location.href = `${location.pathname}?note=added#photos`; if (location.search === '?note=added') location.reload(); return; }
    say.textContent = [added ? `${added} of ${files.length} added.` : '', stopped, missed ? `${missed === 1 ? 'One photo' : `${missed} photos`} couldn't be read. Try a screenshot instead.` : ''].filter(Boolean).join(' ');
    if (added) {
      say.append(' ', Object.assign(document.createElement('a'), { href: `${location.pathname}?t=${Date.now()}#photos`, textContent: 'See your photos' }));
    }
  });
  document.addEventListener('DOMContentLoaded', () => {
    for (const img of document.querySelectorAll('.logo img')) if (img.complete && !img.naturalWidth) gone(img);
    const aa = document.getElementById('aa');
    if (aa) aa.addEventListener('click', () => {
      const next = { 1: '2', 2: '3', 3: '1' }[root.dataset.zoom || '1'];
      if (next === '1') delete root.dataset.zoom; else root.dataset.zoom = next;
      try { localStorage.setItem(KEY, next); } catch { /* private window */ }
    });
    let zone = null;
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* old browser */ }
    // UTC isn't a family's own time (it's a server's, or a zone the phone didn't say): no note.
    if (/^(Etc\/)?(UTC|GMT|UCT|Universal|Zulu)([+-]0)?$/i.test(zone ?? '')) zone = null;
    for (const t of document.querySelectorAll('time[data-local]')) {
      const at = new Date(t.dataset.local);
      if (!zone || zone === t.dataset.tz || Number.isNaN(at.getTime())) continue;
      const mine = at.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
      t.insertAdjacentText('afterend', ` (${mine} your time)`);
    }
  });
})();
