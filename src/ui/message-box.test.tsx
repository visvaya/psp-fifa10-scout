import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MessageBox } from "./message-box.tsx";

describe("the message box", () => {
  it.each([
    ["warn", 'class="msg warn"'],
    ["bad", 'class="msg bad"'],
    ["good", 'class="msg good"'],
    ["neutral", 'class="msg"'],
  ] as const)("draws a %s box with an icon", (kind, className) => {
    const html = renderToStaticMarkup(
      <MessageBox kind={kind}>
        <p>{"Treść"}</p>
      </MessageBox>,
    );
    expect(html).toContain(className);
    expect(html).toContain("<svg");
    expect(html).toContain("<p>Treść</p>");
  });

  it("takes another icon, an id and an alert role", () => {
    const html = renderToStaticMarkup(
      <MessageBox kind="neutral" icon="files" role="alert" id="notice">
        <p>{"Treść"}</p>
      </MessageBox>,
    );
    expect(html).toContain('class="msg"');
    expect(html).toContain('id="notice"');
    expect(html).toContain('role="alert"');
  });

  it("is a span with phrasing content for a status region", () => {
    const html = renderToStaticMarkup(
      <MessageBox kind="warn" inline>
        <span>{"Treść"}</span>
      </MessageBox>,
    );
    expect(html).toContain('<span class="msg warn">');
    expect(html).toContain('<span class="msg-body"><span>Treść</span></span>');
  });
});
