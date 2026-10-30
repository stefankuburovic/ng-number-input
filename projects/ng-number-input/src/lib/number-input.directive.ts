import {
  Directive,
  ElementRef,
  booleanAttribute,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  numberAttribute,
  untracked
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

import { injectNumberInputDefaults } from './number-input-config';
import { EMPTY_PARTS, NumberFormat, NumberParts, parseText, partsToValue, renderParts, valueToParts } from './number-format';

/**
 * Turns a text input into a number field: it groups thousands and keeps the prefix and suffix
 * while the user types, and hands the form control a plain `number` (or `null` when empty).
 *
 * ```html
 * <input matInput numberInput suffix=" €" formControlName="price" />
 * <input numberInput [decimals]="0" [allowNegative]="true" [(ngModel)]="delta" />
 * ```
 *
 * Writing a value never changes it: a string the model holds (`'1234.50'` from an API) stays a
 * string until the user edits the field. The control only hears about an edit that changes the
 * number, so a rejected keystroke (a letter, a third decimal) leaves it pristine.
 */
@Directive({
  selector: 'input[numberInput]',
  exportAs: 'numberInput',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => NumberInputDirective), multi: true }],
  host: {
    autocomplete: 'off',
    '[attr.inputmode]': 'format().allowNegative ? "text" : "decimal"',
    '(input)': 'onInput()',
    '(keydown)': 'onKeydown($event)',
    '(click)': 'keepCaretOnNumber()',
    '(keyup)': 'keepCaretOnNumber()',
    '(blur)': 'onBlur()'
  }
})
export class NumberInputDirective implements ControlValueAccessor {
  /** Digits after the decimal marker; `0` for whole numbers. */
  readonly decimals = input<number | undefined, unknown>(undefined, {
    transform: (value: unknown) => (value === undefined || value === null || value === '' ? undefined : numberAttribute(value))
  });
  /** Between groups of three digits; `''` turns grouping off. Defaults to the locale's. */
  readonly thousandSeparator = input<string>();
  /** Between integer and fraction in the field. Defaults to the locale's. */
  readonly decimalMarker = input<string>();
  /** Shown before the number, not part of the value. */
  readonly prefix = input<string>();
  /** Shown after the number (`' €'`, `' %'`), not part of the value. */
  readonly suffix = input<string>();
  /** Whether a leading minus is accepted. */
  readonly allowNegative = input<boolean | undefined, unknown>(undefined, {
    transform: (value: unknown) => (value === undefined ? undefined : booleanAttribute(value))
  });

  /** The format in effect: each input that is set, over the injector's defaults. */
  protected readonly format = computed<NumberFormat>(() => {
    const defaults = this.defaults;
    return {
      decimals: this.decimals() ?? defaults.decimals,
      thousandSeparator: this.thousandSeparator() ?? defaults.thousandSeparator,
      decimalMarker: this.decimalMarker() ?? defaults.decimalMarker,
      prefix: this.prefix() ?? defaults.prefix,
      suffix: this.suffix() ?? defaults.suffix,
      allowNegative: this.allowNegative() ?? defaults.allowNegative
    };
  });

  /** The defaults from {@link provideNumberInput} and `LOCALE_ID`, read once. */
  private readonly defaults = injectNumberInputDefaults();
  /** The element the directive sits on. */
  private readonly element: HTMLInputElement = inject(ElementRef<HTMLInputElement>).nativeElement;
  /** What the field holds, as typed. */
  private parts: NumberParts = EMPTY_PARTS;
  /** The last value the control has, so an edit that keeps the number is not reported. */
  private value: number | null = null;
  /** The form's change callback. */
  private onChange: (value: number | null) => void = () => undefined;
  /** The form's touched callback. */
  private onTouched: () => void = () => undefined;

  /**
   * Shows the field again when an input changes the format after a value was written, such as
   * a suffix bound to a currency the user switches.
   */
  constructor() {
    effect(() => {
      const format = this.format();
      untracked(() => (this.element.value = renderParts(this.parts, 0, format).text));
    });
  }

  /** Shows a value from the model; see the class comment for what is accepted. */
  writeValue(value: unknown): void {
    this.parts = valueToParts(value, this.format());
    this.value = partsToValue(this.parts);
    this.element.value = renderParts(this.parts, 0, this.format()).text;
  }

  /** Part of `ControlValueAccessor`. */
  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  /** Part of `ControlValueAccessor`. */
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  /** Part of `ControlValueAccessor`. */
  setDisabledState(disabled: boolean): void {
    this.element.disabled = disabled;
  }

  /**
   * Reads every edit (typing, paste, cut, drop, autofill), shows it formatted with the caret
   * where the user expects it, and reports the number when it changed.
   */
  protected onInput(): void {
    const format = this.format();
    const element = this.element;
    const { parts, kept } = parseText(element.value, element.selectionStart ?? element.value.length, format);
    const { text, caret } = renderParts(parts, kept, format);
    if (element.value !== text) {
      element.value = text;
    }
    if (element.ownerDocument.activeElement === element) {
      element.setSelectionRange(caret, caret);
    }
    this.parts = parts;
    const value = partsToValue(parts);
    if (value !== this.value) {
      this.value = value;
      this.onChange(value);
    }
  }

  /**
   * Makes Backspace and Delete next to a thousand separator remove the digit beyond it, since
   * the separator itself would only be put back. Backspace with the caret in the suffix removes
   * the last digit, for the same reason.
   */
  protected onKeydown(event: KeyboardEvent): void {
    const element = this.element;
    const { selectionStart: start, selectionEnd: end, value } = element;
    if (start === null || start !== end || (event.key !== 'Backspace' && event.key !== 'Delete')) {
      return;
    }
    const { thousandSeparator, suffix } = this.format();
    const numberEnd = value.length - (value.endsWith(suffix) ? suffix.length : 0);
    let caret = start;
    if (event.key === 'Backspace') {
      caret = Math.min(caret, numberEnd);
      if (thousandSeparator && value[caret - 1] === thousandSeparator) {
        caret--;
      }
    } else if (thousandSeparator && value[caret] === thousandSeparator) {
      caret++;
    }
    if (caret !== start) {
      element.setSelectionRange(caret, caret);
    }
  }

  /** Moves a collapsed caret out of the prefix or suffix, where typing would go nowhere. */
  protected keepCaretOnNumber(): void {
    const element = this.element;
    const { selectionStart: start, selectionEnd: end, value } = element;
    if (!value || start === null || start !== end) {
      return;
    }
    const { prefix, suffix } = this.format();
    const first = value.startsWith(prefix) ? prefix.length : 0;
    const last = value.length - (value.endsWith(suffix) ? suffix.length : 0);
    const caret = Math.min(Math.max(start, first), last);
    if (caret !== start) {
      element.setSelectionRange(caret, caret);
    }
  }

  /** Tidies what is left half typed (`12,` shows as `12`, a lone `-` goes) and marks touched. */
  protected onBlur(): void {
    const parts = { ...this.parts, marker: this.parts.marker && this.parts.fraction !== '' };
    if (!parts.integer && !parts.fraction) {
      parts.negative = false;
    }
    this.parts = parts;
    this.element.value = renderParts(parts, 0, this.format()).text;
    this.onTouched();
  }
}
