'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { format } from 'date-fns';
import {
  ClipboardList,
  UserCheck,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Inbox,
} from 'lucide-react';
import { useIssues } from '@/app/mg_major_issues/context/IssuesContext';
import MgIssuesDataGrid, { getDefaultIssueDateRange } from '@/components/mg_issues/MgIssuesDataGrid';
import { useAccessCheck } from '@/lib/useAccessCheck';
import { useAdminAccessCheck } from '@/lib/checkAdmin';
import { getStoredAuth } from '@/lib/auth';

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
  { key: 'PpcSubmittedAt', label: 'PPC At', sortable: true, filterable: true },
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

function sqlBit(value) {
  return value === true || value === 1 || value === '1';
}

function isDoneTaskStatus(value) {
  const key = String(value || '').trim().toLowerCase();
  return key === 'closed' || key === 'terminated' || key === 'terminate';
}

function isIssueFullyDone(row) {
  const submissionKey = String(row?.SubmissionStatus || '').trim().toLowerCase();
  if (submissionKey === 'solved' || submissionKey === 'terminated' || submissionKey === 'rejected') return true;
  const assignedIds = String(row?.ResponsibleSectionHeadId || '')
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
  const handlers = Array.isArray(row?.HandlerStatuses) ? row.HandlerStatuses : [];
  const allHandlersDone = assignedIds.length > 0 && assignedIds.every((empKey) => {
    const match = handlers.find((item) => String(item.HandlerEmpId || '').trim().toUpperCase() === empKey);
    return isDoneTaskStatus(match?.Status);
  });
  return Boolean(allHandlersDone && isDoneTaskStatus(row?.TaskCompletionStatusByPPC) && isDoneTaskStatus(row?.TaskCompletionStatusByRaisedBy));
}

export default function HistoryPage() {
  const { currentUser, allUsers } = useIssues();
  const PAGE_ID_FOR_THIS_FORM = 2035;

  const { isLoading: isAccessLoading, hasAccess } = useAccessCheck(PAGE_ID_FOR_THIS_FORM);
  const { hasAccess: isAdmin } = useAdminAccessCheck(PAGE_ID_FOR_THIS_FORM);
  const { hasAccess: isFormAdmin } = useAdminAccessCheck(2034);

  const storedAuth = typeof window !== 'undefined' ? getStoredAuth() : null;
  const currentRole = String(currentUser?.role || currentUser?.Position || storedAuth?.role || '').trim().toUpperCase();
  const isPPC = currentRole === 'PPC';
  const currentEmpId = currentUser?.EmployeeId || storedAuth?.employeeId || '';

  const [records, setRecords] = useState([]);
  const [ppcQueueRecords, setPpcQueueRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState(isPPC ? 'ppc' : 'all');
  const [dateRange, setDateRange] = useState(getDefaultIssueDateRange);

  const loadHistory = useCallback(async (range) => {
    if (!currentEmpId) return { records: [], ppcRecords: [] };
    const viewType = isPPC || isAdmin ? 'ALL' : 'HISTORY';
    const buildUrl = (requestedViewType) => {
      const params = new URLSearchParams({
        viewType: requestedViewType,
        employeeId: currentEmpId,
      });
      if (range?.from) params.set('fromDate', format(range.from, 'yyyy-MM-dd'));
      if (range?.to) params.set('toDate', format(range.to, 'yyyy-MM-dd'));
      return `/api/issues/list?${params.toString()}`;
    };
    const requests = [fetch(buildUrl(viewType))];
    if (isPPC || isAdmin) requests.push(fetch(buildUrl('PPC')));
    const responses = await Promise.all(requests);
    for (const response of responses) {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    }
    const [data, ppcData] = await Promise.all(responses.map((response) => response.json()));
    return {
      records: Array.isArray(data) ? data : [],
      ppcRecords: Array.isArray(ppcData) ? ppcData : [],
    };
  }, [currentEmpId, isPPC, isAdmin]);

  const handleDateRangeChange = useCallback((nextRange) => {
    if (!nextRange?.from) return;
    setLoading(true);
    setDateRange(nextRange);
  }, []);

  const handleRefresh = useCallback(async () => {
    if (!currentEmpId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await loadHistory(dateRange);
      setRecords(result.records);
      setPpcQueueRecords(result.ppcRecords);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setHasLoadedOnce(true);
    }
  }, [currentEmpId, dateRange, loadHistory]);

  useEffect(() => {
    if (!currentEmpId) return;
    let cancelled = false;
    loadHistory(dateRange)
      .then((result) => {
        if (!cancelled) {
          setRecords(result.records);
          setPpcQueueRecords(result.ppcRecords);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setHasLoadedOnce(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currentEmpId, dateRange, loadHistory]);

  const raisedRecords = useMemo(
    () => records.filter((record) => sqlBit(record.IsRaisedByYou)),
    [records]
  );

  const responsibleRecords = useMemo(
    () => records.filter((record) => sqlBit(record.IsResponsibleSectionHeadForYou)),
    [records]
  );

  const tabs = useMemo(() => {
    const base = [
      { id: 'all', label: 'All Involved', icon: ClipboardList, count: records.length },
      { id: 'raised', label: 'Raised by You', icon: Inbox, count: raisedRecords.length },
      { id: 'responsible', label: 'Responsible Head', icon: UserCheck, count: responsibleRecords.length },
    ];
    if (isPPC || isAdmin) {
      base.push({ id: 'ppc', label: 'PPC Queue', icon: ShieldCheck, count: ppcQueueRecords.length });
    }
    return base;
  }, [records.length, raisedRecords.length, responsibleRecords.length, ppcQueueRecords.length, isPPC, isAdmin]);

  const activeRows = useMemo(() => {
    if (activeTab === 'raised') return raisedRecords;
    if (activeTab === 'responsible') return responsibleRecords;
    if (activeTab === 'ppc') return ppcQueueRecords;
    return records;
  }, [activeTab, raisedRecords, responsibleRecords, ppcQueueRecords, records]);

  const canEditRow = useCallback((row) => {
    if (isFormAdmin) return true;
    if (isIssueFullyDone(row)) return false;
    if (isPPC) return true;
    const empKey = String(currentEmpId || '').trim().toUpperCase();
    if (!empKey) return false;
    if (String(row?.RaisedPersonId || '').trim().toUpperCase() === empKey) return true;
    const assignedIds = String(row?.ResponsibleSectionHeadId || '')
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
    return assignedIds.includes(empKey);
  }, [isFormAdmin, isPPC, currentEmpId]);

  if (isAccessLoading || !currentEmpId || (!hasLoadedOnce && loading)) {
    return (
      <div className="flex min-h-[60vh] flex-1 items-center justify-center p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-xs font-medium text-muted-foreground">Loading your records...</p>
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
          <span>Failed to load records: {error}</span>
        </div>
      </div>
    );
  }

  const userDisplay = currentUser?.Name || currentUser?.EmpName || currentEmpId;

  return (
    <MgIssuesDataGrid
      title="MG Major Issues — History & Queue"
      subtitle={`Active tracking records for ${userDisplay}`}
      rows={activeRows}
      columns={COLUMNS}
      allUsers={allUsers}
      loading={loading}
      isAdmin={isAdmin}
      showEditAction
      canEditRow={canEditRow}
      fromParam="history"
      exportFileName={`mg-major-issues-${activeTab}`}
      dateRange={dateRange}
      setDateRange={handleDateRangeChange}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onRefresh={handleRefresh}
      emptyTitle="No matching history records"
      emptyDescription="Try switching tabs or adjusting the date filter."
    />
  );
}
