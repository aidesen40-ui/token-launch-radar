// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and may add
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's own figures. The base multiple is NOT a flat number:
// it is calibrated from the snapshot itself. For each category, the multiple is the median
// mcap_usd / tvl_usd across the token-bearing protocols in that category, used only when at least
// MIN_CATEGORY_N of them exist; otherwise the category falls back to the global median across all
// token-bearing protocols. The multiple is clamped to [MULTIPLE_FLOOR, MULTIPLE_CAP] so one outlier
// category cannot dominate the board. On the sealed snapshot (as_of 2026-11-14) the global median is
// about 0.21; category medians run from 0.04 (Liquid Staking, clamped to 0.05) to 0.97 (Privacy), with
// Cross Chain Bridge at 1.22 clamped to 1.0.
//
//   multiple   = category median mcap/tvl (n >= 3), else global median, clamped to [0.05, 1.0]
//   base       = tvl_usd x multiple
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   implied    = max(1, round(base x growthMult x maturity))
//
// The constants are stated in the dashboard and changeable in the model sandbox. No protocol name is
// ever special-cased in the value model: the same function scores every row. Protocol-specific farm
// plans are a separate layer (see farmSteps): they describe how to use a protocol, they never change
// its implied value.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  /** Minimum live-token protocols in a category before its own median is used. */
  min_category_n: number;
  /** The calibrated multiple is clamped to this range. */
  multiple_floor: number;
  multiple_cap: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  min_category_n: 3,
  multiple_floor: 0.05,
  multiple_cap: 1.0,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One category's calibrated multiple, for the dashboard's model table. */
export interface CategoryCalibration {
  category: string;
  /** Live-token protocols in this category that the median was taken over. */
  n: number;
  /** The multiple applied to pre-token protocols in this category (clamped). */
  multiple: number;
  /** Whether the multiple is the category's own median or the global fallback. */
  source: 'category' | 'global';
}

/** The calibration the snapshot itself produced, carried into the dashboard. */
export interface Calibration {
  global_median: number;
  min_n: number;
  multiple_floor: number;
  multiple_cap: number;
  by_category: CategoryCalibration[];
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    /** The base multiple applied to this row: its category median, or the global median fallback. */
    base_multiple: number;
    multiple_source: 'category' | 'global';
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, including the farm plan the board carries. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, the model and its calibration. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  calibration: Calibration;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Clamp `n` into [lo, hi]. */
function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Calibrate the value multiple from the snapshot itself: the median mcap/tvl of the token-bearing
 * protocols, per category where at least MIN_CATEGORY_N of them exist, else the global median. Only
 * protocols with a positive market cap count: sixteen live entries record a zero market cap (dead
 * tokens), and a zero carries no valuation signal. On the sealed snapshot that leaves 128
 * calibrators and a global median of about 0.21. The result is deterministic: it depends only on
 * the sealed snapshot and the model constants.
 */
export function computeCalibration(snapshot: Snapshot, model: ModelConstants = MODEL): Calibration {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const globalMedian = median(live.map((p) => p.mcap_usd! / p.tvl_usd));
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const c = p.category ?? 'Unknown';
    const arr = byCat.get(c) ?? [];
    arr.push(p.mcap_usd! / p.tvl_usd);
    byCat.set(c, arr);
  }
  const by_category: CategoryCalibration[] = [...byCat.entries()]
    .map(([category, values]) => {
      const own = values.length >= model.min_category_n;
      const raw = own ? median(values) : globalMedian;
      return {
        category,
        n: values.length,
        multiple: round4(clamp(raw, model.multiple_floor, model.multiple_cap)),
        source: own ? ('category' as const) : ('global' as const),
      };
    })
    .sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  return {
    global_median: round4(globalMedian),
    min_n: model.min_category_n,
    multiple_floor: model.multiple_floor,
    multiple_cap: model.multiple_cap,
    by_category,
  };
}

