// The document page (src/portal/viewer.js): Back returns to the very spot they came from,
// and a PDF is drawn page by page here (pdf.js, Mozilla, Apache 2.0: LICENSE-pdfjs.txt),
// because a phone shows a framed PDF's first page only, and one opened by itself has no
// way back in an installed app.
const v = new URL(import.meta.url).search;

document.querySelector('.back').addEventListener('click', (e) => {
  let from = null;
  try { from = new URL(document.referrer); } catch { /* opened by itself */ }
  if (from && from.origin === location.origin && from.pathname !== location.pathname && history.length > 1) { e.preventDefault(); history.back(); }
});

const failed = (fig) => { const p = fig.querySelector('.say'); p.textContent = p.dataset.failed; p.hidden = false; };
for (const img of document.querySelectorAll('figure img')) {
  const bad = () => { img.hidden = true; failed(img.closest('figure')); };
  if (img.complete && !img.naturalWidth) bad(); else img.addEventListener('error', bad);
}

const pdfs = [...document.querySelectorAll('.pages[data-pdf]')];
if (pdfs.length) {
  try {
    const lib = await import(`/_kp/v/pdf.min.js${v}`);
    lib.GlobalWorkerOptions.workerSrc = `/_kp/v/pdf.worker.min.js${v}`;
    for (const box of pdfs) await show(lib, box).catch(() => failed(box.closest('figure')));
  } catch { for (const box of pdfs) failed(box.closest('figure')); }
}

async function show(lib, box) {
  const doc = await lib.getDocument({ url: box.dataset.pdf, isEvalSupported: false, enableXfa: false }).promise;
  // Each page holds its place; it's drawn as it comes near, and let go once far away, so a
  // long PDF doesn't use up a phone's memory.
  const width = box.clientWidth;
  const first = (await doc.getPage(1)).getViewport({ scale: 1 });
  const near = new IntersectionObserver((seen) => { for (const x of seen) (x.isIntersecting ? draw : drop)(x.target); }, { rootMargin: '1200px 0px' });
  for (let n = 1; n <= doc.numPages; n++) {
    const c = document.createElement('canvas');
    c.dataset.n = n;
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', `${n} / ${doc.numPages}`);
    c.style.aspectRatio = `${first.width} / ${first.height}`;
    c.width = 1; c.height = 1;
    box.append(c);
    near.observe(c);
  }
  box.closest('figure').querySelector('.say').hidden = true;

  async function draw(c) {
    if (c.dataset.on) return;
    c.dataset.on = '1';
    const page = await doc.getPage(Number(c.dataset.n));
    const size = page.getViewport({ scale: 1 });
    c.style.aspectRatio = `${size.width} / ${size.height}`;
    // Sharp enough to zoom into small print, within what a phone's canvas can hold.
    const side = Math.min(2600, width * Math.max(2, Math.min(3, window.devicePixelRatio || 1)));
    const at = page.getViewport({ scale: side / size.width });
    if (!c.dataset.on) return;
    c.width = Math.round(at.width); c.height = Math.round(at.height);
    c.task = page.render({ canvasContext: c.getContext('2d'), viewport: at });
    await c.task.promise.catch(() => {});
  }
  function drop(c) {
    if (!c.dataset.on) return;
    delete c.dataset.on;
    c.task?.cancel();
    c.width = 1; c.height = 1;
  }
}
