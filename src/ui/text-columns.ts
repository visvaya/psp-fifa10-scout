/** The texts of the table's controls and of the phone's sort list. */
import type { PhoneSortId } from "../logic/column-picker.ts";
import { pl } from "./typeset.ts";

export const COLUMN_TEXT = {
  /** The phone's sort list: its name, and the orders no column head offers. */
  sort: "Sortuj",
  phoneSorts: {
    "age:ascending": "Najmłodsi",
    "age:descending": "Najstarsi",
    "positionCode:ascending": "Od bramkarza",
    "positionCode:descending": "Od napastnika",
    "clubName:ascending": "Klub A–Z",
    "clubName:descending": "Klub Z–A",
  } as const satisfies Readonly<Record<PhoneSortId, string>>,
  /** The "Kolumny" button and its panel: a pin holds a phone column beside the name. */
  columnPicker: "Kolumny",
  pinColumn: (label: string): string => `Przypnij: ${label}`,
  unpinColumn: (label: string): string => `Odepnij: ${label}`,
  /** The sideways-scrolling table, named for screen readers. */
  playerTableRegion: pl`Tabela zawodników, przewijana w bok`,
} as const;
