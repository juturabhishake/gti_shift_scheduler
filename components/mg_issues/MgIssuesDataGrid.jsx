'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import {
  Search,
  RotateCcw,
  Trash2,
  Eye,
  Pencil,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  FileSpreadsheet,
  Inbox,
  CheckCircle2,
  AlertCircle,
  GripHorizontal,
  Paperclip,
} from 'lucide-react';
import DateRangePicker from '@/components/mg_issues/DateRangePicker';
import MultiSelectFilter from '@/components/mg_issues/MultiSelectFilter';
import PpcStatusStepper from '@/components/mg_issues/PpcStatusStepper';
import HandlerStatusCell from '@/components/mg_issues/HandlerStatusCell';
import StatusPill from '@/components/mg_issues/StatusPill';
import { formatIssueTime, formatIssueTime12Hour } from '@/lib/formatIssueTime';
import { encryptId } from '@/lib/crypto';

function formatDateValue(val) {
  if (!val) return '';
  if (typeof val === 'string' && val.length >= 10) return val.slice(0, 10);
  try {
    return format(new Date(val), 'yyyy-MM-dd');
  } catch {
    return String(val);
  }
}

export function getDefaultIssueDateRange() {
  const now = new Date();
  return {
    from: startOfMonth(now),
    to: endOfMonth(now),
  };
}

