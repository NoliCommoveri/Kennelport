// A dog as a plain form posts it (manage/screens.js collection): Life stage, one choice in
// place of the stored status and its two flags (the owner, 2026-11-12): KennelOS's five
// (content/rules.js DOG_PLACES). Her editor (screens/editor.js) reads and writes it
// the same way.
import { DOG_PLACES } from '../../content/rules.js';

const STAGE_COLUMNS = ['status', 'upcoming', 'for_sale'];

// The form's fields for a dog: Life stage where the status was, without the two flags.
export function dogFormFields(fields) {
  const out = {};
  for (const [n, f] of Object.entries(fields)) {
    if (n === 'status') out.life_stage = { type: 'enum', values: Object.keys(DOG_PLACES), default: 'breeding' };
    else if (!STAGE_COLUMNS.includes(n)) out[n] = f;
  }
  return out;
}

// What the form sent, as the record stores it.
export function fromLifeStage(values) {
  const [status, upcoming, forSale] = DOG_PLACES[values.life_stage] ?? DOG_PLACES.breeding;
  const out = { ...values, status, upcoming, for_sale: forSale };
  delete out.life_stage;
  return out;
}
