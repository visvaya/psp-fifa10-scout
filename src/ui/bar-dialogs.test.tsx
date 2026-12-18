import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { initialScoutState } from "../logic/scout-state.ts";
import { TEST_CAREER, testPlayer } from "../logic/test-support/player-fixtures.ts";
import { BarDialogs } from "./bar-dialogs.tsx";

// Static markup presses no button, so every dialog's content shows in its place.
vi.mock("./modal-dialog.tsx", () => ({
  BarDialogButton: ({ children }: { children: ReactNode }) => children,
}));

const goalkeeper = (overall: number) =>
  testPlayer({ clubId: 5, overallByCode: Array.from({ length: 32 }, () => overall) });

describe("the top bar's club dialog", () => {
  it("ranks the formations by OVR today while the list shows a profile", () => {
    const html = renderToStaticMarkup(
      <BarDialogs
        state={{
          ...initialScoutState,
          players: [goalkeeper(61)],
          myTeamId: 5,
          career: { ...TEST_CAREER, formationCodes: [0], formations: [[0]] },
        }}
        players={[goalkeeper(77)]}
        positionName={String}
        dispatch={() => undefined}
      />,
    );
    expect(html).toContain("61,0");
    expect(html).not.toContain("77,0");
  });
});
