import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { UpdateStatus } from "./app-update.ts";
import { UPDATE_TEXT } from "./text-update.ts";
import { UpdatePrompt } from "./update-prompt.tsx";

const html = (status: UpdateStatus) =>
  renderToStaticMarkup(
    <UpdatePrompt status={status} install={() => undefined} dismiss={() => undefined} />,
  );

describe("the update prompt", () => {
  it("is an output status region that stays empty and in the page while idle", () => {
    expect(html("idle")).toBe('<output class="update-prompt"></output>');
  });

  it.each([
    { status: "waiting", className: 'class="msg"', reload: true, dismiss: false, hasIcon: false },
    { status: "outdated", className: 'class="msg"', reload: true, dismiss: false, hasIcon: false },
    {
      status: "installing",
      className: 'class="msg"',
      reload: false,
      dismiss: false,
      hasIcon: false,
    },
    { status: "checking", className: 'class="msg"', reload: false, dismiss: false, hasIcon: false },
    {
      status: "downloading",
      className: 'class="msg"',
      reload: false,
      dismiss: false,
      hasIcon: false,
    },
    {
      status: "current",
      className: 'class="msg good"',
      reload: false,
      dismiss: true,
      hasIcon: true,
    },
    { status: "failed", className: 'class="msg bad"', reload: false, dismiss: true, hasIcon: true },
    {
      status: "unreachable",
      className: 'class="msg bad"',
      reload: false,
      dismiss: true,
      hasIcon: true,
    },
    {
      status: "unregistered",
      className: 'class="msg warn"',
      reload: false,
      dismiss: true,
      hasIcon: true,
    },
  ] as const)(
    "shows $status in the right box",
    ({ status, className, reload, dismiss, hasIcon }) => {
      const out = html(status);
      expect(out).toMatch(/^<output class="update-prompt"><span class="/u);
      expect(out).toContain(className);
      expect(out.includes("<svg")).toBe(hasIcon);
      expect(out).toContain(UPDATE_TEXT[status]);
      expect(out.includes(">Odśwież<")).toBe(reload);
      expect(out.includes(UPDATE_TEXT.dismiss)).toBe(dismiss);
      expect(out.includes(`aria-label="${UPDATE_TEXT.dismiss}"`)).toBe(dismiss);
    },
  );
});
