"use client";

import { useMemo, useState } from "react";
import { formatCell } from "@/lib/workflow";

export interface TableColumn {
  key: string;
  label: string;
  align?: "left" | "right";
  format?: (value: unknown, row: Record<string, unknown>) => string;
}

interface SortableTableProps {
  title: string;
  description?: string;
  rows: Array<Record<string, unknown>>;
  columns: TableColumn[];
  emptyMessage: string;
  initialSort?: { key: string; direction?: "asc" | "desc" };
}

function comparable(value: unknown): string | number {
  if (typeof value === "number") return value;
  const numeric = Number(value);
  if (value !== "" && value !== null && Number.isFinite(numeric)) return numeric;
  return String(value ?? "").toLocaleLowerCase();
}

export function SortableTable({
  title,
  description,
  rows,
  columns,
  emptyMessage,
  initialSort,
}: SortableTableProps) {
  const [sort, setSort] = useState(
    initialSort ?? { key: columns[0]?.key ?? "", direction: "asc" as const },
  );
  const sortedRows = useMemo(
    () =>
      [...rows].sort((left, right) => {
        const a = comparable(left[sort.key]);
        const b = comparable(right[sort.key]);
        const comparison =
          typeof a === "number" && typeof b === "number"
            ? a - b
            : String(a).localeCompare(String(b));
        return sort.direction === "asc" ? comparison : -comparison;
      }),
    [rows, sort],
  );

  const changeSort = (key: string) => {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" },
    );
  };

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-start justify-between gap-4 border-b border-black/10 px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {description ? <p className="mt-1 text-xs leading-5 text-black/50">{description}</p> : null}
        </div>
        <span className="rounded-full bg-black/[0.04] px-2.5 py-1 text-[11px] font-semibold text-black/55">
          {rows.length} {rows.length === 1 ? "row" : "rows"}
        </span>
      </div>
      {rows.length ? (
        <div className="max-h-[420px] overflow-auto">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#F8F8F6]">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className={`whitespace-nowrap border-b border-black/10 px-4 py-3 font-semibold text-black/55 ${
                      column.align === "right" ? "text-right" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => changeSort(column.key)}
                      className="inline-flex items-center gap-1.5 hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      aria-label={`Sort ${title} by ${column.label}`}
                    >
                      {column.label}
                      <span aria-hidden="true" className="text-[9px]">
                        {sort.key === column.key
                          ? sort.direction === "asc"
                            ? "▲"
                            : "▼"
                          : "◇"}
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row, rowIndex) => (
                <tr key={String(row.id ?? row.cell_id ?? row.cluster_id ?? rowIndex)} className="hover:bg-black/[0.025]">
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`max-w-[320px] border-b border-black/[0.07] px-4 py-3 align-top leading-5 ${
                        column.align === "right" ? "text-right tabular-nums" : ""
                      }`}
                      title={formatCell(row[column.key])}
                    >
                      {column.format
                        ? column.format(row[column.key], row)
                        : formatCell(row[column.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-5 py-10 text-center">
          <div className="mx-auto mb-3 h-8 w-8 rounded-full border border-black/10 bg-black/[0.025]" />
          <p className="text-sm font-medium text-black/65">{emptyMessage}</p>
        </div>
      )}
    </section>
  );
}
