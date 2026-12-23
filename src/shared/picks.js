// Recommendation groups ("המומלצים"): a titled set of products, shown in the shop between optional dates.
// Dates are pickup-calendar days (YYYY-MM-DD, Israel time); both ends are inclusive. '' means open-ended.

/** 'active' | 'upcoming' | 'ended' on the day `today` (YYYY-MM-DD). */
export function pickState(g, today) {
  if (g.starts && today < g.starts) return 'upcoming';
  if (g.ends && today > g.ends) return 'ended';
  return 'active';
}

/** The groups shown on `today`, in their display order. */
export const activePicks = (groups, today) => groups.filter(g => pickState(g, today) === 'active');
