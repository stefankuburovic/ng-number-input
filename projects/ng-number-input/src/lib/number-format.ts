/**
 * How a number is shown in the field. Every directive input has a matching option here, and a
 * value missing from both falls back to {@link resolveNumberFormat}'s defaults.
 */
export interface NumberFormat {
  /** Digits after the decimal marker. `0` turns the marker off and the field takes whole numbers. */
  decimals: number;
  /** Put between groups of three integer digits. An empty string turns grouping off. */
  thousandSeparator: string;
  /** Separates the integer from the fraction, in the field only; the value always uses a number. */
  decimalMarker: string;
  /** Text shown before the number. Not part of the value. */
  prefix: string;
  /** Text shown after the number, such as `' €'`. Not part of the value. */
  suffix: string;
  /** Whether a leading `-` is accepted. Off by default, so a price field cannot go negative. */
  allowNegative: boolean;
}

/**
 * The number the field holds, kept as the digits the user typed rather than as a `number`, so a
 * trailing marker (`12,`) or zero (`12,50`) survives until the user is done typing.
 */
export interface NumberParts {
  /** A leading minus was typed (or written). */
  negative: boolean;
  /** Integer digits, without leading zeros, `''` when none were typed. */
  integer: string;
  /** Fraction digits, at most `decimals` of them. */
  fraction: string;
  /** The decimal marker is present, possibly with no fraction digits after it yet. */
  marker: boolean;
}

/** The parts of an empty field. */
export const EMPTY_PARTS: NumberParts = { negative: false, integer: '', fraction: '', marker: false };

/**
 * Integer and fraction digits together never exceed this, so every value the field emits is a
 * `number` that holds them exactly. A longer integer is cut at its end.
 */
const MAX_DIGITS = 15;

/**
 * Reads the separators of a locale from `Intl`, so the defaults follow the app's `LOCALE_ID`
 * without Angular's locale data having to be registered.
 *
 * @returns `{ decimalMarker: ',', thousandSeparator: '.' }` for `de-DE`. A locale `Intl` does not
 *   know falls back to its own default locale.
 */
export function localeSeparators(locale: string): Pick<NumberFormat, 'decimalMarker' | 'thousandSeparator'> {
  let parts: Intl.NumberFormatPart[];
  try {
    parts = new Intl.NumberFormat(locale).formatToParts(1234567.5);
  } catch {
    parts = new Intl.NumberFormat().formatToParts(1234567.5);
  }
  return {
    decimalMarker: parts.find(part => part.type === 'decimal')?.value ?? '.',
    thousandSeparator: parts.find(part => part.type === 'group')?.value ?? ''
  };
}

/**
 * Reads what the user typed: digits, one decimal marker and, when allowed, a leading minus.
 * Everything else is dropped, which is what makes the thousand separators, the prefix and the
 * suffix free to type over: they are put back by {@link renderParts}.
 *
 * A `.` typed into a field whose marker is `,` is a thousand separator and is dropped, as in a
 * spreadsheet, so `1.234` reads as one thousand two hundred thirty-four.
 *
 * @param caret The caret position in `text`.
 * @returns The parts, and how many of the kept characters (digits, marker, minus) stood before
 *   the caret, which {@link renderParts} turns back into a caret position.
 */
export function parseText(text: string, caret: number, format: NumberFormat): { parts: NumberParts; kept: number } {
  let start = 0;
  let end = text.length;
  if (format.prefix && text.startsWith(format.prefix)) {
    start = format.prefix.length;
  }
  if (format.suffix && end - format.suffix.length >= start && text.endsWith(format.suffix)) {
    end -= format.suffix.length;
  }
  const parts: NumberParts = { ...EMPTY_PARTS };
  let kept = 0;
  for (let index = start; index < end; index++) {
    const char = text[index];
    let keep = true;
    if (char >= '0' && char <= '9') {
      if (parts.marker) {
        parts.fraction += char;
      } else {
        parts.integer += char;
      }
    } else if (char === format.decimalMarker && format.decimals > 0 && !parts.marker) {
      parts.marker = true;
    } else if (char === '-' && format.allowNegative && !parts.negative && !parts.integer && !parts.marker) {
      parts.negative = true;
    } else {
      keep = false;
    }
    if (keep && index < caret) {
      kept++;
    }
  }
  return normalise(parts, kept, format);
}

