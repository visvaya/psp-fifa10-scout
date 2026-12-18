import { describe, expect, it } from "vitest";
import { actionOf } from "./worker-action.ts";

describe("actionOf", () => {
  it("turns the list after signing into its reply, with the profile it was built for", () => {
    const mode = { afterSigning: true, atPeak: false };
    expect(actionOf({ type: "signed", requestId: 3, players: null, mode })).toEqual({
      type: "signed-built",
      players: null,
      mode,
    });
  });
});
