import * as Arr from "effect/Array";

/** D1 binds at most this many parameters per query. */
export const MAX_BOUND_PARAMETERS = 100;

/**
 * `items` in chunks that each fit one query, when every item binds `perItem` parameters (an id in
 * `inArray`, a row's values in an insert) and the rest of the query binds `besides`.
 */
export const chunksForQuery = <A>(items: ReadonlyArray<A>, perItem: number, besides = 0) =>
  Arr.chunksOf(items, Math.floor((MAX_BOUND_PARAMETERS - besides) / perItem));
