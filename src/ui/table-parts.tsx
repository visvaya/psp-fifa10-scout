// The wide table's spacer rows for virtualization and its measured column group.
import type { SortKey } from "../logic/sort-players.ts";

export const Spacer = ({ height, columns }: { height: number; columns: number }) =>
  height > 0 ? (
    <tr aria-hidden="true" className="spacer" style={{ height }}>
      <td colSpan={columns} aria-hidden="true" />
    </tr>
  ) : null;

export const ColumnGroup = ({
  widths,
  columns,
}: {
  widths: readonly number[] | null;
  columns: readonly SortKey[];
}) =>
  widths === null ? null : (
    <colgroup>
      {columns.map((column, index) => (
        <col key={column} style={{ width: widths[index] ?? 0 }} />
      ))}
    </colgroup>
  );
