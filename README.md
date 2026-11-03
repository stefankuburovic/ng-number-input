# @kuburovicstefan/ng-number-input

> Formerly published as `@stefankuburovic/ng-number-input`. That name is unavailable on npm for now, so 1.0.1 and later are published here. The code and API are unchanged.

Number and currency inputs for Angular forms. The field shows `1.234,50 €` while the form
control holds `1234.5`.

- Thousand separators, decimal marker, prefix and suffix appear **as the user types**, and the
  caret stays where the user expects it.
- The form control gets a plain `number`, or `null` when the field is empty.
- The separators follow `LOCALE_ID` (through `Intl`, with no locale data to register).
- Signals, zoneless, standalone. Works with reactive forms, `ngModel` and Angular Material's `matInput`.
- **2.7 kB** min+gzip, with no dependencies beyond `@angular/core` and `@angular/forms`.

```sh
npm install @kuburovicstefan/ng-number-input
```

## Usage

```ts
import { NumberInputDirective } from '@kuburovicstefan/ng-number-input';

@Component({
  imports: [ReactiveFormsModule, MatInputModule, NumberInputDirective],
  template: `
    <mat-form-field>
      <mat-label>Price</mat-label>
      <input matInput numberInput suffix=" €" formControlName="price" />
    </mat-form-field>
  `
})
```

| Input               | Default                   | Meaning                                                    |
| ------------------- | ------------------------- | ---------------------------------------------------------- |
| `decimals`          | `2`                       | Digits after the marker. `0` accepts whole numbers only.   |
| `thousandSeparator` | from `LOCALE_ID`          | Between groups of three digits. `''` turns grouping off.   |
| `decimalMarker`     | from `LOCALE_ID`          | Between the integer and the fraction, in the field only.   |
| `prefix`            | `''`                      | Shown before the number. Not part of the value.            |
| `suffix`            | `''`                      | Shown after the number (`' €'`, `' %'`). Not part of the value. |
| `allowNegative`     | `false`                   | Whether a leading `-` is accepted.                         |

Set app-wide defaults with `provideNumberInput({ ... })`. An input set on the element still wins.

## What it does with values

**Typing** reads digits, one decimal marker and, when allowed, a leading minus. Everything else
is dropped, so separators, prefix and suffix are free to type over and get put back:

| Typed (`de-DE`, suffix `' €'`) | Field        | Control   |
| ------------------------------ | ------------ | --------- |
| `1234,5`                       | `1.234,5 €`  | `1234.5`  |
| `1234,567`                     | `1.234,56 €` | `1234.56` |
| `,5`                           | `0,5 €`      | `0.5`     |
| `007`                          | `7 €`        | `7`       |
| `1234.5` (a `.` is a separator here) | `12.345 €` | `12345` |
| `abc`, or nothing              | empty        | `null`, still pristine |

An edit that does not change the number (a letter, a third decimal) is not reported to the form,
so it does not mark the control dirty. Integer and fraction digits together are capped at 15,
so every value is exact as a `number`.

**Writing** a value only changes what the field shows, never the value itself. It takes a
`number`, a numeric string the way an API sends a decimal (`'1234.50'` keeps its trailing zero),
or a string in the field's own format (`'1.234,5'`). `null`, `undefined`, `''`, `NaN` and
anything else show an empty field. A negative value shows its minus even when `allowNegative` is
off, so the field never misstates the model.

**On blur** a dangling marker goes (`12,` shows as `12`), and the control is marked touched.

**Backspace and Delete** next to a thousand separator remove the digit beyond it, and Backspace
with the caret in the suffix removes the last digit.

## Coming from ngx-mask

The `separator` masks map one to one:

```html
<!-- before -->
<input mask="separator.2" thousandSeparator="." decimalMarker="," suffix=" €" [allowNegativeNumbers]="true" formControlName="price" />
<!-- after (de-DE) -->
<input numberInput suffix=" €" [allowNegative]="true" formControlName="price" />
```

`separator.0` becomes `[decimals]="0"`. The values your forms receive stay the same `number`s.
Three things work differently on purpose: leading zeros are dropped (ngx-mask turned `007` into
`0.07`), a second decimal marker is ignored instead of cutting the input, and a negative model
value is shown with its minus.

## License

MIT
