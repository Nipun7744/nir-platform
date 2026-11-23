// Bangla digit support. On the Bangla site every digit is shown as a Bangla digit (০–৯).
// `<BanglaDigits />` (components/layout/bangla-digits.tsx) does this for all visible text; use
// `intlLocale()` for dates and numbers so month names, weekdays and grouping are Bangla too.

const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

/** BCP 47 tag to pass to Intl / toLocale*String for the site locale. */
export function intlLocale(locale: string): string {
  return locale === 'bn' ? 'bn-BD' : 'en-GB';
}

// Emails and URLs keep their ASCII digits: they get copied, typed or clicked, and a Bangla digit
// would make them wrong. Everything else is converted.
const TOKEN = /(\S+@\S+\.\S+|https?:\/\/\S+|www\.\S+)|[0-9]/g;

/** Replace ASCII digits with Bangla digits, leaving emails and URLs untouched. */
export function toBanglaDigits(text: string): string {
  return text.replace(TOKEN, (match, keep: string | undefined) => keep ?? BN[match.charCodeAt(0) - 48]);
}

export const HAS_ASCII_DIGIT = /[0-9]/;
