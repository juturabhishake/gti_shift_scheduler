'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  ClipboardList,
  Clock3,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Cell,
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { encryptId } from '@/lib/crypto';
import DateRangePicker from '@/components/ng_issues/DateRangePicker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';

const CATEGORY_COLORS = ['#3b82f6', '#22c55e', '#eab308', '#a855f7', '#ec4899', '#64748b'];
const STATUS_STYLES = {
  Closed: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  'In Progress': 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  Pending: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  Overdue: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

function localDateString(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function parseLocalDate(value) {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function currentMonthFilters() {
  const today = new Date();
  return {
    fromDate: localDateString(new Date(today.getFullYear(), today.getMonth(), 1)),
    toDate: localDateString(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
    department: '',
    category: '',
    priority: '',
    status: '',
  };
}

function formatDate(value) {
  if (!value) return '—';
  const dateValue = String(value).split('T')[0];
  const parts = dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? dateValue
    : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatMonth(value) {
  const label = String(value).trim();
  const isoMonth = label.match(/^(\d{4})-(\d{2})$/);
  if (isoMonth) {
    const date = new Date(Number(isoMonth[1]), Number(isoMonth[2]) - 1, 1);
    if (Number.isNaN(date.getTime())) return label;
    return date.toLocaleDateString('en-GB', {
      month: 'short',
      year: '2-digit',
    });
  }
  const legacyMonth = label.match(/^([A-Za-z]{3})-(\d{2}|\d{4})$/);
  if (!legacyMonth) return label;
  const date = new Date(`${legacyMonth[1]} 1, ${legacyMonth[2].length === 2 ? `20${legacyMonth[2]}` : legacyMonth[2]}`);
  if (Number.isNaN(date.getTime())) return label;
  return date.toLocaleDateString('en-GB', {
    month: 'short',
    year: '2-digit',
  });
}

function percent(value, total) {
  return total ? `${((value / total) * 100).toFixed(1)}%` : '0%';
}

function getDashboardData(rows) {
  const summary = rows.find((row) => row.Section === 'SUMMARY');
  const statusRows = rows.filter((row) => row.Section === 'STATUS');
  const trend = rows
    .filter((row) => row.Section === 'TREND')
    .map((row) => ({
      month: formatMonth(row.Label),
      Created: row.Value || 0,
      Closed: row.SecondaryValue || 0,
    }));
  const categories = rows
    .filter((row) => row.Section === 'CATEGORY')
    .map((row, index) => ({
      name: row.Label,
      value: row.Value || 0,
      color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
    }))
    .sort((a, b) => b.value - a.value);

  return {
    total: summary?.Value || 0,
    statuses: Object.fromEntries(statusRows.map((row) => [row.Label, row.Value || 0])),
    trend,
    categories,
    departments: rows.filter((row) => row.Section === 'FILTER_DEPARTMENT').map((row) => row.Label),
    categoryOptions: rows.filter((row) => row.Section === 'FILTER_CATEGORY').map((row) => row.Label),
    priorities: rows.filter((row) => row.Section === 'FILTER_PRIORITY').map((row) => row.Label),
    statusOptions: rows.filter((row) => row.Section === 'FILTER_STATUS').map((row) => row.Label),
    issues: rows.filter((row) => row.Section === 'ISSUE'),
  };
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-xl backdrop-blur">
      <p className="mb-1.5 font-semibold">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-5 py-0.5">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <span className="font-semibold tabular-nums">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

function FilterCombobox({ label, value, options, onChange, allLabel }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selected = options.find((option) => option === value);
  const query = search.trim().toLowerCase();
  const showAllOption = !query || allLabel.toLowerCase().includes(query);
  const filteredOptions = query
    ? options.filter((option) => option.toLowerCase().includes(query))
    : options;

  return (
    <div className="block min-w-0 space-y-1.5">
      <span className="text-[11px] font-semibold text-muted-foreground">{label}</span>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) setSearch('');
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-label={label}
            aria-controls={listId}
            aria-expanded={open}
            className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-3 text-left text-xs font-medium text-foreground outline-none transition hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-0"
          >
            <span className={selected ? 'truncate' : 'truncate text-muted-foreground'}>
              {selected || allLabel}
            </span>
            <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] min-w-56 p-0"
        >
          <Command>
            <CommandInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Search ${label.toLowerCase()}…`}
              aria-label={`Search ${label.toLowerCase()}`}
              className="border-0 shadow-none outline-none ring-0 focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
              style={{ outline: 'none', boxShadow: 'none' }}
            />
            <CommandList id={listId} role="listbox" aria-label={`${label} options`}>
              {!filteredOptions.length && !showAllOption && (
                <CommandEmpty>No options found.</CommandEmpty>
              )}
              {showAllOption && (
                <CommandItem
                  role="option"
                  aria-selected={!value}
                  tabIndex={0}
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                    setSearch('');
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onChange('');
                      setOpen(false);
                      setSearch('');
                    }
                  }}
                  className="cursor-pointer"
                >
                  <Check className={`size-4 ${value ? 'opacity-0' : 'opacity-100'}`} />
                  {allLabel}
                </CommandItem>
              )}
              {filteredOptions.map((option) => (
                <CommandItem
                  key={option}
                  role="option"
                  aria-selected={option === value}
                  tabIndex={0}
                  onClick={() => {
                    onChange(option);
                    setOpen(false);
                    setSearch('');
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onChange(option);
                      setOpen(false);
                      setSearch('');
                    }
                  }}
                  className="cursor-pointer"
                >
                  <Check className={`size-4 ${option === value ? 'opacity-100' : 'opacity-0'}`} />
                  {option}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-semibold ${STATUS_STYLES[status] || 'border-border bg-muted text-muted-foreground'}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {status || 'Unknown'}
    </span>
  );
}

function KpiCard({ label, value, total, icon: Icon, tone, index }) {
  return (
    <article
      style={{ animationDelay: `${index * 70}ms` }}
      className={`dashboard-kpi-card group relative overflow-hidden rounded-2xl border border-border/70 bg-card/80 p-3 shadow-sm backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 ${tone}`}
    >
      <div className="absolute -right-7 -top-8 size-24 rounded-full bg-current opacity-[0.04] transition duration-500 group-hover:scale-150" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums">{value.toLocaleString()}</p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            {label === 'Total Issues' ? 'In selected date range' : `${percent(value, total)} of total issues`}
          </p>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/10 transition duration-300 group-hover:scale-110 group-hover:rotate-3">
          <Icon className="size-5 text-current" />
        </span>
      </div>
    </article>
  );
}

export default function IssueSummaryDashboard() {
  const [filters, setFilters] = useState(currentMonthFilters);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const pickerDateRange = useMemo(() => ({
    from: parseLocalDate(filters.fromDate),
    to: parseLocalDate(filters.toDate),
  }), [filters.fromDate, filters.toDate]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadReport() {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });
      if (!filters.toDate && filters.fromDate) params.set('toDate', filters.fromDate);

      try {
        const response = await fetch(`/api/dashboard/issues?${params.toString()}`, {
          signal: controller.signal,
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
        setReport(getDashboardData(Array.isArray(payload.rows) ? payload.rows : []));
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setError(requestError.message || 'Unable to load issue summary.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadReport();
    return () => controller.abort();
  }, [filters, refreshKey]);

  const total = report?.total || 0;
  const kpis = useMemo(() => {
    const statusCounts = report?.statuses || {};
    return [
      { label: 'Total Issues', value: total, icon: ClipboardList, tone: 'text-blue-600 dark:text-blue-300' },
      { label: 'Closed', value: statusCounts.Closed || 0, icon: CheckCircle2, tone: 'text-emerald-600 dark:text-emerald-300' },
      { label: 'In Progress', value: statusCounts['In Progress'] || 0, icon: Activity, tone: 'text-sky-600 dark:text-sky-300' },
      { label: 'Pending', value: statusCounts.Pending || 0, icon: Clock3, tone: 'text-amber-600 dark:text-amber-300' },
      { label: 'Overdue', value: statusCounts.Overdue || 0, icon: ShieldAlert, tone: 'text-rose-600 dark:text-rose-300' },
    ];
  }, [report, total]);

  const categories = useMemo(() => {
    const source = report?.categories || [];
    if (source.length <= 6) return source;
    const visible = source.slice(0, 5);
    const others = source.slice(5).reduce((sum, item) => sum + item.value, 0);
    return [...visible, { name: 'Others', value: others, color: CATEGORY_COLORS[5] }];
  }, [report]);
  const displayIssues = report?.issues?.slice(0, 10) || [];

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function resetFilters() {
    setFilters(currentMonthFilters());
  }

  function updateDateRange(range) {
    if (!range?.from) {
      const defaults = currentMonthFilters();
      setFilters((current) => ({
        ...current,
        fromDate: defaults.fromDate,
        toDate: defaults.toDate,
      }));
      return;
    }

    setFilters((current) => ({
      ...current,
      fromDate: localDateString(range.from),
      toDate: range.to ? localDateString(range.to) : '',
    }));
  }

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-3 p-2 print:p-2">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <ClipboardList className="size-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Issue Summary Report</h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-primary/15 bg-primary/5 px-2 py-0.5 text-[10px] font-semibold text-primary">
                <Sparkles className="size-3" /> Live overview
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Track issue volume, progress, and overdue work across your departments.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            disabled={loading}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card/80 px-3 text-xs font-semibold transition hover:border-primary/30 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
          hidden
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card/80 px-3 text-xs font-semibold transition hover:border-primary/30 hover:bg-accent"
          >
            <Printer className="size-3.5" /> Print
          </button>
        </div>
      </header>

      <section className="rounded-2xl border border-border/70 bg-card/75 p-2 shadow-sm backdrop-blur-xl transition-shadow duration-300 hover:shadow-md sm:p-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <div className="block min-w-0 space-y-1.5 lg:col-span-2">
            <span className="text-[11px] font-semibold text-muted-foreground">Date Range</span>
            <DateRangePicker
              dateRange={pickerDateRange}
              setDateRange={updateDateRange}
              className="w-full justify-start"
            />
          </div>

          <FilterCombobox
            label="Department"
            value={filters.department}
            options={report?.departments || []}
            onChange={(value) => updateFilter('department', value)}
            allLabel="All departments"
          />
          <FilterCombobox
            label="Category"
            value={filters.category}
            options={report?.categoryOptions || []}
            onChange={(value) => updateFilter('category', value)}
            allLabel="All categories"
          />
          <FilterCombobox
            label="Priority"
            value={filters.priority}
            options={report?.priorities || []}
            onChange={(value) => updateFilter('priority', value)}
            allLabel="All priorities"
          />
          <FilterCombobox
            label="Status"
            value={filters.status}
            options={report?.statusOptions || []}
            onChange={(value) => updateFilter('status', value)}
            allLabel="All statuses"
          />
        </div>
        <div hidden className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
          <p className="text-[10px] text-muted-foreground">
            Showing issues raised between <span className="font-semibold text-foreground">{formatDate(filters.fromDate)}</span> and <span className="font-semibold text-foreground">{formatDate(filters.toDate || filters.fromDate)}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              Reset filters
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer font-semibold hover:underline">Dismiss</button>
        </div>
      )}

      {loading && !report ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-2xl border border-border/70 bg-card/70" />
          ))}
        </div>
      ) : (
        <>
          <section aria-label="Issue summary" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {kpis.map((stat, index) => (
              <KpiCard key={stat.label} {...stat} total={total} index={index} />
            ))}
          </section>

          <section className="grid grid-cols-1 gap-3 xl:grid-cols-[1.25fr_0.75fr]">
            <article className="dashboard-chart-panel rounded-2xl border border-border/70 bg-card/80 p-3 shadow-sm backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold">Issue Trend</h2>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Six months ending {formatDate(filters.toDate || filters.fromDate)}
                  </p>
                </div>
                <span className="rounded-lg bg-primary/8 px-2.5 py-1 text-[10px] font-semibold text-primary">6 month view</span>
              </div>
              <div className="h-60 w-full sm:h-64">
                {report?.trend?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={report.trend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} tickLine={false} axisLine={false} width={34} />
                      <Tooltip content={<ChartTooltip />} />
                      <Line type="monotone" dataKey="Created" stroke="var(--chart-1)" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 2 }} activeDot={{ r: 5 }} animationDuration={850} />
                      <Line type="monotone" dataKey="Closed" stroke="var(--chart-3)" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 2 }} activeDot={{ r: 5 }} animationDuration={1000} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : <div className="grid h-full place-items-center text-xs text-muted-foreground">No trend data available.</div>}
              </div>
              <div className="mt-1 flex justify-center gap-5 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-1" />Created</span>
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-3" />Closed</span>
              </div>
            </article>

            <article className="dashboard-chart-panel rounded-2xl border border-border/70 bg-card/80 p-3 shadow-sm backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:p-4">
              <div className="mb-3">
                <h2 className="text-sm font-bold">Issues by Category</h2>
                <p className="mt-1 text-[11px] text-muted-foreground">Distribution for the selected report</p>
              </div>
              {categories.length ? (
                <div className="flex min-h-[230px] flex-col items-center gap-3 sm:flex-row sm:justify-between">
                  <div className="relative size-48 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={categories} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={3} stroke="none" animationDuration={900}>
                          {categories.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                        </Pie>
                        <Tooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-bold tabular-nums">{total.toLocaleString()}</span>
                      <span className="text-[10px] text-muted-foreground">Issues</span>
                    </div>
                  </div>
                  <ul className="w-full space-y-2 sm:min-w-0 sm:flex-1">
                    {categories.map((entry) => (
                      <li key={entry.name} className="flex items-center gap-2 text-[11px]">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground" title={entry.name}>{entry.name}</span>
                        <span className="font-semibold tabular-nums">{entry.value.toLocaleString()}</span>
                        <span className="w-10 text-right text-[10px] text-muted-foreground">{percent(entry.value, total)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="grid min-h-[230px] place-items-center text-xs text-muted-foreground">No category data available.</div>
              )}
            </article>
          </section>

          <section className="dashboard-issue-list overflow-hidden rounded-2xl border border-border/70 bg-card/80 shadow-sm backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-3 py-3 sm:px-4">
              <div>
                <h2 className="text-sm font-bold">Issue Details <span className="ml-1 text-muted-foreground">({total.toLocaleString()})</span></h2>
                <p className="mt-1 text-[11px] text-muted-foreground">Latest {Math.min(10, report?.issues?.length || 0)} issues in this report</p>
              </div>
              <Link href="/ng_major_issues/view" className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary transition hover:gap-2">
                View all issues <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[980px] text-left">
                <thead className="bg-muted/45 text-[10px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Issue No.</th>
                    <th className="px-3 py-2.5 font-semibold">Title</th>
                    <th className="px-3 py-2.5 font-semibold">Department</th>
                    <th className="px-3 py-2.5 font-semibold">Category</th>
                    <th className="px-3 py-2.5 font-semibold">Priority</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold">Assigned To</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Open Days</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {displayIssues.map((issue) => (
                    <tr key={issue.IssueId} className="group transition-colors hover:bg-primary/[0.035]">
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <Link href={`/ng_major_issues/details?id=${encryptId(issue.IssueId)}&from=dashboard`} className="text-xs font-semibold text-primary hover:underline">
                          {issue.IssueNumber}
                        </Link>
                        <div className="mt-0.5 text-[10px] text-muted-foreground">{formatDate(issue.RaisedDate)}</div>
                      </td>
                      <td className="max-w-64 px-3 py-2.5">
                        <p className="truncate text-xs font-medium" title={issue.Title}>{issue.Title || '—'}</p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">{issue.Department || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">{issue.Category || '—'}</td>
                      <td className="px-3 py-2.5">
                        <span className={`text-xs font-semibold ${issue.Priority?.toLowerCase() === 'high' || issue.Priority?.toLowerCase() === 'critical' ? 'text-rose-600 dark:text-rose-300' : issue.Priority?.toLowerCase() === 'medium' ? 'text-amber-600 dark:text-amber-300' : 'text-muted-foreground'}`}>
                          {issue.Priority || '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5"><StatusBadge status={issue.Status} /></td>
                      <td className="max-w-44 truncate px-3 py-2.5 text-xs text-muted-foreground" title={issue.AssignedTo}>{issue.AssignedTo || '—'}</td>
                      <td className="px-3 py-2.5 text-right text-xs font-semibold tabular-nums">{issue.OpenDays ?? '—'}</td>
                    </tr>
                  ))}
                  {!loading && !displayIssues.length && (
                    <tr><td colSpan={8} className="px-4 py-12 text-center text-xs text-muted-foreground">No issues found for these filters.</td></tr>
                  )}
                  {loading && (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-xs text-muted-foreground">Updating report…</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 p-3 lg:hidden">
              {displayIssues.map((issue) => (
                <article key={issue.IssueId} className="rounded-xl border border-border/70 bg-background/70 p-3 transition hover:border-primary/30 hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/ng_major_issues/details?id=${encryptId(issue.IssueId)}&from=dashboard`} className="text-xs font-bold text-primary hover:underline">
                        {issue.IssueNumber}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-xs font-medium">{issue.Title || '—'}</p>
                    </div>
                    <StatusBadge status={issue.Status} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border/60 pt-3 text-[10px]">
                    <p className="truncate text-muted-foreground"><span className="font-semibold text-foreground">Department:</span> {issue.Department || '—'}</p>
                    <p className="truncate text-muted-foreground"><span className="font-semibold text-foreground">Category:</span> {issue.Category || '—'}</p>
                    <p className="truncate text-muted-foreground"><span className="font-semibold text-foreground">Assigned:</span> {issue.AssignedTo || '—'}</p>
                    <p className="text-muted-foreground"><span className="font-semibold text-foreground">Open days:</span> {issue.OpenDays ?? '—'}</p>
                  </div>
                </article>
              ))}
              {!loading && !displayIssues.length && (
                <p className="py-8 text-center text-xs text-muted-foreground">No issues found for these filters.</p>
              )}
              {loading && <p className="py-6 text-center text-xs text-muted-foreground">Updating report…</p>}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
