// The short code a landlord gives a tenant. Eight characters, with no I, L, O,
// 0 or 1 so it can be read aloud and copied by hand. Same rules as the website.

/** What was typed, as the database knows it, or "" when it cannot be a code. */
export function cleanCode(text: string): string {
  const code = text.toUpperCase().replace(/[^A-Z0-9]/gu, '');
  return /^[A-HJKMNP-Z2-9]{8}$/u.test(code) ? code : '';
}

/** XXXX-XXXX. */
export function showCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
