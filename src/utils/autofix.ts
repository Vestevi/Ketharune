export interface FixResult {
  text: string;
  changed: boolean;
  count: number;
}

function fixRepeatedWords(text: string): { text: string; count: number } {
  let count = 0;
  const re = /(?<![\p{L}\p{N}'])([\p{L}\p{N}']+)([ \t]+)\1(?![\p{L}\p{N}'])/giu;
  const out = text.replace(re, (_m, w, _sp) => { count++; return w; });
  return { text: out, count };
}

const TYPOS: Record<string, string> = {
  напирмер: 'например', извените: 'извините', зделать: 'сделать', пажалуйста: 'пожалуйста',
  teh: 'the', recieve: 'receive', recieved: 'received', seperate: 'separate',
  definately: 'definitely', occured: 'occurred', adress: 'address', becuase: 'because',
  wierd: 'weird', thier: 'their', untill: 'until', wich: 'which',
};

function fixTypos(text: string): { text: string; count: number } {
  let count = 0;
  for (const [bad, good] of Object.entries(TYPOS)) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${bad}(?![\\p{L}\\p{N}])`, 'giu');
    text = text.replace(re, (m: string) => {
      count++;
      return m[0] === m[0].toUpperCase() ? good[0].toUpperCase() + good.slice(1) : good;
    });
  }
  return { text, count };
}

export function autoFixText(input: string): FixResult {
  let text = input;
  let count = 0;

  const apply = (re: RegExp, repl: string | ((...a: string[]) => string)) => {
    text = text.replace(re, (...args: unknown[]) => {
      count++;
      return typeof repl === 'function' ? (repl as (...a: string[]) => string)(...(args as string[])) : repl;
    });
  };

  // 1. Повторяющееся подряд слово
  const rep = fixRepeatedWords(text);
  if (rep.count > 0) { text = rep.text; count += rep.count; }

  // 2. Опечатки из словаря
  const typo = fixTypos(text);
  if (typo.count > 0) { text = typo.text; count += typo.count; }

  // 3. Пробел перед знаком препинания
  apply(/[ \t]+([,.!?;:…])/g, '$1');

  // 4. Три точки -> многоточие
  apply(/\.{3,}/g, '…');

  // 5. Пропущенный пробел после знака (кроме чисел/десятичных)
  text = text.replace(/([,.!?;:…])(?=[\p{L}])/gu, (_m, p1, off: number, str: string) => {
    const prev = str[off - 1] || '';
    if (/\d/.test(prev) && /[,.]/.test(p1)) return _m;
    count++;
    return p1 + ' ';
  });

  // 6. Двойные пробелы -> один (без затрагивания переводов строк)
  apply(/[ \t]{2,}/g, ' ');

  return { text, changed: count > 0, count };
}