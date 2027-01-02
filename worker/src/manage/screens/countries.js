// Country of origin (/s/<sub>/dogs/countries): one button that confirms every dog in her
// pedigrees with no country as born in her own (content/homeBorn.js), and one for each group
// in a foreign registry, its country suggested for her to check. Opened from Needs you
// while there are any, and from Dogs. No prototype has it: built from the Site Manager's cards.
import { escapeHtml as esc } from '../../lib/html.js';
import { COUNTRIES, confirmHomeBorn, homeBornLists, undoHomeBorn } from '../../content/homeBorn.js';
import { redirect } from './parts.js';

export function countriesScreens({ base, env, note, request, say, site, url }) {
  const here = `${base}/dogs/countries`;
  const names = (rows, registry = false) => `<ul class="small">${rows.map((a) => `<li>${esc(a.name)}${registry ? ` <span class="muted">${esc(a.registry)}</span>` : ''}<br><span class="muted">${esc(say('origin.of', { names: a.of.join(', ') }))}</span></li>`).join('')}</ul>`;

  async function countries() {
    if (request.method === 'POST') {
      const fd = await request.formData();
      if (fd.get('undo')) { await undoHomeBorn(env, site.id, String(fd.get('undo'))); return redirect(`${here}?note=origin_undone`); }
      const country = fd.has('country') ? String(fd.get('country')).replace(/\s+/g, ' ').trim().slice(0, 60) : null;
      if (country === '') return redirect(`${here}?note=origin_which`);
      const n = await confirmHomeBorn(env, site.id, String(fd.get('ids') ?? '').split('\n').map((x) => x.trim()), country);
      return redirect(n ? `${here}?note=origin_confirmed` : here);
    }
    const { country, ask, abroad, confirmed } = await homeBornLists(env, site.id);
    const v = { country };
    return {
      title: say('origin.title'), back: `${base}/dogs`,
      body: `${note(url)}${!country ? `<section class="card"><p>${esc(say('origin.no_country'))}</p><p><a class="button" href="${base}/details">${esc(say('origin.details'))}</a></p></section>` : `
        ${ask.length || !abroad.length ? `<section class="card">${ask.length ? `<h2>${esc(say.n('origin.ask', ask.length, v))}</h2>
          <p class="muted">${esc(say('origin.help', v))}</p>
          <details><summary>${esc(say('origin.list'))}</summary>${names(ask)}</details>
          <form method="post" action="${here}"><input type="hidden" name="ids" value="${esc(ask.map((a) => a.id).join('\n'))}"><button class="primary">${esc(say('origin.confirm', v))}</button></form>`
          : `<p>${esc(say('origin.none'))}</p>`}</section>` : ''}
        ${abroad.map((g, i) => `<section class="card"><h2>${esc(say.n('origin.abroad', g.rows.length, { registries: g.registries.join(', ') }))}</h2>
          <p class="muted">${esc(say(g.country ? 'origin.abroad.help' : 'origin.abroad.which'))}</p>
          <details><summary>${esc(say('origin.list'))}</summary>${names(g.rows, true)}</details>
          <form method="post" action="${here}"><input type="hidden" name="ids" value="${esc(g.rows.map((a) => a.id).join('\n'))}">
            <label for="oc-${i}">${esc(say('origin.title'))}<input id="oc-${i}" name="country" value="${esc(g.country)}" maxlength="60" list="origin-countries" autocomplete="off" required></label>
            <button class="primary">${esc(say('origin.abroad.confirm'))}</button></form></section>`).join('')}
        ${abroad.length ? `<datalist id="origin-countries">${COUNTRIES.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>` : ''}
        ${confirmed.map((g) => `<section class="card"><h2>${esc(say.n('origin.confirmed', g.rows.length, { country: g.country }))}</h2>
          <details><summary>${esc(say('origin.list'))}</summary>${names(g.rows, true)}</details>
          <details><summary>${esc(say('origin.undo'))}</summary><p class="muted">${esc(say('origin.undo.help'))}</p><form method="post" action="${here}"><button name="undo" value="${esc(g.country)}">${esc(say('origin.undo.yes'))}</button></form></details></section>`).join('')}`}`,
    };
  }
  return { countries };
}

// Needs you's line, while there are any to confirm. A registry with no country to suggest
// doesn't keep it there by itself.
export async function needsCountries(env, siteId, say) {
  const { ask, abroad } = await homeBornLists(env, siteId);
  const n = ask.length + abroad.filter((g) => g.country).reduce((t, g) => t + g.rows.length, 0);
  return n ? [{ href: '/dogs/countries', icon: 'paw', label: say.n('home.needs.origin', n), note: say('home.needs.origin.note') }] : [];
}
