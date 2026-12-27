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
  const smaller = async (file) => {
    if (!file.type.startsWith('image/') && !/\.hei[cf]$/i.test(file.name)) return file;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      const b = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.85));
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
