export type CalculatorEvalResult =
  | {
      ok: true;
      value: number;
      formatted: string;
      rawString: string;
    }
  | {
      ok: false;
      error: string;
    };

type Token =
  | { type: 'number'; value: number }
  | { type: 'operator'; value: '+' | '-' | '*' | '/' }
  | { type: 'percent' }
  | { type: 'lparen' }
  | { type: 'rparen' };

const FULLWIDTH_MAP: Record<string, string> = {
  '０': '0',
  '１': '1',
  '２': '2',
  '３': '3',
  '４': '4',
  '５': '5',
  '６': '6',
  '７': '7',
  '８': '8',
  '９': '9',
  '．': '.',
  '＋': '+',
  '－': '-',
  '−': '-',
  'ー': '-',
  '＊': '*',
  '×': '*',
  'x': '*',
  'X': '*',
  '／': '/',
  '÷': '/',
  '（': '(',
  '）': ')',
  '％': '%',
};

export const normalizeCalculatorExpression = (input: string): string => {
  let normalized = '';
  for (const ch of input) {
    if (
      ch === ',' ||
      ch === '，' ||
      ch === ' ' ||
      ch === '\t' ||
      ch === '\u3000'
    ) {
      continue;
    }
    normalized += FULLWIDTH_MAP[ch] ?? ch;
  }
  return normalized;
};

const tokenize = (source: string): Token[] | null => {
  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i];

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < source.length) {
        const c = source[i];
        if (c >= '0' && c <= '9') {
          numStr += c;
          i++;
        } else if (c === '.') {
          dotCount++;
          if (dotCount > 1) return null;
          numStr += c;
          i++;
        } else {
          break;
        }
      }
      if (numStr === '.') return null;
      const value = Number(numStr);
      if (!Number.isFinite(value)) return null;
      tokens.push({ type: 'number', value });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'operator', value: ch });
      i++;
      continue;
    }

    if (ch === '%') {
      tokens.push({ type: 'percent' });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    return null;
  }

  return tokens;
};

// Insert implicit multiplication tokens for patterns like "2(3+4)", "(1+2)(3+4)", "(1+2)3", "50%(2)"
const insertImplicitMultiplication = (tokens: Token[]): Token[] => {
  const result: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const curr = tokens[i];
    const prev = result[result.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        prev.type === 'percent';
      const currStartsValue = curr.type === 'lparen' || curr.type === 'number';
      if (
        prevEndsValue &&
        currStartsValue &&
        !(prev.type === 'number' && curr.type === 'number')
      ) {
        result.push({ type: 'operator', value: '*' });
      }
    }
    result.push(curr);
  }
  return result;
};

export const cleanFloatPrecision = (value: number): number => {
  if (!Number.isFinite(value)) return value;
  if (Math.abs(value) < 1e-12) return 0;
  return Number(value.toPrecision(12));
};

export const formatCalculatorRaw = (value: number): string => {
  const cleaned = cleanFloatPrecision(value);
  if (!Number.isFinite(cleaned)) return 'Error';
  if (Math.abs(cleaned) >= 1e12 || (cleaned !== 0 && Math.abs(cleaned) < 1e-7)) {
    return cleaned.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(cleaned);
};

export const formatCalculatorDisplay = (value: number): string => {
  const cleaned = cleanFloatPrecision(value);
  if (!Number.isFinite(cleaned)) return 'Error';
  if (Math.abs(cleaned) >= 1e12 || (cleaned !== 0 && Math.abs(cleaned) < 1e-7)) {
    return cleaned.toExponential(6).replace(/\.?0+e/, 'e');
  }

  const raw = String(cleaned);
  const [intPart, decPart] = raw.split('.');
  const isNegative = intPart.startsWith('-');
  const absInt = isNegative ? intPart.slice(1) : intPart;
  const formattedInt = absInt.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const prefix = isNegative ? '-' : '';
  return decPart !== undefined ? `${prefix}${formattedInt}.${decPart}` : `${prefix}${formattedInt}`;
};

export const evaluateCalculatorExpression = (
  input: string,
): CalculatorEvalResult => {
  const normalized = normalizeCalculatorExpression(input);
  if (!normalized) {
    return { ok: false, error: 'Empty expression' };
  }

  const rawTokens = tokenize(normalized);
  if (!rawTokens || rawTokens.length === 0) {
    return { ok: false, error: 'Invalid syntax' };
  }

  const tokens = insertImplicitMultiplication(rawTokens);
  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  const parseExpression = (): number => {
    let left = parseTerm();
    while (true) {
      const next = peek();
      if (next?.type === 'operator' && (next.value === '+' || next.value === '-')) {
        consume();
        const right = parseTerm();
        left = next.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseUnary();
    while (true) {
      const next = peek();
      if (next?.type === 'operator' && (next.value === '*' || next.value === '/')) {
        consume();
        const right = parseUnary();
        if (next.value === '/') {
          if (right === 0) {
            throw new Error('DIVIDE_BY_ZERO');
          }
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  };

  const parseUnary = (): number => {
    const next = peek();
    if (next?.type === 'operator' && next.value === '+') {
      consume();
      return parseUnary();
    }
    if (next?.type === 'operator' && next.value === '-') {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  };

  const parsePostfix = (): number => {
    let value = parsePrimary();
    while (peek()?.type === 'percent') {
      consume();
      value = value / 100;
    }
    return value;
  };

  const parsePrimary = (): number => {
    const next = peek();
    if (!next) {
      throw new Error('UNEXPECTED_END');
    }

    if (next.type === 'number') {
      consume();
      return next.value;
    }

    if (next.type === 'lparen') {
      consume();
      const value = parseExpression();
      const closing = peek();
      if (closing?.type !== 'rparen') {
        throw new Error('UNCLOSED_PAREN');
      }
      consume();
      return value;
    }

    throw new Error('UNEXPECTED_TOKEN');
  };

  try {
    const value = parseExpression();
    if (pos !== tokens.length) {
      return { ok: false, error: 'Unexpected trailing token' };
    }
    const cleaned = cleanFloatPrecision(value);
    if (!Number.isFinite(cleaned)) {
      return { ok: false, error: 'Overflow' };
    }
    return {
      ok: true,
      value: cleaned,
      formatted: formatCalculatorDisplay(cleaned),
      rawString: formatCalculatorRaw(cleaned),
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'DIVIDE_BY_ZERO') {
      return { ok: false, error: '0で割れません' };
    }
    return { ok: false, error: 'Invalid syntax' };
  }
};

export const appendSmartParenthesis = (expr: string): string => {
  const normalized = normalizeCalculatorExpression(expr);
  let openCount = 0;
  for (const ch of normalized) {
    if (ch === '(') openCount++;
    else if (ch === ')') openCount = Math.max(0, openCount - 1);
  }

  const lastChar = normalized[normalized.length - 1];
  const canClose =
    openCount > 0 &&
    lastChar !== undefined &&
    ((lastChar >= '0' && lastChar <= '9') || lastChar === ')' || lastChar === '%');

  return expr + (canClose ? ')' : '(');
};
