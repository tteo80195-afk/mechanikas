import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { SqliteSaugykla } from '../server/sqlite';
import { uzpildytiDemo } from '../src/data/demo';

describe('raktai, išduoti prieš atsirandant galiojimui', () => {
  it('atnaujinus bazę nebelieka amžini', async () => {
    const aplankas = mkdtempSync(join(tmpdir(), 'mechanikas-'));
    try {
      const kelias = join(aplankas, 'b.db');
      const s = new SqliteSaugykla(kelias);
      await uzpildytiDemo(s, new Date());
      const raktas = s.tiekejoRaktas('demo-servisas');
      const db = new DatabaseSync(kelias);
      db.exec('UPDATE api_raktai SET galioja_iki=NULL');
      db.close();
      const po = new SqliteSaugykla(kelias);
      expect(po.kieno(raktas)).toEqual({ tiekejasId: 'demo-servisas' });
      expect(po.kieno(raktas, new Date(Date.now() + 366 * 864e5))).toBeUndefined();
    } finally {
      rmSync(aplankas, { recursive: true, force: true });
    }
  });
});
