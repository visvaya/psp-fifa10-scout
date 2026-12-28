// After a row is removed from a list, moves the focus to the button of the row that took its place,
// else of the row before it, else to the view's empty text.
import { useEffect, useRef } from "react";

export const useFocusAfterRemoval = () => {
  const list = useRef<HTMLUListElement>(null);
  const empty = useRef<HTMLParagraphElement>(null);
  const removedAt = useRef<number | null>(null);
  // After every render: the removal has rendered once the rows changed.
  useEffect(() => {
    const index = removedAt.current;
    if (index === null) return;
    removedAt.current = null;
    const items = list.current?.children ?? [];
    const item = items[index] ?? items[index - 1];
    (item?.querySelector("button") ?? empty.current)?.focus();
  });
  return { list, empty, removedAt };
};
