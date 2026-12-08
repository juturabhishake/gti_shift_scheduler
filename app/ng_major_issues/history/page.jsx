'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  ExternalLink,
  User,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  ClipboardList,
  UserCheck,
  ShieldCheck,
  Loader2,
  Eye,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { useIssues } from '@/app/ng_major_issues/context/IssuesContext';
import StatusPill from '@/components/ng_issues/StatusPill';
import HandlerStatusCell from '@/components/ng_issues/HandlerStatusCell';
import MultiSelectFilter from '@/components/ng_issues/MultiSelectFilter';
import DateRangePicker from '@/components/ng_issues/DateRangePicker';
import { cn } from '@/lib/utils';
import { useAccessCheck } from "@/lib/useAccessCheck";
import { useAdminAccessCheck } from "@/lib/checkAdmin";
import { encryptId } from "@/lib/crypto";
import { getStoredAuth } from "@/lib/auth";
import { formatIssueTime } from '@/lib/formatIssueTime';
import { endOfMonth, format, startOfMonth } from 'date-fns';

const COLUMNS = [
  { key: 'Id', label: 'ID', group: 'Audit' },
  { key: 'SNo', label: 'S/No', group: 'Audit' },
  { key: 'IssueNumber', label: 'Issue Number', group: 'Issue Details' },
  { key: 'DateRaised', label: 'Date Raised', group: 'Issue Details' },
  { key: 'TimeRaised', label: 'Raised Time', group: 'Issue Details' },
  { key: 'RaisedSection', label: 'Raised Section', group: 'Issue Details' },
  { key: 'SubSection', label: 'Sub Section', group: 'Issue Details' },
  { key: 'RaisedPersonId', label: 'Raised Person ID', group: 'Issue Details' },
  { key: 'RaisedPersonName', label: 'Raised Person', group: 'Issue Details' },
  { key: 'TypeOfRequest', label: 'Type of Request', group: 'Issue Details' },
  { key: 'Description', label: 'Description', group: 'Issue Details' },
  { key: 'EffectsOn', label: 'Effects On', group: 'Issue Details' },
  { key: 'ResponsibleSection', label: 'Responsible Section', group: 'Issue Details' },
  { key: 'FirstLevelInformedId', label: 'First Level Informed ID', group: 'Issue Details' },
  { key: 'FirstLevelInformedName', label: 'First Level Informed', group: 'Issue Details' },
  { key: 'ResponsibleSectionHeadId', label: 'Responsible Section Head ID', group: 'Issue Details' },
  { key: 'ResponsibleSectionHeadName', label: 'Responsible Section Head', group: 'Issue Details' },
  { key: 'PriorityCategory', label: 'Priority Category', group: 'PPC Review' },
  { key: 'ExpectedTargetDate', label: 'Expected Target Date', group: 'PPC Review' },
  { key: 'SubmissionStatus', label: 'Submission Status', group: 'PPC Review', isStatus: true },
  { key: 'PpcSubmittedAt', label: 'PPC Submitted At', group: 'PPC Review' },
  { key: 'HandlerGivenTarget', label: 'Handler Given Target', group: 'Handler' },
  { key: 'ActualTaskCompletionDate', label: 'Actual Completion Date', group: 'Handler' },
  { key: 'TaskCompletionStatusByHandler', label: 'Status By Handler', group: 'Handler', isStatus: true },
  { key: 'TaskCompletionStatusByPPC', label: 'Status By PPC', group: 'Handler', isStatus: true },
  { key: 'TaskCompletionPeriod', label: 'Completion Period', group: 'Handler' },
  { key: 'CreatedBy', label: 'Created By', group: 'Audit' },
  { key: 'CreatedAt', label: 'Created At', group: 'Audit' },
  { key: 'UpdatedBy', label: 'Updated By', group: 'Audit' },
  { key: 'UpdatedAt', label: 'Updated At', group: 'Audit' },
  { key: 'FormAttachments', label: 'Attachments', group: 'Issue Details', isAttachment: true },
];

