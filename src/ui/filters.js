// The values of the "All games" filters. The MiSTer needs about two seconds for each, so they are read in the
// background, one after the other, and kept between starts: the last known values show at once.
import { call } from './dom.js';
import { state } from './state.js';

export const FILTERS = [['genre', 'Genre'], ['players', 'Players'], ['decade', 'Decade'], ['developer', 'Developer'], ['publisher', 'Publisher'], ['rating', 'Rating']];
const MAX_AGE = 10 * 60 * 1000;

const readAt = new Map(); // when a field was last asked for in this run
let loading = false;
let error = '';
let listener = () => {};

const storageKey = () => `filters:${state.host}`;

function stored() {
  try {
    return JSON.parse(localStorage.getItem(storageKey())) ?? {};
  } catch {
    return {};
  }
}

// `paint({ values, missing, total, error })` is called at once and whenever something changes.
export function watchFilters(paint) {
  listener = () => {
    const values = stored();
    paint({ values, missing: FILTERS.filter(([field]) => !values[field]).length, total: FILTERS.length, error });
  };
  listener();
  load();
}

async function load() {
  if (loading) return;
  loading = true;
  error = '';
  listener();
  try {
    for (const [field] of FILTERS) {
      const key = `${state.host} ${field}`;
      if (Date.now() - (readAt.get(key) ?? 0) < MAX_AGE) continue;
      const { items } = await call('filterValues', field);
      readAt.set(key, Date.now());
      localStorage.setItem(storageKey(), JSON.stringify({ ...stored(), [field]: items }));
      listener();
    }
  } catch (failure) {
    if (!failure.dropped) error = failure.message; // dropped: the tab was left, the next visit goes on
  } finally {
    loading = false;
    listener();
  }
}
