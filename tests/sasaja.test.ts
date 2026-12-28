import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = new URL('../src/', import.meta.url);
const sasaja = ['main.ts', ...readdirSync(new URL('ui/', src)).map((f) => `ui/${f}`)];

describe('naršyklės sąsaja', () => {
  it('niekur neleidžia užsidėti žymos „patikrinta“ (tik CLI)', () => {
    for (const f of sasaja) {
      expect(readFileSync(new URL(f, src), 'utf8'), f).not.toMatch(/pazymetiPatikrinta|patikrinimas\s*:|id="patikrinimas"/);
    }
  });
});
