import { Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';

import { provideNumberInput } from './number-input-config';
import { NumberInputDirective } from './number-input.directive';

/** A reactive field with every input bound, the way an app uses it. */
@Component({
  template: `<input
    numberInput
    [decimals]="decimals()"
    [prefix]="prefix()"
    [suffix]="suffix()"
    [allowNegative]="negative()"
    [formControl]="control"
  />`,
  imports: [ReactiveFormsModule, NumberInputDirective]
})
class ReactiveHost {
  readonly control = new FormControl<unknown>(null);
  readonly decimals = signal<number | undefined>(undefined);
  readonly prefix = signal<string | undefined>(undefined);
  readonly suffix = signal(' €');
  readonly negative = signal(false);
}

/** A template-driven field with nothing but the attribute. */
@Component({
  template: `<input numberInput [(ngModel)]="amount" />`,
  imports: [FormsModule, NumberInputDirective]
})
class ModelHost {
  amount: number | null = 1234.5;
}

describe('NumberInputDirective', () => {
  /** Builds the reactive host under `de-DE` with its inputs set first. */
  const build = (setup: (host: ReactiveHost) => void = () => undefined, locale = 'de-DE') => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: locale }] });
    const fixture = TestBed.createComponent(ReactiveHost);
    setup(fixture.componentInstance);
    fixture.detectChanges();
    const element: HTMLInputElement = fixture.nativeElement.querySelector('input');
    return { fixture, host: fixture.componentInstance, element };
  };

  /** Types `text` as the whole content, caret at `caret` (default: the end), as an input event. */
  const type = (element: HTMLInputElement, text: string, caret = text.length): void => {
    element.focus();
    element.value = text;
    element.setSelectionRange(caret, caret);
    element.dispatchEvent(new Event('input'));
  };

  describe('writing a value', () => {
    const cases: [unknown, string][] = [
      [null, ''],
      [undefined, ''],
      ['', ''],
      [0, '0 €'],
      [12, '12 €'],
      [0.5, '0,5 €'],
      [1234.5, '1.234,5 €'],
      [1234567.89, '1.234.567,89 €'],
      [1234.567, '1.234,57 €'],
      ['1234.5', '1.234,5 €'],
      ['1234.50', '1.234,50 €'],
      ['1234,5', '1.234,5 €'],
      ['12', '12 €'],
      [-12.3, '-12,3 €'],
      ['-12.3', '-12,3 €'],
      [Number.NaN, ''],
      [{}, '']
    ];
    for (const [value, shown] of cases) {
      it(`shows ${JSON.stringify(value)} as ${JSON.stringify(shown)} and leaves the control alone`, () => {
        const { fixture, host, element } = build();
        host.control.setValue(value);
        fixture.detectChanges();
        expect(element.value).toBe(shown);
        expect(host.control.value).toBe(value);
        expect(host.control.dirty).toBe(false);
      });
    }
  });

  describe('typing', () => {
    const cases: [string, string, number | string | null][] = [
      ['1', '1 €', 1],
      ['1234', '1.234 €', 1234],
      ['1234,', '1.234, €', 1234],
      ['1234,5', '1.234,5 €', 1234.5],
      ['1234,56', '1.234,56 €', 1234.56],
      ['1234,567', '1.234,56 €', 1234.56],
      ['1.234,5', '1.234,5 €', 1234.5],
      ['1.234,5 €', '1.234,5 €', 1234.5],
      ['12 €', '12 €', 12],
      [',', '0, €', 0],
      [',5', '0,5 €', 0.5],
      ['0', '0 €', 0],
      ['00', '0 €', 0],
      ['007', '7 €', 7],
      ['1,2,3', '1,23 €', 1.23],
      ['1.2.3', '123 €', 123],
      ['1234.5', '12.345 €', 12345],
      ['-12', '12 €', 12],
      ['1234567890123456789', '1.234.567.890.123 €', 1234567890123]
    ];
    for (const [typed, shown, value] of cases) {
      it(`shows ${JSON.stringify(typed)} as ${JSON.stringify(shown)} and emits ${JSON.stringify(value)}`, () => {
        const { host, element } = build();
        type(element, typed);
        expect(element.value).toBe(shown);
        expect(host.control.value).toBe(value);
        expect(host.control.dirty).toBe(true);
      });
    }

    for (const typed of ['abc', '', '-']) {
      it(`ignores ${JSON.stringify(typed)}: empty field, pristine null control`, () => {
        const { host, element } = build();
        type(element, typed);
        expect(element.value).toBe('');
        expect(host.control.value).toBeNull();
        expect(host.control.dirty).toBe(false);
      });
    }

    it('emits null once the field is cleared', () => {
      const { fixture, host, element } = build();
      host.control.setValue(12);
      fixture.detectChanges();
      type(element, '');
      expect(host.control.value).toBeNull();
      expect(host.control.dirty).toBe(true);
    });

    it('does not report an edit that keeps the number', () => {
      const { host, element } = build();
      type(element, '12');
      const changes: unknown[] = [];
      host.control.valueChanges.subscribe(value => changes.push(value));
      type(element, '12x');
      type(element, '1.2');
      expect(changes).toEqual([]);
    });

    it('takes a minus only when allowed', () => {
      const { host, element } = build(h => h.negative.set(true));
      type(element, '-');
      expect(element.value).toBe('- €');
      expect(host.control.value).toBeNull();
      type(element, '-12,5');
      expect(element.value).toBe('-12,5 €');
      expect(host.control.value).toBe(-12.5);
      type(element, '1-2');
      expect(host.control.value).toBe(12);
    });

    it('takes whole numbers only with decimals 0', () => {
      const { host, element } = build(h => h.decimals.set(0));
      type(element, '1234,5');
      expect(element.value).toBe('12.345 €');
      expect(host.control.value).toBe(12345);
    });

    it('shows the prefix before the number but never in the value', () => {
      const { host, element } = build(h => {
        h.prefix.set('ca. ');
        h.suffix.set(' %');
      });
      type(element, '12');
      expect(element.value).toBe('ca. 12 %');
      type(element, 'ca. 125 %', 7);
      expect(host.control.value).toBe(125);
    });
  });

  describe('caret', () => {
    it('stays after the typed digit when grouping inserts a separator before it', () => {
      const { element } = build();
      type(element, '1234');
      expect(element.value).toBe('1.234 €');
      expect(element.selectionStart).toBe(5);
    });

    it('stays put in the middle of the number', () => {
      const { element } = build();
      // "1.234 €" with a 9 typed after the 1 → "19.234 €", caret after the 9
      type(element, '19.234 €', 2);
      expect(element.value).toBe('19.234 €');
      expect(element.selectionStart).toBe(2);
    });

    it('goes after the zero a lone marker gets', () => {
      const { element } = build();
      type(element, ',');
      expect(element.selectionStart).toBe(2);
    });

    it('lets Backspace after a thousand separator delete the digit before it', () => {
      const { element } = build();
      type(element, '1234');
      element.setSelectionRange(2, 2); // right after "1."
      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
      expect(element.selectionStart).toBe(1);
    });

    it('lets Backspace in the suffix delete the last digit', () => {
      const { element } = build();
      type(element, '12');
      element.setSelectionRange(4, 4); // after "12 €"
      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
      expect(element.selectionStart).toBe(2);
    });

    it('lets Delete before a thousand separator delete the digit after it', () => {
      const { element } = build();
      type(element, '1234');
      element.setSelectionRange(1, 1);
      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
      expect(element.selectionStart).toBe(2);
    });

    it('moves a click in the suffix back onto the number', () => {
      const { element } = build();
      type(element, '12');
      element.setSelectionRange(4, 4);
      element.dispatchEvent(new MouseEvent('click'));
      expect(element.selectionStart).toBe(2);
    });
  });

  describe('blur', () => {
    it('drops a dangling marker and marks the control touched', () => {
      const { host, element } = build();
      type(element, '12,');
      element.dispatchEvent(new Event('blur'));
      expect(element.value).toBe('12 €');
      expect(host.control.value).toBe(12);
      expect(host.control.touched).toBe(true);
    });

    it('clears a lone minus', () => {
      const { element } = build(h => h.negative.set(true));
      type(element, '-');
      element.dispatchEvent(new Event('blur'));
      expect(element.value).toBe('');
    });
  });

  describe('defaults', () => {
    it('takes the separators from LOCALE_ID', () => {
      const { host, element } = build(() => undefined, 'en-US');
      type(element, '1,234.5');
      expect(element.value).toBe('1,234.5 €');
      expect(host.control.value).toBe(1234.5);
    });

    it('takes app-wide options from provideNumberInput, under the element inputs', () => {
      TestBed.configureTestingModule({
        providers: [{ provide: LOCALE_ID, useValue: 'de-DE' }, provideNumberInput({ suffix: ' $', thousandSeparator: "'" })]
      });
      const fixture = TestBed.createComponent(ModelHost);
      fixture.detectChanges();
      return fixture.whenStable().then(() => {
        const element: HTMLInputElement = fixture.nativeElement.querySelector('input');
        expect(element.value).toBe("1'234,5 $");
        type(element, "1'234'567");
        expect(fixture.componentInstance.amount).toBe(1234567);
      });
    });

    it('re-renders when an input changes after the value was written', () => {
      const { fixture, host, element } = build();
      host.control.setValue(5);
      fixture.detectChanges();
      host.suffix.set(' %');
      fixture.detectChanges();
      expect(element.value).toBe('5 %');
    });
  });

  it('follows the control into the disabled state', () => {
    const { host, element } = build();
    host.control.disable();
    expect(element.disabled).toBe(true);
  });

  it('asks for the decimal keyboard, or the full one when a minus is allowed', () => {
    const { fixture, host, element } = build();
    expect(element.getAttribute('inputmode')).toBe('decimal');
    host.negative.set(true);
    fixture.detectChanges();
    expect(element.getAttribute('inputmode')).toBe('text');
  });
});
