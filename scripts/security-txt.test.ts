import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findSecurityTxtProblems } from "./security-txt.ts";

const NOW = new Date("2026-12-18T12:00:00Z");
const CONTACT = "Contact: https://github.com/example/app/security/advisories/new";
const file = (...lines: string[]) => `${lines.join("\n")}\n`;

describe("findSecurityTxtProblems", () => {
  it("accepts a contact and an expiry between a month and a year ahead", () => {
    expect(
      findSecurityTxtProblems(file("# comment", CONTACT, "Expires: 2027-12-01T00:00:00Z"), NOW),
    ).toEqual([]);
  });

  it("names a missing Contact", () => {
    expect(findSecurityTxtProblems(file("Expires: 2027-12-01T00:00:00Z"), NOW)).toEqual([
      "no Contact field",
    ]);
  });

  it("refuses a contact that is not a secure address", () => {
    expect(
      findSecurityTxtProblems(
        file("Contact: http://example.com/report", "Expires: 2027-12-01T00:00:00Z"),
        NOW,
      ),
    ).toEqual(["Contact http://example.com/report is not an https, mailto or tel address"]);
  });

  it("names a missing, an unreadable and a doubled Expires", () => {
    expect(findSecurityTxtProblems(file(CONTACT), NOW)).toEqual(["no Expires field"]);
    expect(findSecurityTxtProblems(file(CONTACT, "Expires: soon"), NOW)).toEqual([
      "Expires soon is not a date",
    ]);
    expect(
      findSecurityTxtProblems(
        file(CONTACT, "Expires: 2027-01-01T00:00:00Z", "Expires: 2027-02-01T00:00:00Z"),
        NOW,
      ),
    ).toEqual(["more than one Expires field"]);
  });

  it("fails an expired date and one that is about to expire", () => {
    expect(findSecurityTxtProblems(file(CONTACT, "Expires: 2026-12-01T00:00:00Z"), NOW)).toEqual([
      "Expires 2026-12-01T00:00:00Z has passed",
    ]);
    expect(findSecurityTxtProblems(file(CONTACT, "Expires: 2027-01-10T00:00:00Z"), NOW)).toEqual([
      "Expires 2027-01-10T00:00:00Z is less than 30 days away: renew it",
    ]);
  });

  it("refuses an expiry more than a year ahead (RFC 9116, section 2.5.5)", () => {
    expect(findSecurityTxtProblems(file(CONTACT, "Expires: 2028-01-01T00:00:00Z"), NOW)).toEqual([
      "Expires 2028-01-01T00:00:00Z is more than a year ahead",
    ]);
  });
});

describe("the published security.txt", () => {
  it("is valid and not about to expire", () => {
    const text = readFileSync("public/.well-known/security.txt", "utf8");
    expect(findSecurityTxtProblems(text, new Date())).toEqual([]);
  });
});
