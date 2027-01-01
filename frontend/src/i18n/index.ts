import { de } from "./de";

// All visible text comes from here, so a second language only needs another
// file with the same shape as de.ts.
export const messages = de;
export const locale = "de-DE";

const numberFormat = new Intl.NumberFormat(locale);
export const formatNumber = (value: number) => numberFormat.format(value);
