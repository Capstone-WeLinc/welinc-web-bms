import TablePagination from "./TablePagination";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { Search } from "lucide-react";


export type StandardStatus =
  | "Completed"
  | "In Progress"
  | "In-Progress"
  | "Pending"
  | "Flagged"
  | "Active"
  | "Inactive"
  | "Failed"
  | "Cancelled"
  | "On Hold"
  | string;

export const tableShellClasses =
  "overflow-visible bg-white";
export const tableClasses =
  "w-full border-collapse text-left text-sm text-[#141827]";
export const tableHeadClasses =
  "bg-[#030848] text-white";
export const tableHeaderCellClasses =
  "px-3 py-2 text-xs font-bold uppercase tracking-wide align-middle";
export const tableCellClasses =
  "border-b border-[#dde4ef] px-3 py-2 align-middle text-sm";
export const tableRowClasses =
  "transition-colors hover:bg-[#f8fafc]";

type ActionButtonVariant = "primary" | "warning" | "danger" | "secondary";

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ActionButtonVariant;
}

export const ActionButton = ({
  variant = "primary",
  className = "",
  children,
  ...props
}: ActionButtonProps) => {
  const variants = {
    primary:
      "bg-[#030848] text-white hover:bg-[#11175f] disabled:bg-[#444c7c] disabled:text-[#9b9b9b]",
    warning:
      "bg-[#e7b900] text-black hover:bg-[#d7ad00] disabled:bg-[#ffeda8] disabled:text-[#777]",
    danger:
      "bg-[#a90000] text-white hover:bg-[#920000] disabled:bg-[#a7a2a2] disabled:text-[#777]",
    secondary:
      "border border-[#c8ced8] bg-white text-[#141827] hover:bg-[#f8fafc] disabled:bg-[#a7a2a2] disabled:text-[#777]",
  }[variant];

  return (
    <button
      type="button"
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:cursor-not-allowed ${variants} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

interface SearchInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "className"> {
  className?: string;
}

export const SearchInput = ({ className = "", ...props }: SearchInputProps) => (
  <div className={`relative ${className}`}>
    <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aa3b2]" />
    <input
      className="h-11 w-full rounded-xl border border-[#c8ced8] bg-white pl-10 pr-4 text-sm text-[#141827] placeholder:text-[#9aa3b2] outline-none transition focus:border-[#070b45] focus:ring-2 focus:ring-[#070b45]/10"
      {...props}
    />
  </div>
);

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  width?: string;
  align?: "left" | "center" | "right";
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowKey: (row: T) => string;
  emptyMessage?: ReactNode;
  minWidth?: string;
  onRowClick?: (row: T) => void;
  density?: "default" | "compact";
}

export function DataTable<T>({
  columns,
  data,
  getRowKey,
  emptyMessage = "No records found.",
  minWidth = "760px",
  onRowClick,
  density = "default",
}: DataTableProps<T>) {
  const headerCellClasses =
    density === "compact"
      ? tableHeaderCellClasses
      : tableHeaderCellClasses;
  const bodyCellClasses =
    density === "compact"
      ? tableCellClasses
      : tableCellClasses;

  return (
    <div className={`${tableShellClasses} overflow-x-auto`}>
      <table className={tableClasses} style={{ minWidth, tableLayout: "fixed" }}>
        <thead className={tableHeadClasses}>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={`${headerCellClasses} ${
                  column.align === "center"
                    ? "text-center"
                    : column.align === "right"
                      ? "text-right"
                      : ""
                }`}
                style={column.width ? { width: column.width } : undefined}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className={`border-b border-[#dde4ef] px-3 text-center text-sm text-[#70747c] ${
                  density === "compact" ? "py-5" : "py-8"
                }`}
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row) => (
              <tr
                key={getRowKey(row)}
                className={`${tableRowClasses} ${onRowClick ? "cursor-pointer" : ""}`}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`${bodyCellClasses} ${
                      column.align === "center"
                        ? "text-center"
                        : column.align === "right"
                          ? "text-right"
                          : ""
                    } min-w-0 break-words leading-snug`}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export const StatusBadge = ({ status }: { status: StandardStatus }) => {
  const normalized = status.toLowerCase();
  const displayStatus = status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  // Spec bms/0076: grey neutral, blue active, light blue paused, yellow warning, green done, red error
  const style =
    normalized.includes("complete") || normalized === "available" || ["approved", "verified", "refunded", "confirmed"].includes(normalized)
      ? "border-green-400 bg-green-50 text-green-700"
      : normalized.includes("progress") || normalized === "on duty" || normalized === "active"
        ? "border-blue-500 bg-blue-50 text-blue-700"
      : normalized === "due" || normalized === "on leave"
        ? "border-sky-300 bg-sky-50 text-sky-500"
      : normalized === "withdrawn"
        ? "border-slate-400 bg-slate-50 text-slate-600"
      : normalized.includes("flag") || normalized.includes("rejected") || normalized.includes("failed") || normalized.includes("cancel") || normalized.includes("lock")
        ? "border-red-400 bg-red-50 text-red-700"
        : normalized.includes("pending") || normalized.includes("hold")
          ? "border-yellow-400 bg-yellow-50 text-yellow-700"
          : "border-slate-400 bg-slate-50 text-slate-600";

  return (
    <span
      className={`inline-flex min-w-24 justify-center rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${style}`}
    >
      {displayStatus}
    </span>
  );
};

interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
}

export const Pagination = ({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) => <TablePagination page={page} totalPages={totalPages} totalItems={totalItems} pageSize={pageSize} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange ?? (() => undefined)} />;
