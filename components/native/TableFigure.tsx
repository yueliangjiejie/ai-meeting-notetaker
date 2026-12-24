// Shared renderer for a copy-owned data table (lib/content PageTable): the
// columns and rows straight, the first cell of each row a row header, and the
// table's check date stated once beside the table, never inside it. The table
// scrolls inside its own box on narrow screens instead of squeezing columns.

import type { PageTable } from "@/lib/content";

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function TableFigure({ table }: { table: PageTable }) {
  return (
    <figure className="table-wrap">
      <div className="table-scroll">
        <table className="data">
          {table.caption ? <caption>{table.caption}</caption> : null}
          <thead>
            <tr>
              {table.columns.map((column) => (
                <th key={column} scope="col">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, index) => (
              <tr key={row.recordKey ?? index} data-status={row.status}>
                {row.cells.map((cell, cellIndex) =>
                  cellIndex === 0 ? (
                    <th key={cellIndex} scope="row">{cell}</th>
                  ) : (
                    <td key={cellIndex}>{cell}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <figcaption className="hint">
          Checked{" "}
          <time dateTime={table.lastCheckedAt}>{formatDate(table.lastCheckedAt)}</time>
        </figcaption>
      ) : null}
    </figure>
  );
}
