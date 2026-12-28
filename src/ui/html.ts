/** Šablonai, kurie pagal nutylėjimą apsaugo visas įterpiamas reikšmes (XSS). */
export class Html {
  constructor(readonly s: string) {}
}

const ZENKLAI: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function reiksme(v: unknown): string {
  if (v instanceof Html) return v.s;
  if (Array.isArray(v)) return v.map(reiksme).join('');
  if (v === null || v === undefined || v === false) return '';
  return String(v).replace(/[&<>"']/g, (c) => ZENKLAI[c]!);
}

export function html(dalys: TemplateStringsArray, ...reiksmes: unknown[]): Html {
  return new Html(dalys.reduce((a, d, i) => a + d + (i < reiksmes.length ? reiksme(reiksmes[i]) : ''), ''));
}
