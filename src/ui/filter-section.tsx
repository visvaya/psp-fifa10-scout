// A folded filter section: its content renders only while open, and its head carries its set filter count.
import { useState } from "react";
import type { JSX, ReactNode } from "react";
import { FoldSection } from "./fold-section.tsx";
import { FILTER_TEXT } from "./text-filters.ts";

export const Section = (props: {
  title: string;
  initiallyOpen?: boolean;
  help?: string;
  /** How many of the section's filters are set; a filled counter in the head. */
  count?: number;
  children: ReactNode;
}): JSX.Element => {
  const [open, setOpen] = useState(props.initiallyOpen === true);
  const count = props.count ?? 0;
  return (
    <FoldSection
      title={props.title}
      help={props.help}
      open={open}
      onToggle={setOpen}
      mark={
        count === 0 ? null : (
          <span className="filter-count" aria-label={FILTER_TEXT.setFiltersCount(count)}>
            {count}
          </span>
        )
      }
    >
      {open ? props.children : null}
    </FoldSection>
  );
};
