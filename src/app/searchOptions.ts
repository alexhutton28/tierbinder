export type SearchOptions = {
  // Official set codes (TWM, PRE); none means every set
  sets: string[];
  reverse: boolean;
};

export const DEFAULT_SEARCH: SearchOptions = { sets: [], reverse: false };

// By number when the filter has one set
export function sortDirection(options: SearchOptions) {
  const [usual, reversed] =
    options.sets.length === 1
      ? ['Lowest number first', 'Highest number first']
      : ['Newest first', 'Oldest first'];
  return options.reverse ? reversed : usual;
}

export const activeFilters = (options: SearchOptions) => options.sets.length;

// Each set listed is a request or two to TCGdex
export const MAX_SETS = 40;

const SET_CODE = /^[A-Z0-9-]{2,8}$/;

// Only what differs from the defaults, and sets in alphabetical order (the order they were
// ticked only colors their boxes), so the same search is the same URL and its cached
// response
export function toParams(query: string, options: SearchOptions) {
  const params = new URLSearchParams({ q: query });
  if (options.sets.length) params.set('sets', options.sets.toSorted().join(','));
  if (options.reverse) params.set('reverse', '1');
  return params;
}

export function fromParams(params: URLSearchParams): SearchOptions {
  return {
    sets: [
      ...new Set(
        (params.get('sets') ?? '')
          .split(',')
          .map((code) => code.trim().toUpperCase())
          .filter((code) => SET_CODE.test(code))
      ),
    ],
    reverse: params.get('reverse') === '1',
  };
}
