import { describe, expect, it } from "vitest";
import { decodeShpm, unrefpack } from "./game-graphics.ts";
import { buildShpm } from "./test-support/synthetic-graphics.ts";

const CLEAR = [0, 0, 0, 0];
const RED = [255, 0, 0, 255];
const rejects = (message: string): unknown =>
  expect.objectContaining({ name: "SaveFormatError", message });
const sized = (size: number, ...commands: number[]) =>
  Uint8Array.of(0x10, 0xfb, size >> 16, (size >> 8) & 0xff, size & 0xff, ...commands);
/** A literal block of `length` bytes (a multiple of 4, up to 112) counting up from 0. */
const block = (length: number) => [0xe0 + length / 4 - 1, ...Array.from({ length }, (_, at) => at)];

const small = () => buildShpm(2, 1, [0, 0], [RED]);
const patched = (offset: number, value: number) => {
  const copy = small();
  new DataView(copy.buffer).setUint32(offset, value, true);
  return copy;
};

describe("unrefpack: sizes and copies at the limit", () => {
  // "abcd", then a copy of 3 bytes from 1 back.
  const copyOfThree = [0xe0, 97, 98, 99, 100, 0x00, 0x00];

  it("copies up to the last byte of the output and no further", () => {
    expect([...unrefpack(sized(7, ...copyOfThree, 0xfc), 64)]).toEqual([
      97, 98, 99, 100, 100, 100, 100,
    ]);
    expect(() => unrefpack(sized(6, ...copyOfThree, 0xfc), 64)).toThrow(
      rejects("RefPack back-reference is out of range"),
    );
  });

  it("reads a size over 255 and the long back-reference's high parts", () => {
    // 256 literals, one more, then 6 bytes copied from 257 back (distance bytes 1, 0; count byte 1).
    const literals = [...block(112), ...block(112), ...block(32)];
    const stream = sized(263, ...literals, 0xc1, 1, 0, 1, 9, 0xfc);
    const out = unrefpack(stream, 1000);
    expect(out).toHaveLength(263);
    expect([...out.subarray(257)]).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe("decodeShpm: the limits of what fits", () => {
  it("reads rows as wide as their padding", () => {
    const pixels = Array.from({ length: 16 }, (_, at) => at % 2);
    const { rgba } = decodeShpm(buildShpm(16, 1, pixels, [CLEAR, RED]));
    expect([...rgba.subarray(4, 8)]).toEqual(RED);
  });

  it("reads a palette that ends the file, of none up to 256 colours", () => {
    expect([...decodeShpm(buildShpm(2, 1, [0, 0], [])).rgba]).toEqual(Array(8).fill(0));
    const full = Array.from({ length: 256 }, (_, at) => [at, 0, 0, 255]);
    expect([...decodeShpm(buildShpm(1, 1, [255], full)).rgba]).toEqual([255, 0, 0, 255]);
  });

  it.each([
    [
      "more than 256 colours",
      buildShpm(
        1,
        1,
        [0],
        Array.from({ length: 257 }, () => RED),
      ),
      "SHPM palette",
    ],
    ["a file as short as its directory", small().slice(0, 24), "SHPM image"],
    ["an image whose head ends past the file", patched(20, small().length - 8), "SHPM image"],
    // The image block is 32 bytes longer, which puts its palette past the end.
    ["a palette past the file", patched(32, 0x5d | (48 << 8)), "SHPM palette"],
  ])("rejects %s", (_, bytes, kind) => {
    expect(() => decodeShpm(bytes)).toThrow(rejects(`${kind} is out of range`));
  });
});
