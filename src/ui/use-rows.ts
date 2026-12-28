// The drawn part of the player list. Every row has the same height, so a window over it needs no library.
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { rowWindow } from "../logic/row-window.ts";
import { rootFontPx } from "./rem.ts";

export const useRows = (count: number, rowHeightRem: number, initialOffset: number) => {
  const scrollRef = useRef<HTMLElement>(null);
  const rowHeight = rowHeightRem * rootFontPx();
  // Whole rows, so scrolling within one draws nothing again.
  const [place, setPlace] = useState({ first: Math.floor(initialOffset / rowHeight), visible: 0 });

  // Before the effect below reads the scroll place; only a mounting list is placed.
  const startOffset = useRef(initialOffset);
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: startOffset.current, behavior: "instant" });
  }, []);

  useLayoutEffect(() => {
    const list = scrollRef.current;
    if (list === null) return undefined;
    const follow = () => {
      const first = Math.floor(list.scrollTop / rowHeight);
      const visible = Math.ceil(list.clientHeight / rowHeight) + 1;
      setPlace((now) =>
        now.first === first && now.visible === visible ? now : { first, visible },
      );
    };
    // Drawn within the scroll event: a later drawing would show a gap on a quick scroll.
    const followNow = () => {
      flushSync(follow);
    };
    follow();
    list.addEventListener("scroll", followNow, { passive: true });
    const resized = new ResizeObserver(follow);
    resized.observe(list);
    return () => {
      list.removeEventListener("scroll", followNow);
      resized.disconnect();
    };
  }, [rowHeight]);

  const { start, end } = rowWindow({ count, ...place });
  return {
    scrollRef,
    items: Array.from({ length: end - start }, (_, index) => start + index),
    before: start * rowHeight,
    after: (count - end) * rowHeight,
  };
};