function formatDate(val) {
  if (!val) return '—';
  return String(val).split('T')[0];
}

function formatDateTime(val) {
  if (!val) return '—';
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? String(val) : parsed.toLocaleString();
}

function cellValue(col, row) {
  const v = row[col.key];
  if (v === null || v === undefined || v === '') return '—';
  if (col.key === 'TimeRaised') return formatIssueTime(v);
  if (col.key.endsWith('At')) return formatDateTime(v);
  if (col.key.toLowerCase().includes('date') || col.key === 'HandlerGivenTarget') return formatDate(v);
  return String(v);
}

function sqlBit(value) {
  return value === true || value === 1 || value === '1';
}

function getCurrentMonthRange() {
  const today = new Date();
  return { from: startOfMonth(today), to: endOfMonth(today) };
}

export default function HistoryPage() {
  const router = useRouter();
  const { currentUser, allUsers } = useIssues();
  const PAGE_ID_FOR_THIS_FORM = 2035;
  
  const {
    isLoading: isAccessLoading,
    hasAccess,
  } = useAccessCheck(PAGE_ID_FOR_THIS_FORM);
  const { hasAccess: isAdmin } = useAdminAccessCheck(PAGE_ID_FOR_THIS_FORM);

  const storedAuth = typeof window !== 'undefined' ? getStoredAuth() : null;
  const currentRole = String(currentUser?.role || currentUser?.Position || storedAuth?.role || '').trim().toUpperCase();
  const isPPC = currentRole === 'PPC';
  const currentEmpId = currentUser?.EmployeeId || storedAuth?.employeeId || '';

  const [records, setRecords] = useState([]);
  const [ppcQueueRecords, setPpcQueueRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [activeTab, setActiveTab] = useState(isPPC ? 'ppc' : 'all');

  const [globalSearch, setGlobalSearch] = useState('');
  const [dateRange, setDateRange] = useState(getCurrentMonthRange);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'default' });
  const [columnFilters, setColumnFilters] = useState({});

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [pageSize, setPageSize] = useState(15);
  const [tableHeight, setTableHeight] = useState(560);
  const isResizingRef = React.useRef(false);
  const startYRef = React.useRef(0);
  const startHeightRef = React.useRef(560);
  const handleResizeStart = (e) => {
    e.preventDefault();
    isResizingRef.current = true;
    startYRef.current = e.clientY || (e.touches && e.touches[0]?.clientY) || 0;
    startHeightRef.current = tableHeight;

    const handlePointerMove = (moveEvent) => {
      if (!isResizingRef.current) return;
      const currentY = moveEvent.clientY || (moveEvent.touches && moveEvent.touches[0]?.clientY) || 0;
      const diff = currentY - startYRef.current;
      const newHeight = Math.max(320, Math.min(1400, startHeightRef.current + diff));
      setTableHeight(newHeight);
    };

    const handlePointerUp = () => {
      isResizingRef.current = false;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('touchmove', handlePointerMove);
      window.removeEventListener('touchend', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('touchmove', handlePointerMove);
    window.addEventListener('touchend', handlePointerUp);
  };

  useEffect(() => {
    if (!currentEmpId) {
      return;
    }

    let cancelled = false;

    async function fetchHistory() {
      setLoading(true);
      setError(null);
      try {
        const viewType = isPPC || isAdmin ? 'ALL' : 'HISTORY';
        const buildUrl = (requestedViewType) => {
          const params = new URLSearchParams({
            viewType: requestedViewType,
            employeeId: currentEmpId,
          });
          if (dateRange?.from) params.set('fromDate', format(dateRange.from, 'yyyy-MM-dd'));
          if (dateRange?.to) params.set('toDate', format(dateRange.to, 'yyyy-MM-dd'));
          return `/api/issues/list?${params.toString()}`;
        };
        const requests = [fetch(buildUrl(viewType))];
        if (isPPC || isAdmin) requests.push(fetch(buildUrl('PPC')));
        const responses = await Promise.all(requests);
        for (const response of responses) {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
        }
        const [data, ppcData] = await Promise.all(responses.map((response) => response.json()));
        if (!cancelled) {
          setRecords(Array.isArray(data) ? data : []);
          setPpcQueueRecords(Array.isArray(ppcData) ? ppcData : []);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchHistory();

    return () => {
      cancelled = true;
    };
  }, [currentEmpId, isPPC, isAdmin, dateRange]);

  function handleSort(key) {
    setSortConfig((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      if (prev.direction === 'desc') return { key: null, direction: 'default' };
      return { key, direction: 'asc' };
    });
  }

  function handleColumnFilterChange(key, values) {
    setColumnFilters((prev) => ({
      ...prev,
      [key]: values,
    }));
    setCurrentPage(1);
    setPageInput('1');
  }

  function resetAllFilters() {
    setGlobalSearch('');
    setDateRange(getCurrentMonthRange());
    setColumnFilters({});
    setSortConfig({ key: null, direction: 'default' });
    setCurrentPage(1);
    setPageInput('1');
  }

  const [deletingId, setDeletingId] = useState(null);

  async function handleDeleteIssue(row) {
    if (!isAdmin) {
      toast.error('Only administrators can delete issues');
      return;
    }
    if (!window.confirm(`Are you sure you want to permanently delete Issue #${row.IssueNumber}? All related attachments, logs, and handler records will also be deleted.`)) {
      return;
    }

    setDeletingId(row.Id);
    try {
      const res = await fetch('/api/issues/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.Id, issueNumber: row.IssueNumber }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? 'Failed to delete issue');
      }

      toast.success(`Issue #${row.IssueNumber} deleted successfully`);
      setRecords((prev) => prev.filter((r) => r.Id !== row.Id));
      setPpcQueueRecords((prev) => prev.filter((r) => r.Id !== row.Id));
    } catch (err) {
      toast.error(err.message ?? 'Failed to delete issue');
    } finally {
      setDeletingId(null);
    }
  }

  const allInvolvedRecords = records;

  const raisedRecords = useMemo(() => {
    return records.filter((record) => sqlBit(record.IsRaisedByYou));
  }, [records]);

  const responsibleRecords = useMemo(() => {
    return records.filter((record) => sqlBit(record.IsResponsibleSectionHeadForYou));
  }, [records]);

  const ppcActiveRecords = useMemo(() => {
    return ppcQueueRecords;
  }, [ppcQueueRecords]);

  const tabFilteredRecords = useMemo(() => {
    if (activeTab === 'raised') return raisedRecords;
    if (activeTab === 'responsible') return responsibleRecords;
    if (activeTab === 'ppc') return ppcActiveRecords;
    return allInvolvedRecords;
  }, [activeTab, raisedRecords, responsibleRecords, ppcActiveRecords, allInvolvedRecords]);

  const filteredRecords = useMemo(() => {
    return tabFilteredRecords.filter((row) => {
      if (globalSearch.trim()) {
        const query = globalSearch.toLowerCase();
        const matchesGlobal = Object.values(row).some((val) =>
          val ? String(val).toLowerCase().includes(query) : false
        );
        if (!matchesGlobal) return false;
      }

      for (const [colKey, selectedValues] of Object.entries(columnFilters)) {
        if (!selectedValues || selectedValues.length === 0) continue;
        const val = row[colKey] ? String(row[colKey]) : '(Blank)';
        if (!selectedValues.includes(val)) return false;
      }

      return true;
    });
  }, [tabFilteredRecords, globalSearch, columnFilters]);

  const sortedRecords = useMemo(() => {
    if (!sortConfig.key || sortConfig.direction === 'default') {
      return filteredRecords;
    }
    const { key, direction } = sortConfig;
    return [...filteredRecords].sort((a, b) => {
      let valA = a[key] ?? '';
      let valB = b[key] ?? '';
      if (key.toLowerCase().includes('date')) {
        const dA = new Date(valA).getTime() || 0;
        const dB = new Date(valB).getTime() || 0;
        return direction === 'asc' ? dA - dB : dB - dA;
      }
      return direction === 'asc'
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });
  }, [filteredRecords, sortConfig]);

  const totalRecords = sortedRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRecords = sortedRecords.slice(startIndex, startIndex + pageSize);

  function handlePageJump(e) {
    if (e.key === 'Enter') {
      const p = parseInt(pageInput, 10);
      if (!isNaN(p) && p >= 1 && p <= totalPages) {
        setCurrentPage(p);
      } else {
        setPageInput(String(currentPage));
      }
    }
  }

  const uniqueColumnValues = useMemo(() => {
    const map = {};
    for (const col of COLUMNS) {
      if (col.isAttachment) continue;
      const set = new Set();
      tabFilteredRecords.forEach((r) => {
        const v = r[col.key];
        set.add(v ? String(v) : '(Blank)');
      });
      map[col.key] = Array.from(set).sort();
    }
    return map;
  }, [tabFilteredRecords]);

  if (!currentUser?.EmployeeId && !storedAuth?.employeeId) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[420px] rounded-2xl border border-border/80 bg-card/60 backdrop-blur-xl p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="size-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <User className="size-6" />
          </div>
          <h2 className="text-lg font-bold text-foreground">Logged-in User Required</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Please log in to your account to view your assigned and raised records.
          </p>
        </div>
      </div>
    );
  }

  const activeFiltersCount =
    (globalSearch ? 1 : 0) +
    (dateRange?.from || dateRange?.to ? 1 : 0) +
    Object.values(columnFilters).reduce((acc, curr) => acc + (curr?.length > 0 ? 1 : 0), 0);

  return (
    <div className="flex min-h-screen flex-col p-2 space-y-3 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            My Records & Queue
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Active tracking records for{' '}
            <span className="font-semibold text-foreground">{currentUser?.Username || storedAuth?.fullName || currentEmpId}</span> ({currentEmpId})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl border border-border/70 bg-card/60 px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-sm backdrop-blur">
            {loading ? 'Loading...' : `${totalRecords} records`}
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-border/70 bg-card/60 p-3 shadow-sm backdrop-blur-xl space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border/50 pb-2.5 scrollbar-none">
          <button
            type="button"
            onClick={() => {
              setActiveTab('all');
              setCurrentPage(1);
              setPageInput('1');
            }}
            className={cn(
              'flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'all'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <ClipboardList className="size-3.5" />
            <span>All</span>
            <span className={cn(
              'rounded-full px-1.5 py-0.2 text-[10px] font-bold',
              activeTab === 'all' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
            )}>
              {allInvolvedRecords.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('raised');
              setCurrentPage(1);
              setPageInput('1');
            }}
            className={cn(
              'flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'raised'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <UserCheck className="size-3.5" />
            <span>Raised by You</span>
            <span className={cn(
              'rounded-full px-1.5 py-0.2 text-[10px] font-bold',
              activeTab === 'raised' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
            )}>
              {raisedRecords.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('responsible');
              setCurrentPage(1);
              setPageInput('1');
            }}
            className={cn(
              'flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'responsible'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <ShieldCheck className="size-3.5" />
            <span>Responsible Section Head</span>
            <span className={cn(
              'rounded-full px-1.5 py-0.2 text-[10px] font-bold',
              activeTab === 'responsible' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
            )}>
              {responsibleRecords.length}
            </span>
          </button>

          {(isPPC || isAdmin) && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('ppc');
                setCurrentPage(1);
                setPageInput('1');
              }}
              className={cn(
                'flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
                activeTab === 'ppc'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              <ClipboardList className="size-3.5" />
              <span>PPC Queue</span>
              <span className={cn(
                'rounded-full px-1.5 py-0.2 text-[10px] font-bold',
                activeTab === 'ppc' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
              )}>
                {ppcActiveRecords.length}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2.5 flex-1 min-w-[240px] max-w-md">
            <div className="relative w-full">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search within tab..."
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  setCurrentPage(1);
                  setPageInput('1');
                }}
                className="h-9 w-full rounded-xl border border-border/80 bg-background/80 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground shadow-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <DateRangePicker
              dateRange={dateRange}
              setDateRange={(range) => {
                setDateRange(range);
                setCurrentPage(1);
                setPageInput('1');
              }}
            />

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-border/80 bg-card/60 px-3 text-xs font-semibold text-foreground hover:bg-accent transition-all shadow-sm cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span>Reset ({activeFiltersCount})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs font-medium text-destructive">
          Failed to load records: {error}
        </div>
      )}

      <div className="rounded-2xl border border-border/80 bg-card/70 shadow-md backdrop-blur-xl overflow-hidden flex flex-col">
        <div
          className="overflow-x-auto overflow-y-auto relative transition-[height] duration-75"
          style={{ height: `${tableHeight}px` }}
        >
          <table className="w-full border-collapse text-left text-xs text-foreground">
            <thead className="sticky top-0 z-30 bg-muted/95 backdrop-blur-md border-b border-border shadow-sm">
              <tr>
                <th className="border-r border-border/60 px-2 py-2 font-semibold text-muted-foreground text-center w-24 sticky left-0 z-40 bg-muted/95">
                  Actions
                </th>
                {COLUMNS.map((col) => {
                  const isSorted = sortConfig.key === col.key;
                  const filterOptions = uniqueColumnValues[col.key] || [];
                  const selectedVals = columnFilters[col.key] || [];

                  return (
                    <th
                      key={col.key}
                      className="border-r border-border/60 px-2 py-2 font-semibold text-foreground whitespace-nowrap min-w-[125px] text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          onClick={() => handleSort(col.key)}
                          className="flex items-center gap-1.5 cursor-pointer select-none hover:text-primary transition-colors"
                          title="Click to sort"
                        >
                          <span>{col.label}</span>
                          <span className="text-muted-foreground">
                            {isSorted && sortConfig.direction === 'asc' && <ArrowUp className="size-3.5 text-primary" />}
                            {isSorted && sortConfig.direction === 'desc' && <ArrowDown className="size-3.5 text-primary" />}
                            {(!isSorted || sortConfig.direction === 'default') && <ArrowUpDown className="size-3 text-muted-foreground/60" />}
                          </span>
                        </span>

                        {!col.isAttachment && (
                          <MultiSelectFilter
                            title={col.label}
                            options={filterOptions}
                            selected={selectedVals}
                            onChange={(vals) => handleColumnFilterChange(col.key, vals)}
                          />
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr>
                  <td
                    colSpan={COLUMNS.length + 1}
                    className="py-24 text-center"
                  >
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="size-10 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-foreground">Loading data, please wait...</p>
                        <p className="text-xs text-muted-foreground">Fetching records from server</p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={COLUMNS.length + 1}
                    className="py-16 text-center text-sm font-medium text-muted-foreground"
                  >
                    No records found in this category.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((row, idx) => (
                  <tr
                    key={row.Id ?? idx}
                    className="transition-colors hover:bg-muted/40 cursor-default group"
                  >
                    <td className="border-r border-border/60 px-2 py-1.5 text-center whitespace-nowrap sticky left-0 bg-card/90 backdrop-blur z-20 group-hover:bg-muted/60">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => router.push(`/ng_major_issues/details?id=${encryptId(row.Id)}&from=history`)}
                          className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-background/80 px-1.5 py-1 text-[10px] font-semibold text-foreground shadow-sm hover:border-primary hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="size-3" />
                          <span>View</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteIssue(row)}
                            disabled={deletingId === row.Id}
                            className="inline-flex items-center justify-center size-7 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Delete Issue (Admin Only)"
                          >
                            {deletingId === row.Id ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Trash2 className="size-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>

                    {COLUMNS.map((col) => (
                      <td
                        key={col.key}
                        className={cn(
                          'border-r border-border/60 px-2 py-1.5 whitespace-nowrap text-[11px] text-foreground/90',
                          col.key === 'Description' && 'max-w-[280px] truncate'
                        )}
                        title={col.key === 'Description' ? String(row[col.key] ?? '') : undefined}
                      >
                        {col.isAttachment ? (
                          Array.isArray(row.FormAttachments) && row.FormAttachments.length ? (
                            <div className="flex min-w-0 flex-col items-start gap-1">
                              {row.FormAttachments.map((file) => (
                                <a
                                  key={file.Id || file.FilePath}
                                  href={file.FilePath}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={file.FileName}
                                  className="inline-flex max-w-56 items-center gap-1 text-primary hover:underline"
                                >
                                  <ExternalLink className="size-3 shrink-0" />
                                  <span className="truncate">{file.FileName}</span>
                                </a>
                              ))}
                            </div>
                          ) : '—'
                        ) : col.key === 'TaskCompletionStatusByHandler' ? (
                          <HandlerStatusCell row={row} allUsers={allUsers} />
                        ) : col.isStatus ? (
                          <StatusPill status={row[col.key] || undefined} size="sm" />
                        ) : (
                          cellValue(col, row)
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div
          onPointerDown={handleResizeStart}
          onTouchStart={handleResizeStart}
          className="group relative flex h-3.5 w-full cursor-row-resize items-center justify-center bg-muted/40 hover:bg-primary/20 active:bg-primary/30 transition-colors border-y border-border/50 select-none touch-none"
          title="Drag up or down to adjust table height"
        >
          <div className="flex items-center gap-1">
            <div className="h-1 w-10 rounded-full bg-muted-foreground/30 group-hover:bg-primary/70 group-active:bg-primary transition-colors" />
            <div className="size-1 rounded-full bg-muted-foreground/30 group-hover:bg-primary/70 group-active:bg-primary transition-colors" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-card/90 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
                setPageInput('1');
              }}
              className="h-8 rounded-lg border border-border/80 bg-background px-2 text-xs text-foreground outline-none cursor-pointer"
            >
              {[10, 15, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>Page</span>
            <input
              type="text"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onKeyDown={handlePageJump}
              onBlur={() => setPageInput(String(currentPage))}
              className="h-8 w-12 rounded-lg border border-border/80 bg-background text-center text-xs text-foreground outline-none focus:border-primary"
            />
            <span>of {totalPages}</span>
            <span className="hidden sm:inline">({totalRecords} total)</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setCurrentPage(1);
                setPageInput('1');
              }}
              disabled={currentPage <= 1}
              className="flex size-8 items-center justify-center rounded-lg border border-border/80 bg-background text-foreground transition-colors hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="First Page"
            >
              <ChevronsLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = Math.max(1, currentPage - 1);
                setCurrentPage(next);
                setPageInput(String(next));
              }}
              disabled={currentPage <= 1}
              className="flex size-8 items-center justify-center rounded-lg border border-border/80 bg-background text-foreground transition-colors hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(totalPages, currentPage + 1);
                setCurrentPage(next);
                setPageInput(String(next));
              }}
              disabled={currentPage >= totalPages}
              className="flex size-8 items-center justify-center rounded-lg border border-border/80 bg-background text-foreground transition-colors hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Next Page"
            >
              <ChevronRight className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCurrentPage(totalPages);
                setPageInput(String(totalPages));
              }}
              disabled={currentPage >= totalPages}
              className="flex size-8 items-center justify-center rounded-lg border border-border/80 bg-background text-foreground transition-colors hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Last Page"
            >
              <ChevronsRight className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