export default function MgIssuesDataGrid({
  title,
  subtitle,
  rows = [],
  columns = [],
  allUsers = [],
  loading = false,
  isAdmin = false,
  showEditAction = false,
  canEditRow = null,
  fromParam = 'view',
  exportFileName = 'mg-major-issues',
  dateRange,
  setDateRange,
  tabs = [],
  activeTab,
  onTabChange,
  onRefresh,
  emptyTitle = 'No issues found',
  emptyDescription = 'Adjust your search or filters to view matching records.',
  initialPageSize = 20,
}) {
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'default' });
  const [columnFilters, setColumnFilters] = useState({});
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);
  const [tableHeight, setTableHeight] = useState(null);
  const tableContainerRef = useRef(null);

  const startResize = useCallback((e) => {
    e.preventDefault();
    const startY = e.clientY || (e.touches && e.touches[0]?.clientY) || 0;
    const startHeight =
      tableContainerRef.current?.getBoundingClientRect().height || 520;

    const onMove = (moveEvent) => {
      const currentY =
        moveEvent.clientY || (moveEvent.touches && moveEvent.touches[0]?.clientY) || 0;
      const next = Math.max(220, Math.min(1200, startHeight + (currentY - startY)));
      setTableHeight(next);
    };

    const onEnd = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onEnd);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.body.style.cursor = '';
    };

    document.body.style.cursor = 'row-resize';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    document.addEventListener('touchmove', onMove);
    document.addEventListener('touchend', onEnd);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const userNameMap = useMemo(() => {
    const map = {};
    allUsers.forEach((u) => {
      if (u.EmpId != null) {
        map[String(u.EmpId)] = u.EmpName || u.Name || String(u.EmpId);
      }
    });
    return map;
  }, [allUsers]);

  const resolveMultiIds = useCallback(
    (rawVal, fallbackName) => {
      if (!rawVal && !fallbackName) return '—';
      if (rawVal && typeof rawVal === 'string') {
        const parts = rawVal
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (parts.length > 0 && parts.every((p) => /^\d+$/.test(p) || userNameMap[p])) {
          const resolved = parts.map((p) => userNameMap[p] || p);
          return resolved.join(', ');
        }
      }
      return fallbackName || rawVal || '—';
    },
    [userNameMap]
  );

  const getCellDisplay = useCallback(
    (row, key) => {
      if (!row) return '—';
      if (key === 'DateRaised') return formatDateValue(row.DateRaised) || '—';
      if (key === 'TimeRaised') return formatIssueTime(row.TimeRaised);
      if (key === 'ExpectedTargetDate') return formatDateValue(row.ExpectedTargetDate) || '—';
      if (key === 'HandlerGivenTarget') return formatDateValue(row.HandlerGivenTarget) || '—';
      if (key === 'ActualTaskCompletionDate') return formatDateValue(row.ActualTaskCompletionDate) || '—';
      if (key === 'PpcSubmittedAt') return row.PpcSubmittedAt ? formatDateValue(row.PpcSubmittedAt) : '—';
      if (key === 'CreatedAt') return row.CreatedAt ? formatDateValue(row.CreatedAt) : '—';
      if (key === 'UpdatedAt') return row.UpdatedAt ? formatDateValue(row.UpdatedAt) : '—';
      if (key === 'RaisedPersonName') return row.RaisedPersonName || row.RaisedPersonId || '—';
      if (key === 'FirstLevelInformedName') return row.FirstLevelInformedName || row.FirstLevelInformedId || '—';
      if (key === 'ResponsibleSectionHeadName') {
        return resolveMultiIds(row.ResponsibleSectionHeadId, row.ResponsibleSectionHeadName);
      }
      if (key === 'ResponsibleSection') {
        return resolveMultiIds(row.ResponsibleSection, row.ResponsibleSection);
      }
      if (key === 'FormAttachments') {
        if (Array.isArray(row.FormAttachments) && row.FormAttachments.length > 0) {
          return `${row.FormAttachments.length} file${row.FormAttachments.length > 1 ? 's' : ''}`;
        }
        return '—';
      }
      if (key === 'TaskCompletionStatusByHandler') {
        const handlers = Array.isArray(row.HandlerStatuses) ? row.HandlerStatuses : [];
        if (handlers.length === 0) return row.TaskCompletionStatusByHandler || '—';
        const isDone = (s) => ['CLOSED', 'TERMINATED', 'TERMINATE'].includes(String(s || '').trim().toUpperCase());
        const doneCount = handlers.filter((h) => isDone(h.Status)).length;
        if (doneCount === handlers.length) {
          const allTerminated = handlers.every((h) =>
            String(h.Status || '').trim().toUpperCase().includes('TERMINAT')
          );
          return allTerminated ? 'Terminated' : 'Closed';
        }
        return 'In Progress';
      }
      if (key === 'HandlerSummary') {
        const handlers = Array.isArray(row.HandlerStatuses) ? row.HandlerStatuses : [];
        if (handlers.length === 0) return row.TaskCompletionStatusByHandler || '—';
        return handlers
          .map((h) => `${h.HandlerName || h.HandlerEmpId}: ${h.Status || 'Pending'}`)
          .join(' | ');
      }
      const val = row[key];
      return val !== null && val !== undefined && val !== '' ? String(val) : '—';
    },
    [resolveMultiIds]
  );

  const uniqueFilterValues = useMemo(() => {
    const map = {};
    columns.forEach((col) => {
      if (!col.filterable) return;
      const vals = new Set();
      rows.forEach((r) => {
        const d = getCellDisplay(r, col.key);
        if (d && d !== '—') vals.add(d);
      });
      map[col.key] = Array.from(vals).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      );
    });
    return map;
  }, [rows, columns, getCellDisplay]);

  const filteredData = useMemo(() => {
    let result = rows;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (row) =>
          columns.some((col) => getCellDisplay(row, col.key).toLowerCase().includes(q)) ||
          getCellDisplay(row, 'HandlerSummary').toLowerCase().includes(q)
      );
    }
    const activeFilterEntries = Object.entries(columnFilters).filter(
      ([, selected]) => selected && selected.length > 0
    );
    if (activeFilterEntries.length > 0) {
      result = result.filter((row) =>
        activeFilterEntries.every(([key, selected]) =>
          selected.includes(getCellDisplay(row, key))
        )
      );
    }
    if (sortConfig.key) {
      result = [...result].sort((a, b) => {
        const va = sortConfig.key === 'Id' ? a.Id : getCellDisplay(a, sortConfig.key);
        const vb = sortConfig.key === 'Id' ? b.Id : getCellDisplay(b, sortConfig.key);
        const numA = Number(va);
        const numB = Number(vb);
        let cmp;
        if (!Number.isNaN(numA) && !Number.isNaN(numB) && va !== '—' && vb !== '—') {
          cmp = numA - numB;
        } else {
          cmp = String(va).localeCompare(String(vb), undefined, {
            numeric: true,
            sensitivity: 'base',
          });
        }
        return sortConfig.direction === 'asc' ? cmp : -cmp;
      });
    }
    return result;
  }, [rows, columns, searchQuery, columnFilters, sortConfig, getCellDisplay]);

  const isAllRows = pageSize === 'ALL';
  const totalPages = isAllRows
    ? 1
    : Math.max(1, Math.ceil(filteredData.length / Number(pageSize)));
  const safePage = Math.min(page, totalPages);

  const paginatedRows = useMemo(() => {
    if (isAllRows) return filteredData;
    const size = Number(pageSize);
    const start = (safePage - 1) * size;
    return filteredData.slice(start, start + size);
  }, [filteredData, safePage, pageSize, isAllRows]);

  const goToPage = useCallback(
    (nextPage) => {
      const valid = Math.max(1, Math.min(totalPages, nextPage));
      setPage(valid);
      setPageInput(String(valid));
    },
    [totalPages]
  );

  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: 'default' };
    });
  };

  const handleReset = () => {
    setSearchQuery('');
    setColumnFilters({});
    setSortConfig({ key: null, direction: 'default' });
    setDateRange(getDefaultIssueDateRange());
    setTableHeight(null);
    setPage(1);
    setPageInput('1');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    Object.values(columnFilters).some((v) => v && v.length > 0);

  const handleExportExcel = () => {
    if (filteredData.length === 0) {
      setToast({ type: 'error', message: 'No matching rows to export.' });
      return;
    }

    const exportRows = filteredData.map((row) => {
      const record = {
        Id: row.Id ?? '',
        'S/No': row.SNo ?? '',
        'Issue No.': row.IssueNumber ?? '',
        'PPC Status': row.TaskCompletionStatusByPPC || 'Pending',
        'Raised By Status': row.TaskCompletionStatusByRaisedBy || 'Pending',
        'PPC Submission': row.SubmissionStatus || 'Pending',
        'Assign Mode': row.HandlerSequenceMode || 'Individual',
        'Handler Summary': getCellDisplay(row, 'HandlerSummary'),
      };
      columns.forEach((col) => {
        if (col.key === 'Id' || col.key === 'SNo' || col.key === 'IssueNumber') return;
        if (col.key === 'FormAttachments') {
          const files = Array.isArray(row.FormAttachments) ? row.FormAttachments : [];
          record[col.label] = files.length > 0 ? files.map((f) => f.FileName).join(', ') : '';
        } else {
          const val = getCellDisplay(row, col.key);
          record[col.label] = val === '—' ? '' : val;
        }
      });
      return record;
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const colKeys = Object.keys(exportRows[0] || {});
    worksheet['!cols'] = colKeys.map((k) => {
      const maxLen = Math.min(
        48,
        Math.max(
          k.length + 2,
          ...exportRows.slice(0, 100).map((r) => String(r[k] || '').length + 2)
        )
      );
      return { wch: maxLen };
    });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'MG Major Issues');
    const stamp = format(new Date(), 'yyyyMMdd-HHmm');
    XLSX.writeFile(workbook, `${exportFileName}-${stamp}.xlsx`);
    setToast({
      type: 'success',
      message: `Exported ${filteredData.length} record${filteredData.length === 1 ? '' : 's'} to Excel.`,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch('/api/issues/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: deleteTarget.Id,
          issueNumber: deleteTarget.IssueNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      setToast({
        type: 'success',
        message: `Issue ${deleteTarget.IssueNumber || deleteTarget.Id} deleted successfully.`,
      });
      setDeleteTarget(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setDeleting(false);
    }
  };

  const openDetails = (row) => {
    router.push(
      `/mg_major_issues/details?id=${encodeURIComponent(encryptId(row.Id))}&from=${encodeURIComponent(fromParam)}`
    );
  };

  const openEdit = (row) => {
    router.push(
      `/mg_major_issues/editissuedetails?id=${encodeURIComponent(encryptId(row.Id))}&from=${encodeURIComponent(fromParam)}&back=${encodeURIComponent(fromParam)}`
    );
  };

  const renderCellContent = (row, col) => {
    const val = getCellDisplay(row, col.key);
    if (col.key === 'IssueNumber') {
      return (
        <span className="font-semibold text-primary whitespace-nowrap">
          {val}
        </span>
      );
    }
    if (col.isStatus || col.key === 'SubmissionStatus' || col.key === 'TaskCompletionStatusByPPC' || col.key === 'TaskCompletionStatusByHandler' || col.key === 'TaskCompletionStatusByRaisedBy') {
      return val !== '—' ? <StatusPill status={val} size="xs" /> : <span className="text-muted-foreground">—</span>;
    }
    if (col.key === 'PriorityCategory') {
      if (val === '—') return <span className="text-muted-foreground">—</span>;
      const pLower = val.toLowerCase();
      const tone = pLower.includes('high') || pLower.includes('urgent') || pLower.includes('major') || pLower.includes('critical')
        ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
        : pLower.includes('med') || pLower.includes('minor')
        ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
        : 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300';
      return (
        <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide whitespace-nowrap ${tone}`}>
          {val}
        </span>
      );
    }
    if (col.key === 'TimeRaised') {
      const tip12 = formatIssueTime12Hour(row.TimeRaised);
      return (
        <span className="block whitespace-nowrap text-[11px] text-foreground" title={tip12}>
          {val}
        </span>
      );
    }
    if (col.key === 'FormAttachments') {
      const files = Array.isArray(row.FormAttachments) ? row.FormAttachments : [];
      if (files.length === 0) return <span className="text-muted-foreground">—</span>;
      return (
        <div className="flex flex-wrap items-center gap-1 max-w-[260px]">
          {files.map((file, i) => (
            <a
              key={file.Id || file.FilePath || i}
              href={file.FilePath}
              target="_blank"
              rel="noopener noreferrer"
              title={file.FileName || 'Open attachment'}
              className="inline-flex max-w-[170px] items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-primary transition hover:border-primary/50 hover:bg-primary/10"
            >
              <Paperclip className="size-2.5 shrink-0" />
              <span className="truncate">{file.FileName || 'Open file'}</span>
            </a>
          ))}
        </div>
      );
    }
    if (col.key === 'Description' || col.key === 'EffectsOn') {
      return (
        <span className="line-clamp-2 max-w-[260px] text-[11px] leading-snug text-foreground" title={val}>
          {val}
        </span>
      );
    }
    return (
      <span className="block truncate max-w-[200px] text-[11px] text-foreground" title={val}>
        {val}
      </span>
    );
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-2 overflow-hidden p-1 sm:p-2">
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium shadow-lg ${
            toast.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/90 dark:text-rose-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/90 dark:text-emerald-200'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="size-3.5 text-rose-600 dark:text-rose-400" />
          ) : (
            <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-sm rounded-xl border border-border bg-card p-4 shadow-2xl">
            <div className="mb-2 flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <div className="flex size-8 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-500/15">
                <Trash2 className="size-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Delete Issue</h3>
                <p className="text-[11px] text-muted-foreground">This action cannot be undone</p>
              </div>
            </div>
            <p className="mb-4 text-xs text-muted-foreground leading-relaxed">
              Delete{' '}
              <span className="font-semibold text-foreground">
                {deleteTarget.IssueNumber || `#${deleteTarget.Id}`}
              </span>
              ? All linked logs and attachments will be permanently deleted.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="h-7 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex h-7 items-center gap-1.5 rounded-md bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting && <Loader2 className="size-3.5 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 shadow-xs">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <h1 className="text-sm sm:text-base font-bold tracking-tight text-foreground truncate">
            {title}
          </h1>
          <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary tabular-nums">
            {filteredData.length} / {rows.length}
          </span>
          {subtitle && (
            <span className="hidden xl:inline-block text-[11px] text-muted-foreground truncate">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
          <div className="relative flex-1 min-w-[140px] sm:flex-none sm:w-48 md:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search issue, section, person..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
                setPageInput('1');
              }}
              className="h-7 w-full rounded-md border border-input bg-background pl-7 pr-2.5 text-[11px] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </div>

          <DateRangePicker
            dateRange={dateRange}
            setDateRange={setDateRange}
            className="h-7 rounded-md px-2 text-[11px] border-input"
          />

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={loading || filteredData.length === 0}
            title="Export filtered records to Excel (.xlsx)"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-600/30 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
          >
            <FileSpreadsheet className="size-3.5" />
            <span className="hidden sm:inline">Excel</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              title="Reset filters & dates"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <RotateCcw className="size-3" />
              <span className="hidden md:inline">Reset</span>
            </button>
          )}
        </div>
      </div>

      {tabs.length > 0 && (
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto rounded-lg border border-border bg-card px-2 py-1 shadow-xs">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPage(1);
                  setPageInput('1');
                  if (onTabChange) onTabChange(tab.id);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {Icon && <Icon className="size-3" />}
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0 text-[9px] tabular-nums ${
                      isActive
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div
        ref={tableContainerRef}
        style={tableHeight ? { height: `${tableHeight}px`, flex: 'none' } : undefined}
        className={`flex min-h-0 flex-col rounded-lg border border-border bg-card shadow-xs overflow-hidden ${
          tableHeight ? '' : 'flex-1'
        }`}
      >
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium shadow-md">
                <Loader2 className="size-3.5 animate-spin text-primary" />
                <span>Loading records...</span>
              </div>
            </div>
          )}

          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-30 bg-primary text-primary-foreground shadow-xs">
              <tr>
                <th className={`sticky left-0 z-40 border-r border-primary-foreground/20 bg-primary px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground whitespace-nowrap ${showEditAction ? 'w-[86px]' : 'w-[64px]'}`}>
                  ACTION
                </th>
                <th className="border-r border-primary-foreground/20 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground whitespace-nowrap">
                  PPC
                </th>
                <th className="border-r border-primary-foreground/20 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground whitespace-nowrap">
                  HANDLER
                </th>
                {columns.map((col) => {
                  const isSorted = sortConfig.key === col.key;
                  const filterOptions = uniqueFilterValues[col.key] || [];
                  const selectedFilters = columnFilters[col.key] || [];
                  return (
                    <th
                      key={col.key}
                      style={col.minWidth ? { minWidth: col.minWidth } : undefined}
                      className="border-r border-primary-foreground/20 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground whitespace-nowrap last:border-r-0"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => col.sortable && handleSort(col.key)}
                          className={`inline-flex items-center gap-1 text-left ${
                            col.sortable ? 'hover:opacity-80 cursor-pointer' : 'cursor-default'
                          }`}
                        >
                          <span>{col.label}</span>
                          {col.sortable && (
                            <span className="inline-flex">
                              {isSorted ? (
                                sortConfig.direction === 'asc' ? (
                                  <ArrowUp className="size-2.5 text-primary-foreground" />
                                ) : (
                                  <ArrowDown className="size-2.5 text-primary-foreground" />
                                )
                              ) : (
                                <ArrowUpDown className="size-2.5 opacity-60" />
                              )}
                            </span>
                          )}
                        </button>
                        {col.filterable && filterOptions.length > 0 && (
                          <MultiSelectFilter
                            title={col.label}
                            options={filterOptions}
                            selected={selectedFilters}
                            inverted
                            onChange={(vals) => {
                              setColumnFilters((prev) => ({ ...prev, [col.key]: vals }));
                              setPage(1);
                              setPageInput('1');
                            }}
                          />
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-border/70">
              {!loading && paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 3} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                      <Inbox className="size-8 opacity-30" />
                      <p className="text-xs font-medium text-foreground">{emptyTitle}</p>
                      <p className="text-[11px]">{emptyDescription}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row, idx) => (
                  <tr
                    key={row.Id}
                    className={`group transition-colors hover:bg-primary/5 ${
                      idx % 2 === 1 ? 'bg-muted/20' : 'bg-background'
                    }`}
                  >
                    <td className="sticky left-0 z-20 border-r border-border/60 bg-card px-2 py-1 group-hover:bg-muted/60">
                      <div className="flex items-center items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetails(row)}
                          title="View Details"
                          className="inline-flex size-6 items-center justify-center rounded-md border border-emerald-500/30 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-600 hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white"
                        >
                          <Eye className="size-3.5" />
                        </button>
                        {showEditAction && (!canEditRow || canEditRow(row)) && (
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            title="Edit Issue"
                            className="inline-flex size-6 items-center justify-center rounded-md border border-sky-500/30 bg-sky-50 text-sky-700 transition hover:bg-sky-600 hover:text-white dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-600 dark:hover:text-white"
                          >
                            <Pencil className="size-3" />
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            hidden
                            type="button"
                            onClick={() => setDeleteTarget(row)}
                            title="Delete Issue"
                            className="inline-flex size-6 items-center justify-center rounded-md border border-rose-500/30 bg-rose-50 text-rose-600 transition hover:bg-rose-600 hover:text-white dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-600 dark:hover:text-white"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </div>
                    </td>

                    <td className="border-r border-border/60 px-2 py-1 whitespace-nowrap">
                      <PpcStatusStepper row={row} />
                    </td>

                    <td className="border-r border-border/60 px-2 py-1 whitespace-nowrap">
                      <HandlerStatusCell row={row} allUsers={allUsers} />
                    </td>

                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className="border-r border-border/50 px-2 py-1 whitespace-nowrap align-middle last:border-r-0"
                      >
                        {renderCellContent(row, col)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div
          onMouseDown={startResize}
          onTouchStart={startResize}
          title="Drag to resize table height"
          className="flex h-2 shrink-0 cursor-row-resize items-center justify-center border-t border-border/60 bg-muted/40 transition-colors hover:bg-primary/15 touch-none"
        >
          <GripHorizontal className="size-3 text-muted-foreground/60" />
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-2.5 py-1.5 text-[11px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2.5">
            <span>
              Showing{' '}
              <span className="font-semibold text-foreground tabular-nums">
                {filteredData.length === 0
                  ? 0
                  : isAllRows
                  ? 1
                  : (safePage - 1) * Number(pageSize) + 1}
              </span>
              –
              <span className="font-semibold text-foreground tabular-nums">
                {isAllRows
                  ? filteredData.length
                  : Math.min(safePage * Number(pageSize), filteredData.length)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-foreground tabular-nums">
                {filteredData.length}
              </span>
            </span>
            <div className="flex items-center gap-1">
              <span>Rows:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  const val = e.target.value;
                  setPageSize(val === 'ALL' ? 'ALL' : Number(val));
                  setPage(1);
                  setPageInput('1');
                }}
                className="h-6 rounded border border-input bg-background px-1.5 text-[11px] font-medium text-foreground outline-none focus:border-primary cursor-pointer"
              >
                {[15, 20, 30, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
                <option value="ALL">All</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => goToPage(1)}
              disabled={safePage <= 1 || isAllRows}
              title="First Page"
              className="inline-flex size-6 items-center justify-center rounded border border-border bg-background hover:bg-muted disabled:opacity-40"
            >
              <ChevronsLeft className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => goToPage(safePage - 1)}
              disabled={safePage <= 1 || isAllRows}
              title="Previous Page"
              className="inline-flex size-6 items-center justify-center rounded border border-border bg-background hover:bg-muted disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <div className="flex items-center gap-1 px-1">
              <input
                type="number"
                min={1}
                max={totalPages}
                disabled={isAllRows}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const p = parseInt(pageInput, 10);
                    if (!Number.isNaN(p)) goToPage(p);
                    else setPageInput(String(safePage));
                  }
                }}
                onBlur={() => {
                  const p = parseInt(pageInput, 10);
                  if (!Number.isNaN(p)) goToPage(p);
                  else setPageInput(String(safePage));
                }}
                aria-label="Go to page"
                className="h-6 w-11 rounded border border-input bg-background text-center text-[11px] font-semibold text-foreground outline-none focus:border-primary disabled:opacity-50"
              />
              <span className="font-medium text-muted-foreground tabular-nums">
                / {totalPages}
              </span>
            </div>
            <button
              type="button"
              onClick={() => goToPage(safePage + 1)}
              disabled={safePage >= totalPages || isAllRows}
              title="Next Page"
              className="inline-flex size-6 items-center justify-center rounded border border-border bg-background hover:bg-muted disabled:opacity-40"
            >
              <ChevronRight className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => goToPage(totalPages)}
              disabled={safePage >= totalPages || isAllRows}
              title="Last Page"
              className="inline-flex size-6 items-center justify-center rounded border border-border bg-background hover:bg-muted disabled:opacity-40"
            >
              <ChevronsRight className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
