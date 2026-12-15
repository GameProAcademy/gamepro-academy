/**
 * CS2 artwork registry (owner decision 2026-12-15: same terms as CS2 PRO development phase).
 * Files live in public/assets/gamepro/ and are copied from GameProAcademy/cs2-pro-hub@24fdf40 public/cs2/.
 * Provenance + licence notes: docs/ASSET_LIBRARY.md. Screens must use this registry, never raw paths,
 * so every file can be replaced before a commercial launch. All usage is decorative (aria-hidden).
 */
const BASE = '/assets/gamepro';

export const MAPS = [
  { id: 'de_mirage', name: 'Mirage' },
  { id: 'de_inferno', name: 'Inferno' },
  { id: 'de_dust2', name: 'Dust II' },
  { id: 'de_nuke', name: 'Nuke' },
  { id: 'de_ancient', name: 'Ancient' },
  { id: 'de_anubis', name: 'Anubis' },
  { id: 'de_overpass', name: 'Overpass' },
  { id: 'de_vertigo', name: 'Vertigo' },
  { id: 'de_train', name: 'Train' },
  { id: 'de_cache', name: 'Cache' },
] as const;
export type MapId = (typeof MAPS)[number]['id'];

export const mapArt = (id: MapId) => `${BASE}/maps/art/${id}.webp`;
export const mapEmblem = (id: MapId) => `${BASE}/maps/emblem/${id}.webp`;

export const OPERATORS = {
  large: `${BASE}/agents/operators-v3.webp`,
  small: `${BASE}/agents/operators-v3-sm.webp`,
  width: 1010,
  height: 672,
};

export const HUD = {
  ct: `${BASE}/hud/logo_CT_default.webp`,
  t: `${BASE}/hud/logo_T_default.webp`,
  headshot: `${BASE}/hud/headshot.svg`,
  bomb: `${BASE}/hud/icon_c4_default.svg`,
  timer: `${BASE}/hud/icon_timer_default.svg`,
};

export const weaponIcon = (
  id: 'ak47' | 'awp' | 'deagle' | 'flashbang' | 'smokegrenade' | 'm4a1_silencer',
) => `${BASE}/weapons/${id}.svg`;

/** Stable map for any key (e.g. course slug): same course always gets the same scenery. */
export function mapForKey(key: string): MapId {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return (MAPS[h % MAPS.length] ?? MAPS[0]).id;
}
