import { describe, expect, it } from "vitest";
import { isCrowded, pitchPlaces } from "./pitch-place.ts";

/** The synthetic database's 4-1-2-1-2: GK, RB, RCB, LCB, LB, CDM, RCM, LCM, CAM, RS, LS. */
const DIAMOND = [0, 3, 4, 6, 7, 11, 16, 18, 23, 29, 31];
/** The synthetic save's 4-4-2: GK, LB, LCB, RCB, RB, LM, LCM, RCM, RM, LS, RS. */
const FOUR_FOUR_TWO = [0, 7, 6, 4, 3, 19, 18, 16, 15, 31, 29];
/** A formation naming one code twice: two centre-backs both as CB (5). */
const TWO_AT_ONE = [0, 3, 5, 5, 7, 11, 17, 19, 15, 30, 29];

/** Six in midfield, a shape three clubs of the game use: LWM, LM, LCM, RCM, RM, RWM. */
const SIX_IN_MIDFIELD = [0, 4, 5, 6, 20, 19, 18, 16, 15, 14, 25];

/** The pitch at 360 px width: the view's 16 px padding either side, 42rem high, 19% cells. */
const PITCH = { width: 360 - 32, height: 42 * 16, cellWidth: 0.19 * (360 - 32), cellHeight: 99 };

/** Whether two cells of the pitch overlap at 360 px. */
const overlaps = (
  one: { readonly x: number; readonly y: number },
  other: { readonly x: number; readonly y: number },
): boolean => {
  const dx = (Math.abs(one.x - other.x) / 100) * PITCH.width;
  const dy = (Math.abs(one.y - other.y) / 100) * PITCH.height;
  return dx < PITCH.cellWidth && dy < PITCH.cellHeight;
};

describe("pitchPlaces", () => {
  it("puts the goalkeeper at the bottom and the attack at the top", () => {
    const places = pitchPlaces(DIAMOND);
    const keeper = places[0];
    expect(keeper?.y).toBe(88);
    for (const place of places.slice(1)) expect(place.y).toBeLessThan(keeper?.y ?? 0);
    for (const place of places) expect(place.x).toBeGreaterThan(0);
  });

  it("puts the left side on the left as seen from behind the own goal", () => {
    const places = pitchPlaces([0, 3, 7]);
    const [left, right] = [places[2], places[1]];
    expect(left?.x).toBeLessThan(50);
    expect(right?.x).toBeGreaterThan(50);
    const diamond = pitchPlaces(DIAMOND);
    // LO (7) on the far left, PO (3) on the far right, RCB (4) right of LCB (6).
    expect(diamond[4]?.x).toBeLessThan(diamond[3]?.x ?? 0);
    expect(diamond[3]?.x).toBeLessThan(diamond[2]?.x ?? 0);
    expect(diamond[2]?.x).toBeLessThan(diamond[1]?.x ?? 0);
    expect(diamond[1]?.x).toBeGreaterThan(50);
  });

  it("keeps the players of the synthetic formations apart at 360 px width", () => {
    for (const codes of [DIAMOND, FOUR_FOUR_TWO, TWO_AT_ONE, SIX_IN_MIDFIELD]) {
      const places = pitchPlaces(codes);
      expect(places).toHaveLength(codes.length);
      expect(isCrowded(places)).toBe(false);
      for (const [index, place] of places.entries()) {
        for (const other of places.slice(index + 1)) {
          expect(overlaps(place, other)).toBe(false);
        }
      }
    }
  });

  it("separates two players of one position and spreads lines larger than five", () => {
    const two = pitchPlaces([0, 5, 5]);
    expect(two[1]?.x).not.toBe(two[2]?.x);
    expect(two[1]?.y).toBe(two[2]?.y);
    const six = pitchPlaces([0, 2, 3, 4, 5, 6, 7]);
    const defenders = six
      .slice(1)
      .map((place) => place.x)
      .sort((one, other) => one - other);
    expect(new Set(defenders).size).toBe(6);
    expect(new Set(six.slice(1).map((place) => place.y)).size).toBe(1);
  });

  it("calls a line of six and a pitch of seven lines crowded", () => {
    expect(isCrowded(pitchPlaces([0, 2, 3, 4, 5, 6, 7, 11, 17, 23, 30]))).toBe(true);
    // A line in every band, and the wide midfielders in one of their own.
    expect(isCrowded(pitchPlaces([0, 5, 11, 14, 15, 16, 18, 19, 20, 23, 30]))).toBe(true);
  });

  it("keeps a single code or an empty formation valid", () => {
    const keeper = pitchPlaces([0]);
    expect(keeper).toEqual([{ x: 50, y: 88 }]);
    expect(pitchPlaces([])).toEqual([]);
    // Central codes in one line keep their input order.
    const central = pitchPlaces([5, 5]);
    expect(central[0]?.x).toBeLessThan(central[1]?.x ?? 0);
    // A central and a side code in one line: the side goes to its edge.
    const mixed = pitchPlaces([17, 15]);
    expect(mixed[1]?.x).toBeGreaterThan(mixed[0]?.x ?? 0);
  });
});
