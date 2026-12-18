// Checks a security.txt (RFC 9116, https://www.rfc-editor.org/rfc/rfc9116): a secure Contact, and one Expires
// that is not past, not close and not more than a year ahead. The clock is a parameter.
const DAY_MS = 24 * 60 * 60 * 1000;
const RENEW_BEFORE_MS = 30 * DAY_MS;
const MAX_AHEAD_MS = 365 * DAY_MS;
const SECURE_CONTACT = /^(?:https:\/\/|mailto:|tel:)/i;

const valuesOf = (text: string, field: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => !line.startsWith("#"))
    .flatMap((line) => {
      const colon = line.indexOf(":");
      return colon > 0 && line.slice(0, colon).toLowerCase() === field.toLowerCase()
        ? [line.slice(colon + 1).trim()]
        : [];
    });

const expiryProblems = (text: string, now: Date): string[] => {
  const [expires, ...more] = valuesOf(text, "Expires");
  if (expires === undefined) return ["no Expires field"];
  if (more.length > 0) return ["more than one Expires field"];
  const left = Date.parse(expires) - now.getTime();
  if (Number.isNaN(left)) return [`Expires ${expires} is not a date`];
  if (left < 0) return [`Expires ${expires} has passed`];
  if (left < RENEW_BEFORE_MS) return [`Expires ${expires} is less than 30 days away: renew it`];
  return left > MAX_AHEAD_MS ? [`Expires ${expires} is more than a year ahead`] : [];
};

export const findSecurityTxtProblems = (text: string, now: Date): string[] => {
  const contacts = valuesOf(text, "Contact");
  return [
    ...(contacts.length === 0 ? ["no Contact field"] : []),
    ...contacts
      .filter((contact) => !SECURE_CONTACT.test(contact))
      .map((contact) => `Contact ${contact} is not an https, mailto or tel address`),
    ...expiryProblems(text, now),
  ];
};
