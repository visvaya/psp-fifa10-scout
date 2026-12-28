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
    ["waiting", 'class="msg"', true, false],
    ["outdated", 'class="msg"', true, false],
    ["installing", 'class="msg"', false, false],
    ["checking", 'class="msg"', false, false],
    ["downloading", 'class="msg"', false, false],
    ["current", 'class="msg good"', false, true],
    ["failed", 'class="msg bad"', false, true],
    ["unreachable", 'class="msg bad"', false, true],
    ["unregistered", 'class="msg warn"', false, true],
  ] as const)("shows %s in the right box", (status, className, reload, dismiss) => {
    const out = html(status);
    expect(out).toMatch(/^<output class="update-prompt"><span class="/u);
    expect(out).toContain(className);
    expect(out).toContain("<svg");
    expect(out).toContain(UPDATE_TEXT[status]);
    expect(out.includes(">Odśwież<")).toBe(reload);
    expect(out.includes(UPDATE_TEXT.dismiss)).toBe(dismiss);
    expect(out.includes(`aria-label="${UPDATE_TEXT.dismiss}"`)).toBe(dismiss);
  });
});
