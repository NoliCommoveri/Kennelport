// Country of origin (/s/<sub>/dogs/countries): one button that confirms every dog in her
// pedigrees with no country as born in her own (content/homeBorn.js). Opened from Needs you
// while there are any, and from Dogs. No prototype has it: built from the Site Manager's cards.
import { escapeHtml as esc } from '../../lib/html.js';
import { confirmHomeBorn, homeBornLists, undoHomeBorn } from '../../content/homeBorn.js';
import { redirect } from './parts.js';

export function countriesScreens({ base, env, note, request, say, site, url }) {
  const here = `${base}/dogs/countries`;
  const names = (rows, registry = false) => `<ul class="small">${rows.map((a) => `<li>${esc(a.name)}${registry ? ` <span class="muted">${esc(a.registry)}</span>` : ''}<br><span class="muted">${esc(say('origin.of', { names: a.of.join(', ') }))}</span></li>`).join('')}</ul>`;

  async function countries() {
    if (request.method === 'POST') {
      const fd = await request.formData();
      if (fd.get('undo')) { await undoHomeBorn(env, site.id); return redirect(`${here}?note=origin_undone`); }
      const n = await confirmHomeBorn(env, site.id, String(fd.get('ids') ?? '').split('\n').map((x) => x.trim()));
      return redirect(n ? `${here}?note=origin_confirmed` : here);
    }
    const { country, ask, abroad, confirmed } = await homeBornLists(env, site.id);
    const v = { country };
    return {
      title: say('origin.title'), back: `${base}/dogs`,
      body: `${note(url)}${!country ? `<section class="card"><p>${esc(say('origin.no_country'))}</p><p><a class="button" href="${base}/details">${esc(say('origin.details'))}</a></p></section>` : `
        <section class="card">${ask.length ? `<h2>${esc(say.n('origin.ask', ask.length, v))}</h2>
          <p class="muted">${esc(say('origin.help', v))}</p>
          <details><summary>${esc(say('origin.list'))}</summary>${names(ask)}</details>
          <form method="post" action="${here}"><input type="hidden" name="ids" value="${esc(ask.map((a) => a.id).join('\n'))}"><button class="primary">${esc(say('origin.confirm', v))}</button></form>`
          : `<p>${esc(say('origin.none'))}</p>`}</section>
        ${abroad.length ? `<section class="card"><h2>${esc(say.n('origin.abroad', abroad.length))}</h2><p class="muted">${esc(say('origin.abroad.help'))}</p>
          <details><summary>${esc(say('origin.list'))}</summary>${names(abroad, true)}</details></section>` : ''}
        ${confirmed.length ? `<section class="card"><h2>${esc(say.n('origin.confirmed', confirmed.length, v))}</h2>
          <details><summary>${esc(say('origin.list'))}</summary>${names(confirmed)}</details>
          <details><summary>${esc(say('origin.undo'))}</summary><p class="muted">${esc(say('origin.undo.help'))}</p><form method="post" action="${here}"><button name="undo" value="1">${esc(say('origin.undo.yes'))}</button></form></details></section>` : ''}`}`,
    };
  }
  return { countries };
}

// Needs you's line, while there are any to confirm.
export async function needsCountries(env, siteId, say) {
  const { country, ask } = await homeBornLists(env, siteId);
  return ask.length ? [{ href: '/dogs/countries', icon: 'paw', label: say.n('home.needs.origin', ask.length), note: say('home.needs.origin.note', { country }) }] : [];
}
