import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HUD, MAPS, mapArt, mapEmblem, mapForKey, OPERATORS, weaponIcon } from './assets';

const pub = (p: string) => resolve(__dirname, '../../../public', `.${p}`);

describe('CS2 asset registry', () => {
  it('every registered file exists (no broken art in production)', () => {
    const paths = [
      ...MAPS.flatMap((m) => [mapArt(m.id), mapEmblem(m.id)]),
      OPERATORS.large,
      OPERATORS.small,
      ...Object.values(HUD),
      weaponIcon('ak47'),
      weaponIcon('awp'),
    ];
    for (const p of paths) expect(existsSync(pub(p)), p).toBe(true);
  });
  it('mapForKey is deterministic', () => {
    expect(mapForKey('counter-strike-2-pro-in-game-1')).toBe(
      mapForKey('counter-strike-2-pro-in-game-1'),
    );
  });
});