/**
 * Brings typed parts into shape and moves the caret count with them: leading zeros go
 * (`007` becomes `7`), a lone marker gets its zero (`,5` becomes `0,5`), the fraction is cut to
 * `decimals` and the integer to what fits in {@link MAX_DIGITS}.
 */
function normalise(parts: NumberParts, kept: number, format: NumberFormat): { parts: NumberParts; kept: number } {
  const sign = parts.negative ? 1 : 0;
  const zeros = parts.integer.length - parts.integer.replace(/^0+(?=\d)/, '').length;
  if (zeros) {
    kept -= Math.min(zeros, Math.max(0, kept - sign));
    parts.integer = parts.integer.slice(zeros);
  }
  if (parts.marker && !parts.integer) {
    parts.integer = '0';
    if (kept > sign) {
      kept++;
    }
  }
  parts.fraction = parts.fraction.slice(0, format.decimals);
  parts.integer = parts.integer.slice(0, MAX_DIGITS - format.decimals);
  return { parts, kept };
}

/**
 * The text the field shows for `parts`, and where the caret goes.
 *
 * An empty field shows nothing at all, not even the prefix or suffix, so its placeholder or
 * floating label stays visible.
 *
 * @param kept How many kept characters stand before the caret; the caret goes right after the
 *   last of them, so a thousand separator inserted by grouping never pushes it back.
 */
export function renderParts(parts: NumberParts, kept: number, format: NumberFormat): { text: string; caret: number } {
  if (!parts.negative && !parts.integer && !parts.marker) {
    return { text: '', caret: 0 };
  }
  const grouped = format.thousandSeparator
    ? parts.integer.replace(/\B(?=(\d{3})+(?!\d))/g, format.thousandSeparator)
    : parts.integer;
  const body = (parts.negative ? '-' : '') + grouped + (parts.marker ? format.decimalMarker + parts.fraction : '');
  let position = 0;
  for (let seen = 0; position < body.length && seen < kept; position++) {
    if (body[position] !== format.thousandSeparator || !format.thousandSeparator) {
      seen++;
    }
  }
  return { text: format.prefix + body + format.suffix, caret: format.prefix.length + position };
}

/**
 * The value the form control gets for `parts`.
 *
 * @returns `null` when no digit was typed (an empty field, or only a minus), otherwise a
 *   `number`. Never `-0`.
 */
export function partsToValue(parts: NumberParts): number | null {
  if (!parts.integer && !parts.fraction) {
    return null;
  }
  const value = Number(`${parts.negative ? '-' : ''}${parts.integer || '0'}.${parts.fraction || '0'}`);
  return value === 0 ? 0 : value;
}

/**
 * The parts for a value written from the model: a `number`, a numeric string as an API sends a
 * decimal (`'1234.50'`, whose trailing zero is kept), or a string in the field's own format.
 *
 * A negative value is shown with its minus even when `allowNegative` is off, since the field
 * must not misstate what the model holds. More fraction digits than `decimals` are rounded for
 * a `number` and cut for a string, which is how the user would have typed it.
 *
 * @returns {@link EMPTY_PARTS} for `null`, `undefined`, `''`, `NaN`, an infinity and anything
 *   that is neither a number nor a string.
 */
export function valueToParts(value: unknown, format: NumberFormat): NumberParts {
  let text: string;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return { ...EMPTY_PARTS };
    }
    text = value.toFixed(format.decimals);
    if (text.includes('.')) {
      text = text.replace(/\.?0+$/, '');
    }
  } else if (typeof value === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(value)) {
    text = value.trim();
  } else if (typeof value === 'string') {
    return parseText(value, 0, { ...format, allowNegative: true }).parts;
  } else {
    return { ...EMPTY_PARTS };
  }
  const negative = text.startsWith('-');
  const [integer, fraction = ''] = text.replace('-', '').split('.');
  return normalise(
    { negative, integer, fraction: fraction.slice(0, format.decimals), marker: format.decimals > 0 && fraction !== '' },
    0,
    format
  ).parts;
}
