/** localStorage, kuris nesugriauna programos, kai naršyklė jo neleidžia: tada reikšmės laikomos iki perkrovimo. */
const laikina = new Map<string, string>();

export const atmintine = {
  getItem(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return laikina.get(k) ?? null;
    }
  },
  setItem(k: string, v: string): void {
    try {
      localStorage.setItem(k, v);
    } catch {
      laikina.set(k, v);
    }
  },
  removeItem(k: string): void {
    laikina.delete(k);
    try {
      localStorage.removeItem(k);
    } catch { /* neleidžiama – nėra ko trinti */ }
  },
};
