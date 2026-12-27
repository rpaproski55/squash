/**
 * Switches for features hidden by the focus change (docs/PRODUCT_BRIEF.md,
 * section 12). Hidden, not deleted: code, tests and logged data stay. Flip a
 * value to true to bring a feature back.
 */
export const FEATURES = {
  /** Match logging, match history and trends, loss reasons in the focus list. */
  matches: false,
  /** The level-change suggestion on Today and Progress. */
  levelSuggestion: false,
  /** The Levels tab in the tab bar. The #/levels route stays reachable from Progress so a level can still be picked. */
  levelsTab: false,
  /** Reviewing a swing from a clip. Works only inside Claude; elsewhere the app says so. */
  swingReview: true,
} as const

export type Features = { [K in keyof typeof FEATURES]: boolean }
