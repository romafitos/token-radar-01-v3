// Checks the board against the gate's rows before anything is written, so a bad board never leaves main.ts.
// The gate itself is sealed; these are the same rules as RULES.txt states them.

export interface Protocol {
  slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number;
  change_7d: number | null; mcap_usd: number | null; listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: Protocol[]; watchlist: string[] }
export interface BoardRow { slug: string; name: string; rank: number; implied_value_usd: number; farm_steps: string[] }

/** Parse the snapshot and refuse one that is not the shape RULES.txt describes. */
export function readSnapshot(text: string): Snapshot {
  const s = JSON.parse(text) as Snapshot;
  if (!Array.isArray(s.protocols) || !Array.isArray(s.watchlist)) throw new Error('snapshot: protocols and watchlist must be arrays');
  if (typeof s.as_of !== 'string' || !(s.floor_usd > 0)) throw new Error('snapshot: as_of and floor_usd are required');
  const slugs = new Set(s.protocols.map((p) => p.slug));
  for (const w of s.watchlist) if (!slugs.has(w)) throw new Error(`snapshot: watchlist names ${w}, which protocols does not list`);
  return s;
}

/** The first rule the board breaks, or null when every gate row would pass. */
export function boardIssue(rows: BoardRow[], snap: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `board holds ${rows.length} rows; the gate wants 100 to 4,000`;
  const known = new Set(snap.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  const sorted = rows.slice().sort((a, b) => a.rank - b.rank);
  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i]!;
    if (!known.has(r.slug)) return `invented slug ${r.slug}`;
    if (seen.has(r.slug)) return `slug ${r.slug} appears twice`;
    seen.add(r.slug);
    if (!r.name) return `row ${r.slug} has no name`;
    if (r.rank !== i + 1) return `ranks are not exactly 1 to ${rows.length}`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 1e14) return `row ${r.slug} has an implied value the gate refuses`;
    if (i > 0 && r.implied_value_usd > sorted[i - 1]!.implied_value_usd) return `implied value rises at rank ${r.rank}`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `row ${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const step of r.farm_steps) {
      const n = step.trim().length;
      if (n < 20 || n > 600) return `row ${r.slug} has a farm step of ${n} characters`;
    }
  }
  if (new Set(rows.map((r) => r.implied_value_usd)).size < 2) return 'every implied value is the same';
  for (const w of snap.watchlist) if (!seen.has(w)) return `watchlist slug ${w} is missing`;
  return null;
}
