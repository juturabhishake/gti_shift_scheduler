'use client';

import { useState, useEffect, useCallback } from 'react';
import { format } from 'date-fns';
import { Loader2, AlertCircle } from 'lucide-react';
import { useIssues } from '@/app/mg_major_issues/context/IssuesContext';
import MgIssuesDataGrid, { getDefaultIssueDateRange } from '@/components/mg_issues/MgIssuesDataGrid';
import { useAccessCheck } from '@/lib/useAccessCheck';
import { useAdminAccessCheck } from '@/lib/checkAdmin';

const COLUMNS = [
  { key: 'IssueNumber', label: 'Issue No.', sortable: true, filterable: true, minWidth: '105px' },
  { key: 'DateRaised', label: 'Date Raised', sortable: true, filterable: true },
  { key: 'TimeRaised', label: 'Raised Time', sortable: true, filterable: true },
  { key: 'RaisedSection', label: 'Raised Sec', sortable: true, filterable: true },
  { key: 'SubSection', label: 'Sub Sec', sortable: true, filterable: true },
  { key: 'RaisedPersonName', label: 'Raised By', sortable: true, filterable: true },
  { key: 'TypeOfRequest', label: 'Request Type', sortable: true, filterable: true },
  { key: 'Description', label: 'Description', sortable: false, filterable: true, minWidth: '220px' },
  { key: 'EffectsOn', label: 'Effects On', sortable: false, filterable: true, minWidth: '150px' },
  { key: 'ResponsibleSection', label: 'Resp. Section', sortable: true, filterable: true },
  { key: 'FirstLevelInformedName', label: '1st Informed', sortable: true, filterable: true },
  { key: 'ResponsibleSectionHeadName', label: 'Resp. Head(s)', sortable: true, filterable: true },
  { key: 'PriorityCategory', label: 'Priority', sortable: true, filterable: true },
  { key: 'ExpectedTargetDate', label: 'Exp. Target', sortable: true, filterable: true },
  { key: 'SubmissionStatus', label: 'PPC Sub.', sortable: true, filterable: true, isStatus: true },
  { key: 'HandlerGivenTarget', label: 'Handler Target', sortable: true, filterable: true },
  { key: 'ActualTaskCompletionDate', label: 'Actual Comp.', sortable: true, filterable: true },
  { key: 'TaskCompletionStatusByHandler', label: 'Handler Status', sortable: true, filterable: true, isStatus: true },
  { key: 'TaskCompletionStatusByPPC', label: 'PPC Status', sortable: true, filterable: true, isStatus: true },
  { key: 'TaskCompletionStatusByRaisedBy', label: 'Raised By Status', sortable: true, filterable: true, isStatus: true },
  { key: 'HandlerSequenceMode', label: 'Assign Mode', sortable: true, filterable: true },
  { key: 'TaskCompletionPeriod', label: 'Comp. Period', sortable: true, filterable: true },
  { key: 'FormAttachments', label: 'Files', sortable: false, filterable: false },
  { key: 'CreatedBy', label: 'Created By', sortable: true, filterable: true },
  { key: 'UpdatedBy', label: 'Updated By', sortable: true, filterable: true },
];

export default function ViewPage() {
  const { allUsers } = useIssues();
  const PAGE_ID_FOR_THIS_FORM = 2036;
  const { isLoading: isAccessLoading, hasAccess } = useAccessCheck(PAGE_ID_FOR_THIS_FORM);
  const { hasAccess: isAdmin } = useAdminAccessCheck(PAGE_ID_FOR_THIS_FORM);

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dateRange, setDateRange] = useState(getDefaultIssueDateRange);

  const loadRecords = useCallback(async (range) => {
    const params = new URLSearchParams({
      viewType: 'ALL',
      employeeId: 'ALL',
    });
    if (range?.from) params.set('fromDate', format(range.from, 'yyyy-MM-dd'));
    if (range?.to) params.set('toDate', format(range.to, 'yyyy-MM-dd'));
    const res = await fetch(`/api/issues/list?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  }, []);

  const handleDateRangeChange = useCallback((nextRange) => {
    if (!nextRange?.from) return;
    setLoading(true);
    setDateRange(nextRange);
  }, []);

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await loadRecords(dateRange);
      setRecords(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [dateRange, loadRecords]);

  useEffect(() => {
    let cancelled = false;
    loadRecords(dateRange)
      .then((data) => {
        if (!cancelled) {
          setRecords(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dateRange, loadRecords]);

  if (isAccessLoading) {
    return (
      <div className="flex min-h-[60vh] flex-1 items-center justify-center p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-xs font-medium text-muted-foreground">Loading records...</p>
        </div>
      </div>
    );
  }

  if (!hasAccess) return null;

  if (error) {
    return (
      <div className="flex min-h-[40vh] flex-1 items-center justify-center p-6">
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="size-4 shrink-0" />
          <span>Failed to load issues: {error}</span>
        </div>
      </div>
    );
  }

  return (
    <MgIssuesDataGrid
      title="MG Major Issues — All Records"
      subtitle="Complete cross-departmental tracking registry"
      rows={records}
      columns={COLUMNS}
      allUsers={allUsers}
      loading={loading}
      isAdmin={isAdmin}
      fromParam="view"
      exportFileName="mg-major-issues-all"
      dateRange={dateRange}
      setDateRange={handleDateRangeChange}
      onRefresh={handleRefresh}
      emptyTitle="No issues found"
      emptyDescription="Try changing the date range or search query."
    />
  );
}