/** The multiple one category gets under a calibration, and where it came from. */
export function multipleFor(category: string | null, calibration: Calibration): { multiple: number; source: 'category' | 'global' } {
  const row = calibration.by_category.find((c) => c.category === (category ?? 'Unknown'));
  if (row !== undefined && row.source === 'category') return { multiple: row.multiple, source: 'category' };
  return { multiple: round4(clamp(calibration.global_median, calibration.multiple_floor, calibration.multiple_cap)), source: 'global' };
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The multipliers and the implied value one protocol gets under `model` at a given base multiple. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  multiple: number,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const base = protocol.tvl_usd * multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult));
  return { implied, growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const calibration = computeCalibration(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped. Never a replacement
  // for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { multiple, source } = multipleFor(p.category, calibration);
    const { implied, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, model, multiple);
    return { p, implied, growthPct, growthMult, maturityMult, age, multiple, source };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      base_multiple: s.multiple,
      multiple_source: s.source,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, carrying the farm plan the board itself uses. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.base_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    calibration: computeCalibration(snapshot, model),
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

/**
 * Farm plans, researched November 2026 from each protocol's own docs and public trackers.
 *
 * A plan is six steps; each step is [action, cost, time] and stepText renders it as one string.
 * Every step states what to do, what it costs and how long it takes. Where a protocol runs no
 * points program, the plan says so plainly and farms the yield instead; where a program ended or
 * is permissioned, the plan says that too. Nothing here changes any implied value: plans are
 * keyed by slug for the watchlist only, and every other row gets a plan generated from its own
 * record (category, chains, TVL, age) by farmSteps below.
 */
type Plan = [string, string, string][];

const SPECIFIC_PLANS_1: Record<string, Plan> = {
  'steakhouse-financial': [
    ["Open the Morpho app and find the Steakhouse Prime USDC vault on Base; check its live APY and cap before depositing", "$0 to browse, about $1 of Base gas to deposit", "10 minutes"],
    ["Deposit $150 of USDC into the Steakhouse Prime USDC vault on Base and keep the vault shares", "$150 of capital plus about $1 of gas", "10 minutes"],
    ["Check whether the vault's markets currently pay Symbiotic or Mellow points on top of the lending yield, and note the rate", "$0 to check", "10 minutes"],
    ["Hold the position for at least 45 days so the deposit is counted across more than one monthly snapshot", "the $150 stays in the vault", "45 days"],
    ["Compare the Base vault with the Ethereum Prime USDC vault; move only if the net APY is higher after gas", "about $5-15 of Ethereum gas if you move", "20 minutes"],
    ["Withdraw through the Morpho app and log the entry and exit dates, the APY earned and any points", "about $1-15 of gas depending on chain", "15 minutes"],
  ],
  'gauntlet': [
    ["Open the Morpho app and list Gauntlet-curated vaults; pick the USDC Prime vault with the highest live net APY", "$0 to browse", "10 minutes"],
    ["Deposit $150 of USDC into the Gauntlet USDC Prime vault and keep the vault shares", "$150 of capital plus $5-15 of Ethereum gas", "10 minutes"],
    ["Open the vault's rewards view and check whether any underlying market pays Morpho or partner incentives", "$0 to check", "10 minutes"],
    ["Hold for at least 45 days; Gauntlet rebalances markets weekly, so a longer hold captures the rebalanced yield", "the $150 stays deposited", "45 days"],
    ["Once a month, compare the vault's APY with other curators' USDC vaults and switch only if the gap exceeds 1%", "$5-15 of gas if you switch", "20 minutes a month"],
    ["Exit through the Morpho app and record the APY earned and the dates in a farm log", "$5-15 of gas to withdraw", "15 minutes"],
  ],
  'veda': [
    ["Open the Veda app and check the live Veda Points rate and which vaults carry multipliers", "$0 to browse", "10 minutes"],
    ["Deposit $100 of cbBTC into the Veda cbBTC DeFi Vault on Base to earn 3x Veda Points", "$100 of capital plus about $1 of Base gas", "15 minutes"],
    ["Alternatively deposit $100 of USDC into a Veda BoringVault on Ethereum or Base at the base 1x points rate", "$100 of capital plus $1-15 of gas", "15 minutes"],
    ["Hold the deposit for at least 60 days; Veda Points accrue per day held, so time in the vault is the whole game", "the $100 stays deposited", "60 days"],
    ["Check the points balance on the Veda app each month and confirm the vault still carries its multiplier", "$0 to check", "5 minutes a month"],
    ["Withdraw through the Veda app and log the points earned, the vault used and the dates", "about $1-15 of gas", "15 minutes"],
  ],
  'usdd': [
    ["Install TronLink and fund it with at least 10 USDD plus a little TRX for energy and bandwidth", "10 USDD minimum plus about $1 of TRX", "15 minutes"],
    ["Stake $100 of USDD for sUSDD on Sun.io or JustLend at the advertised rate of about 12% APY", "$100 of capital plus a few cents of TRX fees", "10 minutes"],
    ["Check the live sUSDD APY and the unstaking queue before locking more; the rate is set by the protocol and can move", "$0 to check", "5 minutes"],
    ["Hold the sUSDD for at least 90 days; the yield compounds in the sUSDD exchange rate", "the $100 stays staked", "90 days"],
    ["Compare with lending USDD on JustLend if the staking APY falls below the lending rate", "a few cents of TRX to move", "15 minutes"],
    ["Unstake through the same app and log the APY actually received against the advertised rate", "a few cents of TRX", "10 minutes"],
  ],
  'upshift': [
    ["Open the Upshift app and check the live Points Season 2 multipliers and the TVL progress toward the $750M 5x threshold", "$0 to browse", "10 minutes"],
    ["Deposit $150 of USDC or wstETH into an Upshift vault that still carries a bonus multiplier", "$150 of capital plus $5-15 of gas", "15 minutes"],
    ["Note the vault's withdrawal window before depositing (WHYPE 25 hours, uBTC 3 days) and pick one you can wait out", "$0 to check", "5 minutes"],
    ["Hold the position for at least 60 days; Upshift Points accrue on the deposit balance over time", "the $150 stays in the vault", "60 days"],
    ["Check the points leaderboard monthly and confirm the vault still pays its multiplier", "$0 to check", "5 minutes a month"],
    ["Request withdrawal through the Upshift app and log the points, the vault and the dates", "$5-15 of gas", "15 minutes plus the withdrawal window"],
  ],
  'bittensor-dtao': [
    ["Set up Talisman or SubWallet, buy TAO and fund the wallet with at least 0.1 TAO plus a little for fees", "0.1 TAO minimum plus about $1 of fees", "20 minutes"],
    ["Stake $100 of TAO to the root network (subnet 0) or a subnet you have researched, through the wallet's staking page", "$100 of capital plus about $1 of fees", "10 minutes"],
    ["Check the validator's take (default about 18%) and the subnet's emission before staking; a high take eats the roughly 4.5% APY", "$0 to check", "15 minutes"],
    ["Hold the stake for at least 90 days; there is no unbonding period, but emissions accrue over time", "the $100 stays staked", "90 days"],
    ["Once a month, compare your subnet's APY with the root network and move only if the gap is worth the fees", "about $1 of fees if you move", "15 minutes a month"],
    ["Unstake through the wallet and log the TAO earned, the subnet and the dates", "about $1 of fees", "10 minutes"],
  ],
  'onre': [
    ["Check that your country is eligible for ONyc first; it is not offered in about 100 countries including the US", "$0 to check", "10 minutes"],
    ["Buy $100 of ONyc and hold it in your wallet for the base 1 point per ONyc per day at about 11% base APY", "$100 of capital plus a few cents of Solana fees", "15 minutes"],
    ["For a higher multiplier, supply ONyc as collateral on Kamino (10x points) or Exponent (8x) instead of plain holding", "$100 of capital plus a few cents of fees", "20 minutes"],
    ["Hold for at least 60 days; points accrue daily and longer holds compound the multiplier effect", "the $100 stays deployed", "60 days"],
    ["Check the points balance on the OnRe app monthly and confirm the venue still pays its multiplier", "$0 to check", "5 minutes a month"],
    ["Redeem through OnRe with a verified wallet; redemptions cost at least 0.20%, so factor that into the exit", "0.20% of the redeemed amount plus a few cents of fees", "15 minutes"],
  ],
  'nonce-capital': [
    ["Open the ether.fi app and find the Liquid vaults curated by Nonce Capital; check the live APY and the vault's assets", "$0 to browse", "10 minutes"],
    ["Deposit $150 of ETH or USDC into a Nonce-curated ether.fi Liquid vault and keep the vault shares", "$150 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["Check whether the vault also earns ether.fi or partner points on top of the lending yield", "$0 to check", "10 minutes"],
    ["Hold for at least 45 days; the vault rebalances across strategies, so a longer hold smooths the yield", "the $150 stays deposited", "45 days"],
    ["Compare the vault's net APY monthly with other ether.fi Liquid vaults and switch only if the gap exceeds 1%", "$5-15 of gas if you switch", "20 minutes a month"],
    ["Withdraw through the ether.fi app and log the yield, the vault and the dates", "$5-15 of gas", "15 minutes"],
  ],
  'opentrade': [
    ["Open a partner app that runs on OpenTrade rails, such as WOO X Flexible Vaults or Littio Yield Pots, and complete its KYC check", "$0 to open, KYC takes a day or two", "30 minutes plus KYC wait"],
    ["Deposit $100 of USDC into the partner's T-bill-backed earn vault; WOO X accrues daily with instant redemption", "$100 of capital plus the app's deposit fee if any", "15 minutes"],
    ["Check the live vault APY against the current T-bill rate; the vault pays roughly the T-bill yield, not a points bonus", "$0 to check", "5 minutes"],
    ["Hold for at least 90 days; the yield is a steady T-bill rate, so time is what compounds it", "the $100 stays deposited", "90 days"],
    ["Note that OpenTrade itself has no retail points program; the farm is the T-bill yield, not a token", "$0", "5 minutes"],
    ["Redeem through the partner app (instant on WOO X) and log the yield received against the T-bill rate", "$0-2 of fees", "10 minutes"],
  ],
  'plume-vaults': [
    ["Note first: Plume Nest Points Season 1 stopped accruing on 2026-03-13 and its claim portal closed in August 2026, so there is no live points farm", "$0 to check", "10 minutes"],
    ["If you still want the yield, deposit $100 of USDC into a Plume Nest vault such as nALPHA or nTBILL and hold the vault token", "$100 of capital plus $5-15 of gas", "15 minutes"],
    ["Check the vault's live APY and whether any partner protocol still pays a multiplier on the vault token", "$0 to check", "10 minutes"],
    ["Hold for at least 60 days; Nest vaults pay RWA yield, and the position needs time to earn", "the $100 stays deposited", "60 days"],
    ["Do not buy PLUME expecting a Nest points claim; PLUME already trades and the Season 1 allocation is closed", "$0", "5 minutes"],
    ["Withdraw through the Plume app and log the yield earned and the dates", "$5-15 of gas", "15 minutes"],
  ],
  'symbiotic': [
    ["Open the Symbiotic app and list the vaults with open capacity; caps fill, so check the cap before depositing", "$0 to browse", "10 minutes"],
    ["Deposit $150 of wstETH, cbETH, sUSDe or WBTC into an open Symbiotic vault and keep the vault shares", "$150 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["For a double farm, deposit through Mellow or ether.fi into a Symbiotic-backed vault to earn both sets of points", "$150 of capital plus $5-15 of gas", "20 minutes"],
    ["Hold for at least 60 days; Symbiotic points accrue on the deposit over time and the program has no published end date", "the $150 stays deposited", "60 days"],
    ["Check the points balance monthly and confirm the vault is still under its cap and earning", "$0 to check", "5 minutes a month"],
    ["Withdraw through the Symbiotic app and log the points, the vault and the dates; note the points' purpose is unconfirmed", "$5-15 of gas", "15 minutes"],
  ],
  'rockawayx': [
    ["Open the Upshift app and find the RockawayX Tori Ecosystem Vault; check whether it is still open and what its live APY is", "$0 to browse", "10 minutes"],
    ["Deposit $150 of USDC or USDT into the vault and receive etrUSD shares", "$150 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["Note the 30-day lock from the predeposit phase and the 30 Cores per $1 per day rate; confirm both are still live before depositing", "$0 to check", "5 minutes"],
    ["Hold for at least 60 days to clear the lock and keep earning Cores and yield", "the $150 stays in the vault", "60 days"],
    ["Alternatively, deposit USDC into a RockawayX kvault on Kamino on Solana for RWA yield with lower fees", "$150 of capital plus a few cents of Solana fees", "15 minutes"],
    ["Withdraw through the vault's app and log the Cores, the yield and the dates", "$5-15 of gas on Ethereum, a few cents on Solana", "15 minutes"],
  ],
  'hive-protocol': [
    ["Open the Hive Protocol app on the B-squared Network and check the live BTC staking rate and any lock period", "$0 to browse", "10 minutes"],
    ["Bridge or deposit $100 of BTC into Hive on B-squared and stake it to earn $B2 tokens", "$100 of capital plus bridge and gas fees of about $2-10", "20 minutes"],
    ["Check the $B2 reward rate and whether rewards are paid in $B2 only or also in BTC", "$0 to check", "10 minutes"],
    ["Hold the stake for at least 60 days; staking rewards accrue over time and short stakes earn little", "the $100 stays staked", "60 days"],
    ["Track the $B2 balance weekly; B2 already trades, so its price moves with the market", "$0 to check", "5 minutes a week"],
    ["Unstake through the Hive app and log the $B2 earned, the BTC staked and the dates", "about $2-10 of fees", "15 minutes"],
  ],
  'r25': [
    ["Open the R25 app on Pharos and list the live vaults; check each vault's curator, strategy and live APY", "$0 to browse", "15 minutes"],
    ["Deposit $100 of USDC into an R25 vault whose strategy you understand (treasuries, credit or arbitrage) and keep the vault shares", "$100 of capital plus a few cents of Pharos gas", "15 minutes"],
    ["Note that R25 publishes no fee schedule and no points program; the farm is the vault yield, about 8% APY on the tracked pools", "$0 to check", "5 minutes"],
    ["Hold for at least 60 days; vault strategies need time to earn and short holds add exit friction", "the $100 stays deposited", "60 days"],
    ["Check the vault's APY and TVL monthly; a sharp TVL drop can signal a strategy change", "$0 to check", "5 minutes a month"],
    ["Withdraw through the R25 app and log the yield, the vault and the dates", "a few cents of gas", "10 minutes"],
  ],
};

const SPECIFIC_PLANS_2: Record<string, Plan> = {
  'b14g': [
    ["Read b14g's own incident notice about the October 31, 2026 unauthorized CORE withdrawal before depositing anything", "$0 to read", "15 minutes"],
    ["Deposit $100 of BTC into b14g dual-staking on Core or Babylon Genesis to earn points and dual rewards", "$100 of capital plus $2-10 of fees", "20 minutes"],
    ["Check the live b14g Points rate and which chain (Core or Babylon) pays the higher multiplier", "$0 to check", "10 minutes"],
    ["Hold for at least 60 days; points accrue on the staked BTC over time", "the $100 stays staked", "60 days"],
    ["Watch for any further incident updates; the protocol's TVL fell about 50% in the 30 days after the incident", "$0 to check", "5 minutes a week"],
    ["Unstake through the b14g app and log the points, the rewards and the dates", "about $2-10 of fees", "15 minutes"],
  ],
  'clearstar': [
    ["Open the Morpho app and find Clearstar's cbAssets USDC vault on Base; it charges 0% performance fee", "$0 to browse", "10 minutes"],
    ["Deposit $150 of USDC into the Clearstar cbAssets vault on Base and keep the vault shares", "$150 of capital plus about $1 of Base gas", "10 minutes"],
    ["Alternatively deposit WETH into the Clearstar ETH Reactor vault on Ethereum for ETH lending yield", "$150 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["Note the June 2026 write-down: a Clearstar vault lost 29.9% of share price after Resolv USR exposure, so check the vault's current collateral list first", "$0 to check", "15 minutes"],
    ["Hold for at least 45 days and check the vault's collateral and APY monthly", "the $150 stays deposited", "45 days"],
    ["Withdraw through the Morpho app and log the yield, the vault and the dates", "about $1-15 of gas", "15 minutes"],
  ],
  'saturn': [
    ["Check eligibility first: Saturn's products are for non-US persons and minting USDat via M0 needs whitelisting", "$0 to check", "10 minutes"],
    ["Buy $100 of USDat on Curve (the USDat/USDC pool) if you are not whitelisted, then stake it for sUSDat", "$100 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["Stake the USDat for sUSDat to earn roughly 10% APY from STRC dividends plus Season 2 Orbital Points", "$100 of capital plus $5-15 of gas", "15 minutes"],
    ["For the highest points multiplier, provide USDat/USDC liquidity on Curve (up to 20x) or hold yt-USDat on Pendle (up to 30x)", "$100 of capital plus $5-15 of gas", "20 minutes"],
    ["Hold for at least 60 days; Season 2 Orbital Points run until December 8, 2026 or $1B TVL, whichever comes first", "the $100 stays deployed", "60 days"],
    ["Unstake through the Saturn app; unstaking takes 3-7 days, so start the exit a week before you need the funds", "$5-15 of gas", "15 minutes plus 3-7 days"],
  ],
  'lagoon': [
    ["Open the Lagoon app and list the public vaults; pick one whose curator and strategy you can verify, such as Syntropia USDC", "$0 to browse", "15 minutes"],
    ["Deposit $100 of USDC into the chosen Lagoon vault and keep the vault shares", "$100 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["Note that Lagoon is infrastructure, not a points program; the farm is the vault's own yield (Syntropia USDC pays about 7% APY)", "$0 to check", "5 minutes"],
    ["Hold for at least 45 days; Lagoon vaults settle deposits and redemptions asynchronously, so exits are not instant", "the $100 stays deposited", "45 days"],
    ["Check the vault's settlement cadence and performance fee (Syntropia charges 10%) before adding more", "$0 to check", "10 minutes"],
    ["Request redemption through the Lagoon app, wait for settlement, then claim; log the yield and the dates", "$5-15 of gas", "15 minutes plus settlement"],
  ],
  'curvance': [
    ["Bridge USDC and a little MON for gas to Monad, then open the Curvance app", "about $1-3 of bridge and gas fees", "20 minutes"],
    ["Supply $100 of USDC to a Curvance lending market on Monad to earn lending yield plus Bytes points", "$100 of capital plus a few cents of Monad gas", "10 minutes"],
    ["Optionally borrow against the deposit and redeposit to loop, but only with a health factor you can monitor daily; looping adds liquidation risk", "a few cents of gas per loop", "20 minutes"],
    ["Hold for at least 60 days; Bytes have run since November 2025 with no published end date or conversion to CVE", "the $100 stays supplied", "60 days"],
    ["Check your Bytes rank on the app's Bytes page monthly; the docs describe a CVE token but publish no conversion rate", "$0 to check", "5 minutes a month"],
    ["Withdraw through the Curvance app and log the yield, the Bytes and the dates; do not borrow for points alone", "a few cents of gas", "10 minutes"],
  ],
  'galaxy-curation': [
    ["Open the Morpho app and find the Galaxy USDC Quality vault on Ethereum or Base; check its live APY and tier", "$0 to browse", "10 minutes"],
    ["Deposit $150 of USDC into the Galaxy USDC Quality vault and keep the vault shares", "$150 of capital plus $1-15 of gas", "10 minutes"],
    ["For a higher yield, compare the Enhanced tier, which adds restaking tokens and Pendle PTs to the collateral mix", "$0 to compare", "10 minutes"],
    ["Alternatively deposit USDC into the Galaxy USDC vault on Kamino on Solana at about 6.5% APY", "$150 of capital plus a few cents of Solana fees", "15 minutes"],
    ["Hold for at least 45 days; Galaxy charges 0% performance fee and a 0.2-0.4% management fee, so the yield is the lending rate minus that fee", "the $150 stays deposited", "45 days"],
    ["Withdraw through the Morpho or Kamino app and log the yield, the vault and the dates", "$1-15 of gas", "15 minutes"],
  ],
  'tydro': [
    ["Bridge wETH, USDT0 or kBTC to Ink L2 and fund the wallet with a little ETH for gas", "about $1-3 of bridge and gas fees", "20 minutes"],
    ["Supply $100 of USDT0 or wETH to Tydro on Ink to earn lending yield plus Tydro Ink Points", "$100 of capital plus a few cents of Ink gas", "10 minutes"],
    ["Enable the deposit as collateral and borrow a small amount to add borrowing points; keep the health factor above 2", "a few cents of gas", "15 minutes"],
    ["Hold for at least 60 days; Season 2 points settle weekly on Mondays and early participants get up to a 50% boost", "the $100 stays supplied", "60 days"],
    ["Check the Ink Rewards button in the Tydro app weekly and claim INK rewards through Merkl when they appear", "a few cents of gas per claim", "10 minutes a week"],
    ["Withdraw through the Tydro app and log the points, the INK claimed and the dates", "a few cents of gas", "10 minutes"],
  ],
  'valos': [
    ["Check access first: the Valos vault on Accountable is permissioned and states it is not accepting deposits from outsiders", "$0 to check", "10 minutes"],
    ["If you are whitelisted, deposit $100 of AUSD into the Valos RWA Backed Lending vault on Monad and receive vUSD shares", "$100 of capital plus a few cents of Monad gas", "15 minutes"],
    ["Note the vault pays about 6.4% net APY after a 3% performance fee, backed by loan receivables from market makers and prime brokers", "$0 to check", "5 minutes"],
    ["Hold for at least 90 days; private credit is slow money and the vault is not built for quick exits", "the $100 stays deposited", "90 days"],
    ["If you are not whitelisted, do not chase a workaround; the retail route is other Monad RWA vaults, not Valos", "$0", "5 minutes"],
    ["Redeem through the Accountable app if you hold vUSD and log the yield and the dates", "a few cents of gas", "10 minutes"],
  ],
  'armitage-by-wintermute': [
    ["Open the Morpho app and find the Armitage Prime USDC vault on Ethereum; check its live net APY and collateral list", "$0 to browse", "10 minutes"],
    ["Deposit $150 of USDC into the Armitage Prime USDC vault and keep the vault shares", "$150 of capital plus $5-15 of Ethereum gas", "10 minutes"],
    ["For more yield, compare the Select vault (adds Pendle PTs) or the Pendle Ecosystem USDC vault at about 6.5% APY", "$0 to compare", "10 minutes"],
    ["Note the 7-day timelock on market changes and the 0% performance fee on Prime and Select vaults", "$0 to check", "5 minutes"],
    ["Hold for at least 45 days and check the vault's updates page monthly; Armitage posts every market change there", "the $150 stays deposited", "45 days"],
    ["Withdraw through the Morpho app and log the yield, the vault and the dates", "$5-15 of gas", "15 minutes"],
  ],
  'lofty': [
    ["Create a Lofty account and set up a Pera Algorand wallet; fund it with USDCa or ALGO for purchases", "$0 to set up, a few cents of Algorand fees", "20 minutes"],
    ["Pick a property and read its inspection report, rent schedule and expense breakdown before buying any tokens", "$0 to read", "20 minutes"],
    ["Buy $100 of tokens (two $50 tokens) in the chosen property; rent starts accruing daily in USDC", "$100 of capital plus a few cents of fees", "15 minutes"],
    ["Hold for at least 90 days; rent is paid daily, so the position needs months to show its real yield", "the $100 stays invested", "90 days"],
    ["Check the property's actual rent distributions against its headline yield; third-party checks put realized distributions well below the advertised average", "$0 to check", "10 minutes a month"],
    ["Sell on Lofty's secondary marketplace if you want out, and log the rent received and the sale price", "marketplace fees if any, plus a few cents", "15 minutes"],
  ],
  'doppler-finance': [
    ["Set up an XRPL wallet and fund it with XRP or RLUSD plus a small XRP reserve for fees", "a few cents of XRP fees", "15 minutes"],
    ["Deposit $100 of XRP into the Doppler XRP Vault (about 3-4.5% APR) or $100 of RLUSD into the RLUSD Vault (about 7-8% APR)", "$100 of capital plus a few cents of fees", "15 minutes"],
    ["Earn Doppler Points at 0.01 DP per $1 per hour on the deposit; Season 3 is live", "$0 extra", "0 minutes"],
    ["Hold for at least 60 days; Doppler pays yield from the average weekly balance, so moving funds mid-week cuts the payout", "the $100 stays deposited", "60 days"],
    ["Optionally stake XDP for 20x Doppler Points, but note the 7-day unstaking wait and that the Genesis airdrop claim window closed on November 28, 2026", "the XDP stake plus a few cents of fees", "15 minutes"],
    ["Request withdrawal through the Doppler app; vault withdrawals take 7 days to process, so plan the exit a week ahead", "a few cents of fees", "10 minutes plus 7 days"],
  ],
  'ember': [
    ["Open the Ember Earn app on Monad and check which vaults are live and whether you meet the eligibility terms", "$0 to browse", "10 minutes"],
    ["Deposit $100 of USDC into an Ember Earn vault such as ETPLUS, the private-credit vault backed by Epoch Digital's TPLUS strategy", "$100 of capital plus a few cents of Monad gas", "15 minutes"],
    ["Check the vault's live APY (about 9% on the tracked Ember Earn pool) and its lock or redemption terms", "$0 to check", "10 minutes"],
    ["Hold for at least 60 days; private-credit vaults pay over time and are not built for quick flips", "the $100 stays deposited", "60 days"],
    ["Note that Ember Earn has no published points program; the farm is the vault yield, not a token", "$0", "5 minutes"],
    ["Withdraw through the Ember app and log the yield, the vault and the dates", "a few cents of gas", "10 minutes"],
  ],
  'keyrock': [
    ["Open the Morpho app and find the Keyrock Prime USDC vault on Arc; check its live net APY, which runs about 2-3%", "$0 to browse", "10 minutes"],
    ["Deposit $150 of USDC into the Keyrock Prime USDC vault and keep the vault shares (krUSDC)", "$150 of capital plus a few cents of Arc gas", "10 minutes"],
    ["Compare the Arc vault with Keyrock's Ethereum vaults; the APY differs by chain and market", "$0 to compare", "10 minutes"],
    ["Hold for at least 45 days; the vault pays a low, conservative lending yield, so time is what earns it", "the $150 stays deposited", "45 days"],
    ["Check the vault's APY monthly; if another curator's Prime vault pays 1% more net, consider switching", "a few cents of gas if you switch", "10 minutes a month"],
    ["Withdraw through the Morpho app and log the yield, the vault and the dates", "a few cents of gas", "10 minutes"],
  ],
  'noble': [
    ["Set up a Keplr or Leap wallet on Noble and buy $100 of USDN with fiat or crypto", "$100 of capital plus on-ramp fees if any", "20 minutes"],
    ["Decide the trade-off first: the Points Vault earns Noble Points but no yield, while the Yield Vault pays the USDN treasury yield but no points", "$0 to decide", "5 minutes"],
    ["Deposit the $100 of USDN into the Noble Points Vault to earn 1 point per 100 USDN per day", "$100 of capital plus a few cents of Noble fees", "10 minutes"],
    ["Hold for at least 120 days to reach the 1.75x multiplier; the multiplier rises with holding time (1x at 30 days, 1.25x at 60, 1.5x at 90)", "the $100 stays deposited", "120 days"],
    ["Check the points balance on the Noble points page monthly and confirm Season 2 is still live", "$0 to check", "5 minutes a month"],
    ["Withdraw through the Points Vault and log the points, the hold length and the dates; Season 1's 5% allocation is already closed", "a few cents of fees", "10 minutes"],
  ],
};

const SPECIFIC_PLANS_3: Record<string, Plan> = {
  'infinifi': [
    ["Open the infiniFi app and check that Chapter 1 of Season 3 is still open (it runs November 1 to December 1, 2026)", "$0 to browse", "10 minutes"],
    ["Deposit $100 of a supported stablecoin to mint iUSD and hold it for the 15x points multiplier", "$100 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["Alternatively stake the iUSD for siUSD or lock it for liUSD at 7.5x points with a slower exit", "$100 of capital plus $5-15 of gas", "15 minutes"],
    ["Check the partner tasks on the Points page (Tenor siUSD markets, the infiniFi Morpho vault) for extra points", "$0 to check", "10 minutes"],
    ["Hold for at least 30 days; points are finalized every 6 hours and each weekly chapter closes on Monday", "the $100 stays deployed", "30 days"],
    ["Log the points, the chapter and the dates; note Seasons 1 and 2 registration closed on November 10, 2026, so only Season 3 points are open", "$0", "5 minutes"],
  ],
  'tori-finance': [
    ["Swap $100 of USDC or USDT for trUSD on Ethereum or Monad through the Tori app", "$100 of capital plus $1-15 of gas", "15 minutes"],
    ["Stake the trUSD for strUSD to earn yield on the market-neutral strategies plus Cores points", "$100 of capital plus $1-15 of gas", "10 minutes"],
    ["For a higher Cores multiplier, lock Pendle YT-strUSD or YT-trUSD in the app's YT Lock tab", "$100 of capital plus $5-15 of gas", "20 minutes"],
    ["Hold for at least 60 days; Cores accrue per dollar per day and the pre-deposit 2x boost is already over", "the $100 stays deployed", "60 days"],
    ["Check the DeFi page in the app monthly for the current multiplier per venue; the current Cores rate is not published", "$0 to check", "5 minutes a month"],
    ["Unstake through the Tori app; unstaking takes 7 days, so start the exit a week before you need the funds", "$1-15 of gas", "10 minutes plus 7 days"],
  ],
  'axis': [
    ["Open the Axis app and check the live Coordinates rate and which USDx or sUSDx positions still earn them", "$0 to browse", "10 minutes"],
    ["Buy $100 of sUSDx to earn the delta-neutral yield plus Coordinates points", "$100 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["For the highest points multiplier, buy YT-USDx on Pendle at 24x Axis Points; note the market matures on December 3, 2026", "$100 of capital plus $5-15 of gas", "20 minutes"],
    ["Remember the docs' own warning: USDx is not a stablecoin and is not guaranteed to hold $1, so size the position accordingly", "$0", "5 minutes"],
    ["Hold for at least 60 days; Coordinates accrue about 10 per day on the deposited balance, scaled by multiplier", "the $100 stays deployed", "60 days"],
    ["Redeem through the Axis app; redemptions take about 7 days, or pay about 0.3% for instant redemption", "0.3% if instant, else $5-15 of gas", "15 minutes plus up to 7 days"],
  ],
  'reti-pooling': [
    ["Set up a Pera Algorand wallet and fund it with ALGO plus a little extra for fees", "a few cents of Algorand fees", "15 minutes"],
    ["Open the Reti Pooling staking dashboard and compare validators by commission, uptime and pool size", "$0 to browse", "15 minutes"],
    ["Stake $100 of ALGO into a pool run by a validator with a low commission and a solid uptime record", "$100 of capital plus a few cents of fees", "10 minutes"],
    ["Hold the stake for at least 90 days; Algorand consensus rewards accrue over time and short stakes earn little", "the $100 stays staked", "90 days"],
    ["Check the pool's rewards monthly and confirm the validator is still performing; a poorly run validator earns less for the whole pool", "$0 to check", "5 minutes a month"],
    ["Unstake through the dashboard and log the ALGO rewards, the validator and the dates; there is no points program here", "a few cents of fees", "10 minutes"],
  ],
  'gami-labs': [
    ["Open the Gami Labs vaults page and check the live APY and cap of the Alpine USDC flagship vault on Ethereum", "$0 to browse", "10 minutes"],
    ["Deposit $100 of USDC into the Alpine USDC vault and keep the vault shares", "$100 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["Alternatively deposit USDC into the Gami earnUSDC Enhanced vault on Stellar through Upshift at about 10% 30-day APY", "$100 of capital plus a few cents of Stellar fees", "15 minutes"],
    ["Note that Lagoon-based vaults settle redemptions asynchronously: request redemption, wait for settlement, then claim", "$0 to check", "5 minutes"],
    ["Hold for at least 45 days and check the vault's APY monthly; the yield is strategy-driven, not a points program", "the $100 stays deposited", "45 days"],
    ["Redeem through the vault's app and log the yield, the vault and the dates", "$5-15 of gas on Ethereum, a few cents on Stellar", "15 minutes plus settlement"],
  ],
  'yuzu-money': [
    ["Open the Yuzu Money app and check which products you can access; T-Bills+ and Yuzu Prime are gated to accredited investors", "$0 to browse", "10 minutes"],
    ["Mint $100 of yzUSD with USDC, then stake it for syzUSD on Monad at about 8% APY", "$100 of capital plus a few cents of Monad gas", "15 minutes"],
    ["Alternatively deposit into a Yuzu Prime vault at about 7% APY if you are accredited, noting the 3-day redemption window", "$100 of capital plus a few cents of gas", "15 minutes"],
    ["Hold for at least 60 days; the yield is strategy-driven and the protocol's TVL fell about 37% in the last 30 days, so watch it monthly", "the $100 stays deployed", "60 days"],
    ["Check whether the site's mentioned Points program has published any rules; as of the last check, no details are public", "$0 to check", "5 minutes"],
    ["Unstake or redeem through the Yuzu app and log the yield, the product and the dates", "a few cents of gas", "10 minutes plus any redemption window"],
  ],
  'mezo-earn': [
    ["Bridge BTC to the Mezo network and fund the wallet with a little BTC for fees", "bridge fees of about $2-10", "20 minutes"],
    ["Lock $100 of BTC for veBTC in the Mezo Earn app; locks run 1-28 days and longer locks carry more voting weight", "$100 of capital plus a few cents of Mezo fees", "15 minutes"],
    ["Optionally lock MEZO for veMEZO to boost the veBTC yield up to 5x, or rent the boost out on the Matching Market", "the MEZO stake plus a few cents of fees", "20 minutes"],
    ["Vote each weekly epoch (Thursday to Thursday) on the gauges you want MEZO emissions to flow to", "a few cents of fees per vote", "10 minutes a week"],
    ["Alternatively deposit BTC into a Mezo Earn yield vault powered by Upshift if you prefer vault yield to locking", "$100 of capital plus a few cents of fees", "15 minutes"],
    ["Claim the epoch rewards after the epoch flips and log the BTC earned, the lock length and the dates", "a few cents of fees", "10 minutes a week"],
  ],
  'tulipa-capital': [
    ["Find a live Tulipa-curated vault and read its strategy, fees and withdrawal terms before depositing; terms differ per vault", "$0 to read", "20 minutes"],
    ["Deposit $100 of USDC into the Tulipa Multi-Asset RWA vault on Ember for diversified property yield at about 15% variable APY", "$100 of capital plus $5-15 of Ethereum gas", "15 minutes"],
    ["Note the 20% performance fee and the monthly withdrawal schedule with T+45 settlement on the RWA vault", "$0 to check", "5 minutes"],
    ["Alternatively deposit into a Tulipa delta-neutral vault (about 24% gross APY, 10% performance fee, biweekly withdrawals)", "$100 of capital plus $5-15 of gas", "15 minutes"],
    ["Hold for at least 90 days; both vaults are slow, strategy-driven products, not points farms", "the $100 stays deposited", "90 days"],
    ["Request withdrawal on the vault's schedule and log the yield, the vault and the dates", "$5-15 of gas", "15 minutes plus the settlement window"],
  ],
  'firelight': [
    ["Bridge XRP to Flare through the FAssets system to mint FXRP, keeping a little FLR for gas", "bridge fees of about $1-3", "20 minutes"],
    ["Deposit $100 of FXRP into the Firelight vault and receive stXRP at 1:1", "$100 of capital plus a few cents of Flare gas", "10 minutes"],
    ["Hold the stXRP to earn Firelight Points and Phase 2 staking emissions from cover premiums, which compound into the stXRP exchange rate", "the $100 stays staked", "60 days"],
    ["Note Phase 2 adds slashing exposure: staked capital can be cut to fund cover payouts if a validated incident occurs", "$0 to read", "10 minutes"],
    ["Optionally deploy stXRP in Flare DeFi (lending or DEX liquidity) for extra yield on top of the staking position", "a few cents of gas per move", "20 minutes"],
    ["Check the Merkl claim page if you hold at least 200,000 Firelight Points; the Early Contribution Rewards claim closes December 7, 2026", "a few cents of FLR gas to claim", "15 minutes"],
  ],
  'lightning-network': [
    ["Set up a Lightning node (LND or Core Lightning) with a Bitcoin node, and keep it online 24/7", "a VPS or small device at about $5-10 a month", "2 hours to set up"],
    ["Open a channel with $100 of BTC to a well-connected node with high centrality and low fees", "$100 of capital plus on-chain fees of about $1-5", "30 minutes"],
    ["Set a routing fee (for example 100-500 ppm plus a small base fee) and let payments route through your channel", "$0 to set", "10 minutes"],
    ["Keep the node online and the channel balanced for at least 90 days; routing income accrues in satoshis per forwarded payment", "the $100 stays locked in the channel", "90 days"],
    ["Rebalance the channel when one side runs dry, using a circular payment or a swap service", "routing fees of a few cents per rebalance", "20 minutes a month"],
    ["Close the channel cooperatively when you exit and log the routing fees earned against the on-chain costs; there is no token or points program here", "about $1-5 of on-chain fees to close", "30 minutes"],
  ],
  'hyperithm': [
    ["Bridge USDC to Monad and open the Accountable app; find the Hyperithm Delta Neutral Vault (aHYPER)", "about $1-3 of bridge and gas fees", "20 minutes"],
    ["Deposit at least 1,000 USDC into the aHYPER vault; the strategy minimum is 1,000 USDC", "$1,000 of capital plus a few cents of Monad gas", "15 minutes"],
    ["Note the 20% performance fee and the weekly redemption window; the vault's cap was cut to $75M in August, so check capacity first", "$0 to check", "5 minutes"],
    ["Hold for at least 90 days; delta-neutral strategies earn funding and rate spreads over time, not in a week", "the $1,000 stays deposited", "90 days"],
    ["Alternatively deposit cbBTC into the aHyperBTC vault at about 4% APY if you want BTC-denominated exposure", "$1,000 of capital plus a few cents of gas", "15 minutes"],
    ["Request redemption in the weekly window through the Accountable app and log the yield, the vault and the dates", "a few cents of gas", "10 minutes plus the weekly window"],
  ],
  'k3-capital': [
    ["Read K3 Capital's own incident notices before depositing, including the reported November 2026 BOLD vault incident", "$0 to read", "15 minutes"],
    ["Find a live K3-curated vault on Euler or Morpho on Monad or Ethereum and check its collateral, cap and live APY", "$0 to browse", "15 minutes"],
    ["Deposit $150 of AUSD or USDC into the chosen K3 vault and keep the vault shares", "$150 of capital plus a few cents to $5-15 of gas depending on chain", "15 minutes"],
    ["Check the vault's collateral list monthly; K3's Euler market lost nearly all its PT collateral at the October 8 maturity", "$0 to check", "10 minutes a month"],
    ["Hold for at least 60 days; curator vaults earn lending yield that accrues over time", "the $150 stays deposited", "60 days"],
    ["Withdraw through the vault's app and log the yield, the vault and the dates", "a few cents to $5-15 of gas", "15 minutes"],
  ],
};

/** All researched watchlist plans in one lookup. */
const SPECIFIC_PLANS: Record<string, Plan> = { ...SPECIFIC_PLANS_1, ...SPECIFIC_PLANS_2, ...SPECIFIC_PLANS_3 };

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the deposit open; enable it as collateral only if you plan to borrow.`;
  if (c.includes('basis')) return `Deposit $${capital} of USDC into ${name}'s delta-neutral vault on ${chain} and keep the vault shares.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge, then leave it alone.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}, then leave the position to settle.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares; check the vault's fee and collateral list first.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it for yield.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it; check the redemption window first.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy for its full term.`;
  if (c.includes('payment')) return `Open a payment channel with $${capital} of the chain's asset through ${name} and keep it funded.`;
  if (c.includes('chain')) return `Bridge $${capital} to the chain ${name} runs on and use its core app (staking or lending) for yield.`;
  if (c.includes('governance')) return `Lock $${capital} of the chain's asset through ${name} to vote, and claim the epoch rewards after each epoch.`;
  if (c.includes('cedefi')) return `Deposit $${capital} into ${name}'s vault on ${chain} and keep the shares; check the withdrawal window first.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. Watchlist protocols get
 * the researched plan above; every other row gets a plan generated from its own record (category,
 * chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const specific = SPECIFIC_PLANS[p.slug];
  if (specific !== undefined) return specific.map(([text, cost, time]) => ({ text, cost, time }));
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, and keep the receipts.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}
