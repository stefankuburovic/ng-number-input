import { InjectionToken, LOCALE_ID, Provider, inject } from '@angular/core';

import { NumberFormat, localeSeparators } from './number-format';

/**
 * App-wide defaults for every `numberInput`, set with {@link provideNumberInput}. Unset options
 * fall back to two decimals, the separators of `LOCALE_ID`, no prefix or suffix and no minus.
 */
export const NUMBER_INPUT_OPTIONS = new InjectionToken<Partial<NumberFormat>>('NUMBER_INPUT_OPTIONS', {
  factory: () => ({})
});

/**
 * Sets the defaults every `numberInput` under this injector starts from; an input set on the
 * element still wins. Optional: without it the separators come from `LOCALE_ID`.
 *
 * ```ts
 * bootstrapApplication(App, { providers: [provideNumberInput({ suffix: ' €' })] });
 * ```
 */
export function provideNumberInput(options: Partial<NumberFormat>): Provider {
  return { provide: NUMBER_INPUT_OPTIONS, useValue: options };
}

/**
 * The defaults for the current injector: built-in, then the locale's separators, then what
 * {@link provideNumberInput} set. Must run in an injection context.
 */
export function injectNumberInputDefaults(): NumberFormat {
  return {
    decimals: 2,
    prefix: '',
    suffix: '',
    allowNegative: false,
    ...localeSeparators(inject(LOCALE_ID)),
    ...inject(NUMBER_INPUT_OPTIONS)
  };
}
