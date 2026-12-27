// One document or photo on a page of its own with Back always at the top, for the Site
// Manager and the family portal both. The file itself, opened bare, has no way back in an
// installed app: closing the app was the only way out (the breeder, 2026-12-27). A
// document's pages are all on the one page. Its files are public/_kp/v/.
//
// No prototype screen: the bar is the portal's header, in each side's colour.
import { escapeHtml as esc } from '../lib/html.js';

// Browsers keep public/_kp/v/ a day: raise this when a file there changes.
export const VIEWER_VERSION = '1';

const CSP = "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self' blob: data:; font-src 'self' data:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'";
export const FAMILY_WORDS = { back: 'Back', save: 'Save a copy', page: 'Page {n}', opening: 'Opening…', failed: 'This one won\'t show here. Save a copy to open it.' };

// `items`: [{ src, type, alt }], in page order. `back`: where Back goes when there's no
// page to go back to.
export function viewerPage({ title, items, back, words = FAMILY_WORDS, manage = false }) {
  const v = `?v=${VIEWER_VERSION}`;
  const many = items.length > 1;
  const item = (x, i) => {
    const alt = many ? words.page.replace('{n}', i + 1) : x.alt || title;
    const pdf = x.type === 'application/pdf';
    return `<figure>${pdf ? `<div class="pages" data-pdf="${esc(x.src)}"></div>` : `<img src="${esc(x.src)}" alt="${esc(alt)}">`}
      <p class="say" role="status" data-failed="${esc(words.failed)}"${pdf ? '' : ' hidden'}>${esc(words.opening)}</p>
      <a class="save" href="${esc(x.src)}" download${many ? ` aria-label="${esc(`${words.save}: ${alt}`)}"` : ''}>${esc(words.save)}</a></figure>`;
  };
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title><link rel="stylesheet" href="/_kp/v/viewer.css${v}"><script type="module" src="/_kp/v/viewer.js${v}"></script></head>
<body${manage ? ' class="manage"' : ''}><header class="bar"><a class="back" href="${esc(back)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>${esc(words.back)}</a><h1>${esc(title)}</h1></header>
<main>${items.map(item).join('')}</main></body></html>`, {
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff',
      'referrer-policy': 'same-origin', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex, nofollow',
    },
  });
}
