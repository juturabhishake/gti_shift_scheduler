'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Activity,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleX,
  ClipboardList,
  ExternalLink,
  History,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageSquareText,
  Paperclip,
  Pencil,
  PlusCircle,
  ShieldAlert,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { decryptId, encryptId } from '@/lib/crypto';
import { getStoredAuth } from '@/lib/auth';
import { useAccessCheck } from '@/lib/useAccessCheck';
import { useAdminAccessCheck } from '@/lib/checkAdmin';
import { useIssues } from '@/app/mg_major_issues/context/IssuesContext';
import AssignedHeadsCard from '@/components/mg_issues/AssignedHeadsCard';
import MultiSelectFilter from '@/components/mg_issues/MultiSelectFilter';
import {
  formatBadgeDateTime,
  getAttachmentStage,
  isImageAttachment,
  sortAttachmentsByStage,
} from '@/lib/issueAttachments';

const TABS = ['Overview', 'Assignments', 'Activity', 'Attachments', 'Images'];
const LOG_FILTERS = [
  { key: 'all', label: 'All Logs' },
  { key: 'activity', label: 'Activity' },
  { key: 'comments', label: 'Comments' },
];

function getReturnPath(value) {
  return value === 'history' ? '/mg_major_issues/history' : '/mg_major_issues/view';
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value).split('T')[0]
    : date.toLocaleDateString();
}

const HIDDEN_LOG_FIELDS = new Set([
  'responsible section head id',
  'responsiblesectionheadid',
  'updated at',
  'updatedat',
]);

function isHiddenLogField(field) {
  return HIDDEN_LOG_FIELDS.has(String(field || '').trim().toLowerCase());
}

function sanitizeFieldChangeComment(comment) {
  return String(comment || '')
    .split(/\r?\n/)
    .filter((line) => {
      const match = line.trim().match(/^([^:]+):/);
      return !(match && isHiddenLogField(match[1]));
    })
    .join('\n')
    .trim();
}

function isHiddenFieldChangeLog(log) {
  const type = String(log.LogType || '').toUpperCase();
  if (type !== 'FIELD_CHANGE') return false;
  if (isHiddenLogField(log.FieldName)) return true;
  if (!log.FieldName && log.Comment) {
    return sanitizeFieldChangeComment(log.Comment) === '';
  }
  return false;
}

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function formatFileSize(size) {
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DetailField({ label, value, wide = false, scrollable = false }) {
  return (
    <div className={`min-w-0 border-b border-border/60 py-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`mt-0.5 whitespace-pre-wrap break-words text-xs text-foreground ${scrollable ? 'max-h-36 overflow-y-auto overscroll-contain pr-1' : ''}`}>{value || '—'}</dd>
    </div>
  );
}

function EmptyState({ children }) {
  return <p className="px-3 py-6 text-center text-xs text-muted-foreground">{children}</p>;
}

function isCommentLog(log) {
  return String(log.LogType || '').toUpperCase() === 'COMMENT';
}

function IssueDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const encryptedId = searchParams.get('id') || '';
  const id = decryptId(encryptedId);
  const from = searchParams.get('from');
  const returnPath = getReturnPath(from);
  const detailsPageId = from === 'history' ? 2035 : 2036;
  const { isLoading: isAccessLoading, hasAccess } = useAccessCheck(detailsPageId);
  const { isLoading: isAdminLoading, hasAccess: isAdmin } = useAdminAccessCheck(2034);
  const { currentUser, allUsers } = useIssues();
  const storedAuth = typeof window !== 'undefined' ? getStoredAuth() : null;
  const currentEmpId = String(currentUser?.EmployeeId || storedAuth?.employeeId || '').trim();
  const currentRole = String(currentUser?.role || currentUser?.Position || storedAuth?.role || '').trim().toUpperCase();
  const isPPC = currentRole === 'PPC';
  const [record, setRecord] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [handlers, setHandlers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('Overview');
  const [logFilter, setLogFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const imageStripRef = useRef(null);

  useEffect(() => {
    if (isAccessLoading || !hasAccess) return;
    if (!id || !/^[1-9]\d*$/.test(String(id))) {
      router.replace(returnPath);
      return;
    }

    let cancelled = false;
    async function loadIssue() {
      setLoading(true);
      setError('');
      try {
        const query = `issueId=${encodeURIComponent(id)}`;
        const [issueResponse, attachmentResponse, handlerResponse, logResponse] = await Promise.all([
          fetch(`/api/issues/get?id=${encodeURIComponent(id)}`),
          fetch(`/api/issues/attachments?${query}`),
          fetch(`/api/issues/handler-status?${query}`),
          fetch(`/api/issues/logs?${query}`),
        ]);
        if (!issueResponse.ok) throw new Error('Unable to load issue details.');
        if (!attachmentResponse.ok || !handlerResponse.ok || !logResponse.ok) {
          throw new Error('Unable to load issue attachments or tracking history.');
        }
        const issue = await issueResponse.json();
        if (!issue) {
          router.replace(returnPath);
          return;
        }
        const [issueAttachments, issueHandlers, issueLogs] = await Promise.all([
          attachmentResponse.ok ? attachmentResponse.json() : [],
          handlerResponse.ok ? handlerResponse.json() : [],
          logResponse.ok ? logResponse.json() : [],
        ]);
        if (!cancelled) {
          setRecord(issue);
          setAttachments(Array.isArray(issueAttachments) ? issueAttachments : []);
          setHandlers(Array.isArray(issueHandlers) ? issueHandlers : []);
          setLogs(Array.isArray(issueLogs) ? issueLogs : []);
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || 'Unable to load issue details.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadIssue();
    return () => {
      cancelled = true;
    };
  }, [hasAccess, id, isAccessLoading, returnPath, router]);

  const assignedHeadText = record?.ResponsibleSectionHeadId || '';
  const assignedIds = useMemo(
    () => String(assignedHeadText).split(',').map((employeeId) => employeeId.trim()).filter(Boolean),
    [assignedHeadText]
  );
  const sortedAttachments = useMemo(
    () => sortAttachmentsByStage(attachments, assignedIds),
    [attachments, assignedIds]
  );
  const images = useMemo(() => sortedAttachments.filter(isImageAttachment), [sortedAttachments]);
  const assignments = useMemo(() => {
    return assignedIds
      .map((employeeId, idx) => {
        const user = allUsers.find((item) => String(item.EmployeeId) === employeeId);
        const status = handlers.find((item) => String(item.HandlerEmpId).toUpperCase() === employeeId.toUpperCase());
        return {
          empId: employeeId,
          order: status?.HandlerOrder != null ? Number(status.HandlerOrder) : idx + 1,
          name: user?.Username || status?.HandlerName || employeeId,
          department: user?.Position || user?.Department || 'Section Head',
          status: status?.Status || 'Open',
          expectedTargetDate: status?.ExpectedTargetDate || null,
          handlerGivenTarget: status?.HandlerGivenTarget || null,
          actualCompletionDate: status?.ActualCompletionDate || null,
          completionPeriod: status?.CompletionPeriod || null,
        };
      })
      .sort((a, b) => a.order - b.order);
  }, [allUsers, assignedIds, handlers]);
  const sortedLogs = useMemo(
    () =>
      [...logs]
        .filter((log) => !isHiddenFieldChangeLog(log))
        .sort((a, b) => new Date(b.CreatedAt || 0) - new Date(a.CreatedAt || 0)),
    [logs]
  );
  const logCounts = useMemo(() => ({
    all: sortedLogs.length,
    activity: sortedLogs.filter((log) => !isCommentLog(log)).length,
    comments: sortedLogs.filter(isCommentLog).length,
  }), [sortedLogs]);
  const commentLogs = useMemo(() => sortedLogs.filter(isCommentLog), [sortedLogs]);
  const filteredLogs = useMemo(() => {
    if (logFilter === 'comments') return commentLogs;
    if (logFilter === 'activity') return sortedLogs.filter((log) => !isCommentLog(log));
    return sortedLogs;
  }, [commentLogs, logFilter, sortedLogs]);
  const isDoneStatus = (val) => ['closed', 'terminated', 'terminate'].includes(String(val || '').trim().toLowerCase());
  const ppcSubmission = String(record?.SubmissionStatus || '').trim().toLowerCase();
  const ppcTaskStatus = String(record?.TaskCompletionStatusByPPC || '').trim().toLowerCase();
  const raisedByTaskStatus = String(record?.TaskCompletionStatusByRaisedBy || '').trim().toLowerCase();
  const allHandlersClosed = assignments.length > 0 && assignments.every((handler) => isDoneStatus(handler.status));
  const allHandlersTerminated = assignments.length > 0 && assignments.every((handler) => String(handler.status || '').trim().toLowerCase().includes('terminat'));
  const activeSequenceEmpId =
    String(record?.HandlerSequenceMode || 'Individual').trim().toLowerCase() === 'sequence' &&
    ppcSubmission === 'submitted'
      ? assignments.find((handler) => !isDoneStatus(handler.status))?.empId || ''
      : '';
  const isTerminalAtPpc = ['solved', 'terminated', 'rejected'].includes(ppcSubmission);
  const issueIsClosed = isTerminalAtPpc || (allHandlersClosed && isDoneStatus(ppcTaskStatus) && isDoneStatus(raisedByTaskStatus));
  const progressSteps = isTerminalAtPpc
    ? [
        { label: 'Issue Raised', state: 'complete', detail: formatDate(record?.DateRaised) },
        {
          label: 'PPC Review',
          state: ppcSubmission === 'solved' ? 'complete' : 'rejected',
          detail: record?.SubmissionStatus || 'Stopped',
        },
      ]
    : [
        { label: 'Issue Raised', state: 'complete', detail: formatDate(record?.DateRaised) },
        {
          label: 'PPC Submitted',
          state: ppcSubmission === 'submitted' ? 'complete' : 'active',
          detail: record?.SubmissionStatus || 'Awaiting review',
        },
        {
          label: 'Handler Status',
          state: allHandlersClosed ? (allHandlersTerminated ? 'rejected' : 'complete') : ppcSubmission === 'submitted' || assignments.length > 0 ? 'active' : 'pending',
          detail: allHandlersClosed
            ? (allHandlersTerminated ? 'Terminated' : 'Closed')
            : assignments.length > 0
              ? `In Progress (${assignments.filter((handler) => isDoneStatus(handler.status)).length}/${assignments.length})`
              : 'Pending',
        },
        {
          label: 'PPC Status',
          state: ppcTaskStatus === 'closed' ? 'complete' : isDoneStatus(ppcTaskStatus) ? 'rejected' : allHandlersClosed ? 'active' : 'pending',
          detail: record?.TaskCompletionStatusByPPC || 'Pending',
        },
        {
          label: 'Raised By Status',
          state: raisedByTaskStatus === 'closed' ? 'complete' : isDoneStatus(raisedByTaskStatus) ? 'rejected' : isDoneStatus(ppcTaskStatus) ? 'active' : 'pending',
          detail: record?.TaskCompletionStatusByRaisedBy || 'Pending',
        },
      ];
  const isRaisedPerson = Boolean(
    currentEmpId && String(record?.RaisedPersonId || '').trim().toUpperCase() === currentEmpId.toUpperCase()
  );
  const isAssignedHead = Boolean(
    currentEmpId && assignments.some((item) => String(item.empId || '').trim().toUpperCase() === currentEmpId.toUpperCase())
  );
  const canEditIssue = Boolean(isAdmin || (!issueIsClosed && (isPPC || isRaisedPerson || isAssignedHead)));
  if (isAccessLoading || isAdminLoading || loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-primary" />
          Loading issue details…
        </div>
      </div>
    );
  }

  if (!hasAccess) return null;

  if (error) {
    return (
      <div className="mx-auto mt-8 max-w-lg rounded-lg border border-border bg-card p-5 text-center">
        <ShieldAlert className="mx-auto mb-2 size-6 text-destructive" />
        <p className="text-sm font-semibold">Could not load this issue</p>
        <p className="mt-1 text-xs text-muted-foreground">{error}</p>
        <button type="button" onClick={() => router.push(returnPath)} className="mt-3 rounded-md border px-3 py-1.5 text-xs hover:bg-muted">
          Back to list
        </button>
      </div>
    );
  }

  if (!record) return null;

  const formUrl = `/mg_major_issues/editissuedetails?id=${encodeURIComponent(encryptId(record.Id))}&from=${from === 'history' ? 'history' : 'view'}`;
  const primaryImage = images[0];
  const effectiveTargetDate = record.ExpectedTargetDate || assignments.map((item) => item.expectedTargetDate).filter(Boolean).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;
  const fields = [
    ['Category', record.TypeOfRequest],
    ['Sub Category', record.SubSection],
    ['Priority', record.PriorityCategory],
    ['Reported By', record.RaisedPersonName],
    ['Department', record.RaisedSection],
    ['Location', record.ResponsibleSection],
    ['Date Raised', formatDate(record.DateRaised)],
    ['Target Date', formatDate(effectiveTargetDate)],
    ['Status', record.SubmissionStatus],
    ['Effects On', record.EffectsOn],
    ['Description', record.Description],
  ];

  return (
    <main className={activeTab === 'Activity' ? 'mx-auto flex h-[calc(100dvh-4.5rem)] min-h-[420px] min-w-0 w-full flex-col gap-2 overflow-hidden p-2 sm:p-2 md:h-[calc(100dvh-5rem)]' : 'mx-auto min-w-0 w-full space-y-2 p-2 sm:p-2'}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <button type="button" onClick={() => router.push(returnPath)} aria-label="Back to issue list" className="rounded-md border border-border bg-card p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
            <ArrowLeft className="size-3.5" />
          </button>
          <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">Issue Overview</h1>
        </div>
        {canEditIssue && (
          <button type="button" onClick={() => router.push(formUrl)} className="inline-flex h-7 items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-2.5 text-xs font-semibold text-primary hover:bg-primary/10">
            <Pencil className="size-3.5" />
            Edit
          </button>
        )}
      </header>

      <section className="grid shrink-0 gap-1.5 rounded-lg border border-border bg-card px-2.5 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <h2 className="text-sm font-bold">{record.IssueNumber || `Issue #${record.Id}`}</h2>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">{record.PriorityCategory || 'No priority'}</span>
          <span className="truncate text-xs font-semibold">{record.Description || 'Issue details'}</span>
          <span className="text-[11px] text-muted-foreground">Reported {formatDateTime(record.CreatedAt || record.DateRaised)}</span>
        </div>
        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <CalendarDays className="size-3.5" />
          <span>{record.SubmissionStatus || 'No status'}</span>
          <span className="mx-0.5">·</span>
          <span>Due {formatDate(effectiveTargetDate)}</span>
        </div>
      </section>

      <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border/70" aria-label="Issue detail sections">
        {TABS.map((tab) => {
          const count = tab === 'Images' ? images.length
            : tab === 'Attachments' ? attachments.length
              : tab === 'Activity' ? logs.length
                : tab === 'Assignments' ? assignments.length
                  : null;
          return (
            <button key={tab} type="button" onClick={() => setActiveTab(tab)} className={`shrink-0 border-b-2 px-2.5 py-1.5 text-[11px] font-medium ${activeTab === tab ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
              {tab}{count !== null ? ` (${count})` : ''}
            </button>
          );
        })}
      </nav>

      {activeTab === 'Overview' && (
        <div className="grid min-w-0 gap-2 xl:grid-cols-[minmax(0,1fr)_minmax(240px,0.38fr)]">
          <div className="flex min-w-0 flex-col gap-2">
            <section className="grid min-w-0 gap-2 rounded-lg border border-border bg-card p-2 sm:grid-cols-[minmax(0,1fr)_minmax(190px,0.5fr)] sm:items-start">
              <dl className="grid content-start gap-x-2.5 pl-1 sm:grid-cols-2">
                {fields.map(([label, value]) => <DetailField key={label} label={label} value={value} wide={label === 'Description'} scrollable={label === 'Description'} />)}
              </dl>
              <div className="relative flex min-h-28 items-center justify-center overflow-hidden rounded-md bg-muted sm:min-h-36">
                {primaryImage ? (
                  <a href={primaryImage.FilePath} target="_blank" rel="noopener noreferrer" className="block h-full min-h-28 w-full rounded-md border border-border sm:min-h-36">
                    <Image src={primaryImage.FilePath} alt={primaryImage.FileName || 'Issue image'} width={640} height={360} unoptimized className="h-full min-h-28 w-full rounded-md border border-border object-cover sm:min-h-36" />
                  </a>
                ) : (
                  <div className="flex flex-col items-center gap-1 text-muted-foreground">
                    <ImageIcon className="size-5" />
                    <span className="text-[11px]">No image uploaded</span>
                  </div>
                )}
              </div>
            </section>

            <ProgressTracker steps={progressSteps} rejected={ppcSubmission === 'rejected' || ppcSubmission === 'terminated'} terminalLabel={ppcSubmission === 'rejected' ? 'PPC Rejected' : ppcSubmission === 'terminated' ? 'PPC Terminated' : ''} handlers={assignments} />

            <section className="rounded-lg border border-border bg-card p-2">
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold"><ImageIcon className="size-3.5 text-primary" />Image History ({images.length})</h3>
                <button type="button" onClick={() => setActiveTab('Images')} className="text-[11px] font-semibold text-primary hover:underline">View All</button>
              </div>
              {images.length ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Scroll image history left"
                    onClick={() => imageStripRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                    className="hidden size-6 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground sm:flex"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <div ref={imageStripRef} className="flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto pb-1">
                    {images.map((image) => {
                      const stage = getAttachmentStage(image.Tab, image, assignedIds);
                      return (
                        <a
                          key={image.Id || image.FilePath}
                          href={image.FilePath}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group w-34 shrink-0 snap-start overflow-hidden rounded-md border border-border bg-background p-1 transition-colors hover:border-primary/50 sm:w-36"
                        >
                          <div className="relative overflow-hidden rounded border border-border/60 bg-muted">
                            <Image src={image.FilePath} alt={image.FileName || 'Issue image'} width={320} height={180} unoptimized className="h-20 w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                            <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded bg-background/85 text-foreground shadow-sm">
                              <Maximize2 className="size-2.5" />
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-col items-center gap-1 text-center">
                            <span className={`inline-flex w-full items-center justify-center truncate rounded-md border px-2 py-0.5 text-[10px] font-semibold ${stage.badgeClass}`}>
                              {stage.label}
                            </span>
                            <span className="text-[10px] text-muted-foreground">{formatBadgeDateTime(image.CreatedAt)}</span>
                          </div>
                        </a>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    aria-label="Scroll image history right"
                    onClick={() => imageStripRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                    className="hidden size-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground sm:flex"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              ) : <EmptyState>No images uploaded.</EmptyState>}
            </section>

            <section className="flex flex-1 flex-col rounded-lg border border-border bg-card p-2">
              <div className="mb-1 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold"><Paperclip className="size-3.5 text-primary" />Attachments ({attachments.length})</h3>
                <button type="button" onClick={() => setActiveTab('Attachments')} className="text-[11px] font-semibold text-primary hover:underline">View all</button>
              </div>
              <AttachmentTable files={sortedAttachments} assignedIds={assignedIds} scrollClassName="min-h-[150px] max-h-[220px]" />
            </section>
          </div>

          <aside className="flex min-w-0 flex-col gap-2 xl:h-0 xl:min-h-full">
            <section className="grid shrink-0 grid-cols-2 gap-1.5 rounded-lg border border-border bg-card p-1.5">
              <SummaryItem label="Assignments" value={assignments.length} icon={Users} />
              <SummaryItem label="Activity Logs" value={logs.length} icon={Activity} />
              <SummaryItem label="Attachments" value={attachments.length} icon={Paperclip} />
              <SummaryItem label="Images" value={images.length} icon={ImageIcon} />
            </section>
            <AssignedHeadsCard
              title={`Assigned To (${assignments.length})`}
              assignedIds={assignedIds}
              allUsers={allUsers}
              handlers={handlers}
              raisedPersonId={record?.RaisedPersonId || ''}
              canAdd={false}
              canRemove={false}
              canReorder={false}
              showTargetDate={false}
              sequenceMode={record?.HandlerSequenceMode || 'Individual'}
              activeSequenceEmpId={activeSequenceEmpId}
              listClassName="max-h-40 overflow-y-auto pr-0.5"
              className="shrink-0 rounded-lg border border-border bg-card p-2"
            />
            <section className="flex min-h-[180px] flex-col rounded-lg border border-border bg-card p-2 xl:min-h-0 xl:flex-1">
              <div className="mb-1 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold"><ClipboardList className="size-3.5 text-primary" />Activity / Tracking Log</h3>
                <button type="button" onClick={() => setActiveTab('Activity')} className="text-[11px] font-semibold text-primary hover:underline">View all</button>
              </div>
              <div className="max-h-[320px] min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 xl:max-h-none">
                <ActivityList logs={commentLogs} attachments={attachments} assignedIds={assignedIds} />
              </div>
            </section>
          </aside>
        </div>
      )}

      {activeTab === 'Assignments' && <section className="rounded-lg border border-border bg-card p-2"><h3 className="mb-1.5 text-xs font-semibold">Assignment Log</h3><AssignmentTable handlers={assignments} /></section>}
      {activeTab === 'Activity' && (
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card p-2">
          <h3 className="mb-1.5 shrink-0 text-xs font-semibold">Activity / Tracking Log</h3>
          <div className="mb-1.5 flex shrink-0 gap-1 overflow-x-auto border-b border-border/70">
            {LOG_FILTERS.map((filter) => (
              <button key={filter.key} type="button" onClick={() => setLogFilter(filter.key)} className={`shrink-0 border-b-2 px-2.5 py-1.5 text-[11px] font-medium ${logFilter === filter.key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
                {filter.label} ({logCounts[filter.key]})
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            <ActivityList logs={filteredLogs} attachments={attachments} assignedIds={assignedIds} />
          </div>
        </section>
      )}
      {activeTab === 'Attachments' && <section className="rounded-lg border border-border bg-card p-2"><h3 className="mb-1.5 text-xs font-semibold">Attachments ({attachments.length})</h3><AttachmentTable files={sortedAttachments} assignedIds={assignedIds} /></section>}
      {activeTab === 'Images' && (
        <section className="rounded-lg border border-border bg-card p-2">
          <h3 className="mb-1.5 text-xs font-semibold">Image History ({images.length})</h3>
          {images.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
              {images.map((image) => {
                const stage = getAttachmentStage(image.Tab, image, assignedIds);
                return (
                  <a
                    key={image.Id || image.FilePath}
                    href={image.FilePath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group overflow-hidden rounded-md border border-border bg-background p-1 transition-colors hover:border-primary/50"
                  >
                    <div className="relative overflow-hidden rounded border border-border/60 bg-muted">
                      <Image src={image.FilePath} alt={image.FileName || 'Issue image'} width={400} height={240} unoptimized className="h-24 w-full object-cover transition-transform duration-200 group-hover:scale-105 sm:h-28" />
                      <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded bg-background/85 text-foreground shadow-sm">
                        <Maximize2 className="size-3" />
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-col items-center gap-0.5 text-center">
                      <span className={`inline-flex w-full items-center justify-center truncate rounded border px-1.5 py-0 text-[9px] font-semibold ${stage.badgeClass}`}>
                        {stage.label}
                      </span>
                      <span className="w-full truncate text-[10px] font-medium text-foreground">{image.FileName || 'Image'}</span>
                      <span className="text-[9px] text-muted-foreground">{formatBadgeDateTime(image.CreatedAt)}</span>
                    </div>
                  </a>
                );
              })}
            </div>
          ) : <EmptyState>No images uploaded.</EmptyState>}
        </section>
      )}
    </main>
  );
}

function SummaryItem({ label, value, icon: Icon }) {
  return (
    <div className="flex items-center gap-1.5 rounded-md bg-muted/50 px-2 py-1.5">
      <Icon className="size-3.5 shrink-0 text-primary" />
      <div className="min-w-0">
        <p className="text-xs font-bold leading-tight">{value}</p>
        <p className="truncate text-[9px] text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

function ProgressTracker({ steps, rejected, terminalLabel = '', handlers = [] }) {
  const [handlerPopup, setHandlerPopup] = useState(null);
  const closeTimer = useRef(null);

  function clearCloseTimer() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function positionPopup(x, y, pinned) {
    const popupWidth = Math.min(288, window.innerWidth - 16);
    const popupHeight = Math.min(240, window.innerHeight - 16);
    setHandlerPopup({
      left: Math.max(8, Math.min(x + 12, window.innerWidth - popupWidth - 8)),
      top: Math.max(8, Math.min(y + 12, window.innerHeight - popupHeight - 8)),
      pinned,
    });
  }

  function showAtPointer(event) {
    clearCloseTimer();
    positionPopup(event.clientX, event.clientY, false);
  }

  function showNearButton(event) {
    clearCloseTimer();
    const bounds = event.currentTarget.getBoundingClientRect();
    positionPopup(bounds.left + bounds.width / 2, bounds.bottom, false);
  }

  function showForTouchOrKeyboard(event) {
    if (event.detail !== 0 && !window.matchMedia('(hover: none)').matches) return;
    clearCloseTimer();
    const bounds = event.currentTarget.getBoundingClientRect();
    positionPopup(bounds.left + bounds.width / 2, bounds.bottom, true);
  }

  function scheduleClose() {
    if (handlerPopup?.pinned) return;
    clearCloseTimer();
    closeTimer.current = setTimeout(() => setHandlerPopup(null), 180);
  }

  useEffect(() => () => clearCloseTimer(), []);

  return (
    <section className="relative rounded-lg border border-border bg-card p-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold">Current Progress</h3>
        {rejected && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">{terminalLabel || 'PPC Rejected'}</span>}
      </div>
      <div className="lg:overflow-x-auto lg:pb-1">
        <div className={`grid grid-cols-2 gap-1.5 lg:flex lg:items-start lg:gap-0 ${steps.length > 2 ? 'lg:min-w-[560px]' : 'lg:min-w-0 lg:max-w-md'}`}>
          {steps.map((step, index) => {
            const Icon = step.state === 'complete' ? Check : step.state === 'rejected' ? CircleX : Circle;
            const iconClass = step.state === 'complete'
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : step.state === 'rejected'
                ? 'border-destructive bg-destructive text-destructive-foreground'
                : step.state === 'active'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-muted-foreground/40 bg-background text-muted-foreground/60';
            const connectorClass = steps[index + 1]?.state === 'complete'
              ? 'bg-emerald-600'
              : step.state === 'complete' || step.state === 'active'
                ? 'bg-primary'
                : 'bg-border';
            const stepContent = (
              <>
                  <span className={`mx-auto flex size-6 items-center justify-center rounded-full border-2 ${iconClass}`}>
                  <Icon className="size-3" />
                </span>
                  <span className="mt-0.5 block text-[10px] font-semibold leading-tight lg:text-center">{step.label}</span>
                  <span className={`mt-0.5 block max-w-full break-words text-[9.5px] ${step.state === 'rejected' ? 'text-destructive' : 'text-muted-foreground'} lg:truncate lg:text-center`}>{step.detail}</span>
              </>
            );
            return (
              <React.Fragment key={step.label}>
                  <div className="min-w-0 rounded-md bg-muted/30 p-1.5 text-left lg:flex lg:w-24 lg:shrink-0 lg:flex-col lg:items-center lg:bg-transparent lg:p-0 lg:text-center">
                  {step.label === 'Handler Status' ? (
                    <button
                      type="button"
                      aria-expanded={Boolean(handlerPopup)}
                      aria-label={`Handler task status, ${handlers.length} assigned`}
                      onClick={showForTouchOrKeyboard}
                      onMouseEnter={showAtPointer}
                      onMouseLeave={scheduleClose}
                      onFocus={showNearButton}
                      className="w-full rounded-md px-1 py-1 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:pb-1"
                    >
                      {stepContent}
                    </button>
                  ) : stepContent}
                </div>
                {index < steps.length - 1 && <div className={`hidden lg:mt-3.5 lg:block lg:h-0.5 lg:min-w-6 lg:flex-1 ${connectorClass}`} />}
              </React.Fragment>
            );
          })}
        </div>
      </div>
      {handlerPopup && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed z-[100] w-[calc(100vw-1rem)] max-w-72 rounded-lg border border-border bg-popover p-2.5 shadow-xl"
          style={{ left: handlerPopup.left, top: handlerPopup.top }}
          onMouseEnter={clearCloseTimer}
          onMouseLeave={() => {
            if (!handlerPopup.pinned) setHandlerPopup(null);
          }}
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold">Handler Tasks ({handlers.length})</h4>
            <button type="button" onClick={() => setHandlerPopup(null)} aria-label="Close handler task details" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-3.5" />
            </button>
          </div>
          {handlers.length ? (
            <ul className="max-h-52 space-y-1 overflow-y-auto">
              {handlers.map((handler) => (
                <li key={handler.empId} className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-muted/40 px-2 py-1.5 text-xs">
                  <div className="min-w-0">
                    <span className="block truncate font-medium">{handler.name} <span className="font-normal text-muted-foreground">({handler.department})</span></span>
                    {handler.expectedTargetDate && (
                      <span className="block text-[10px] text-muted-foreground">
                        Exp: {formatDate(handler.expectedTargetDate)}
                        {handler.completionPeriod ? ` · ${handler.completionPeriod}` : ''}
                      </span>
                    )}
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${String(handler.status).toLowerCase() === 'closed' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : String(handler.status).toLowerCase().includes('terminat') ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-primary/10 text-primary'}`}>{handler.status}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-xs text-muted-foreground">No handlers assigned.</p>}
        </div>,
        document.body
      )}
    </section>
  );
}

function nextThreeWaySort(prev, key) {
  if (prev.key !== key) return { key, direction: 'asc' };
  if (prev.direction === 'asc') return { key, direction: 'desc' };
  return { key: null, direction: 'default' };
}

function compareSortValues(a, b, direction) {
  let cmp;
  if (typeof a === 'number' && typeof b === 'number' && !Number.isNaN(a) && !Number.isNaN(b)) {
    cmp = a - b;
  } else {
    cmp = String(a ?? '').localeCompare(String(b ?? ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  }
  return direction === 'asc' ? cmp : -cmp;
}

function TableHeaderCell({ label, colKey, sortConfig, onSort, filterOptions = [], selectedFilters = [], onFilterChange }) {
  const isSorted = sortConfig.key === colKey;
  return (
    <th className="sticky top-0 z-10 border-b border-border bg-card px-1.5 py-1 whitespace-nowrap">
      <div className="inline-flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => onSort(colKey)}
          className="inline-flex cursor-pointer items-center gap-0.5 text-left font-semibold hover:text-foreground"
        >
          <span>{label}</span>
          <span className="inline-flex">
            {isSorted ? (
              sortConfig.direction === 'asc' ? (
                <ArrowUp className="size-2.5 text-primary" />
              ) : (
                <ArrowDown className="size-2.5 text-primary" />
              )
            ) : (
              <ArrowUpDown className="size-2.5 opacity-45" />
            )}
          </span>
        </button>
        {filterOptions.length > 0 && (
          <MultiSelectFilter
            title={label}
            options={filterOptions}
            selected={selectedFilters}
            onChange={onFilterChange}
            className={selectedFilters.length ? '' : 'h-4 border-transparent bg-transparent px-0.5 hover:border-border/60 hover:bg-muted'}
          />
        )}
      </div>
    </th>
  );
}

const ASSIGNMENT_COLUMNS = [
  { key: 'order', label: '#' },
  { key: 'person', label: 'Assigned To' },
  { key: 'expectedTargetDate', label: 'Exp. Target' },
  { key: 'handlerGivenTarget', label: 'Given Target' },
  { key: 'actualCompletionDate', label: 'Completed' },
  { key: 'completionPeriod', label: 'Period' },
  { key: 'status', label: 'Status' },
];

function AssignmentTable({ handlers }) {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'default' });
  const [columnFilters, setColumnFilters] = useState({});

  const normalizedRows = useMemo(
    () =>
      handlers.map((handler, index) => {
        const orderNum = handler.order != null ? Number(handler.order) : index + 1;
        const name = handler.name || handler.HandlerName || handler.Name || handler.HandlerEmpId || '—';
        const dept = handler.department || handler.Department || handler.Position || '—';
        const expRaw = handler.expectedTargetDate || handler.ExpectedTargetDate || null;
        const givenRaw = handler.handlerGivenTarget || handler.HandlerGivenTarget || null;
        const compRaw = handler.actualCompletionDate || handler.ActualCompletionDate || null;
        const period = handler.completionPeriod || handler.CompletionPeriod || '—';
        const status = handler.status || handler.Status || '—';
        return {
          raw: handler,
          keyId: handler.Id || handler.empId || handler.HandlerEmpId || index,
          orderNum,
          name,
          dept,
          display: {
            order: String(orderNum),
            person: `${name} (${dept})`,
            expectedTargetDate: formatDate(expRaw),
            handlerGivenTarget: formatDate(givenRaw),
            actualCompletionDate: formatDate(compRaw),
            completionPeriod: period,
            status,
          },
          sortVal: {
            order: orderNum,
            person: `${name} ${dept}`,
            expectedTargetDate: expRaw ? new Date(expRaw).getTime() || 0 : 0,
            handlerGivenTarget: givenRaw ? new Date(givenRaw).getTime() || 0 : 0,
            actualCompletionDate: compRaw ? new Date(compRaw).getTime() || 0 : 0,
            completionPeriod: period === '—' ? Number.POSITIVE_INFINITY : parseInt(period, 10) || period,
            status,
          },
        };
      }),
    [handlers]
  );

  const uniqueFilterValues = useMemo(() => {
    const map = {};
    ASSIGNMENT_COLUMNS.forEach((col) => {
      const vals = new Set();
      normalizedRows.forEach((r) => {
        const d = r.display[col.key];
        if (d && d !== '—') vals.add(d);
      });
      map[col.key] = Array.from(vals).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    });
    return map;
  }, [normalizedRows]);

  const visibleRows = useMemo(() => {
    const activeFilters = Object.entries(columnFilters).filter(([, vals]) => vals && vals.length > 0);
    let result = activeFilters.length
      ? normalizedRows.filter((row) => activeFilters.every(([k, vals]) => vals.includes(row.display[k])))
      : normalizedRows;
    if (sortConfig.key) {
      result = [...result].sort((a, b) =>
        compareSortValues(a.sortVal[sortConfig.key], b.sortVal[sortConfig.key], sortConfig.direction)
      );
    }
    return result;
  }, [normalizedRows, columnFilters, sortConfig]);

  if (!handlers.length) return <div className="flex min-h-[100px] items-center justify-center"><EmptyState>No assignments found.</EmptyState></div>;

  return (
    <div className="min-h-[100px] max-h-[220px] overflow-auto overscroll-contain">
      <table className="w-full min-w-[460px] border-separate border-spacing-0 text-left text-[10px]">
        <thead className="text-muted-foreground">
          <tr>
            {ASSIGNMENT_COLUMNS.map((col) => (
              <TableHeaderCell
                key={col.key}
                label={col.label}
                colKey={col.key}
                sortConfig={sortConfig}
                onSort={(key) => setSortConfig((prev) => nextThreeWaySort(prev, key))}
                filterOptions={uniqueFilterValues[col.key] || []}
                selectedFilters={columnFilters[col.key] || []}
                onFilterChange={(vals) => setColumnFilters((prev) => ({ ...prev, [col.key]: vals }))}
              />
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {visibleRows.length ? (
            visibleRows.map((row) => (
              <tr key={row.keyId}>
                <td className="px-1.5 py-1">{row.display.order}</td>
                <td className="px-1.5 py-1 font-medium">
                  {row.name}
                  <span className="ml-1 font-normal text-muted-foreground">({row.dept})</span>
                </td>
                <td className="whitespace-nowrap px-1.5 py-1">{row.display.expectedTargetDate}</td>
                <td className="whitespace-nowrap px-1.5 py-1">{row.display.handlerGivenTarget}</td>
                <td className="whitespace-nowrap px-1.5 py-1">{row.display.actualCompletionDate}</td>
                <td className="whitespace-nowrap px-1.5 py-1">{row.display.completionPeriod}</td>
                <td className="px-1.5 py-1">{row.display.status}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={ASSIGNMENT_COLUMNS.length} className="px-2 py-6 text-center text-muted-foreground">
                No matching assignments.
                <button
                  type="button"
                  onClick={() => setColumnFilters({})}
                  className="ml-1.5 font-semibold text-primary hover:underline"
                >
                  Reset filters
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

const ATTACHMENT_COLUMNS = [
  { key: 'stage', label: 'Stage' },
  { key: 'fileName', label: 'File Name' },
  { key: 'fileType', label: 'Type' },
  { key: 'fileSize', label: 'Size' },
  { key: 'createdBy', label: 'Uploaded By' },
  { key: 'createdAt', label: 'Date' },
];

function AttachmentTable({ files, assignedIds = [], scrollClassName = 'min-h-[140px] max-h-[280px]' }) {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'default' });
  const [columnFilters, setColumnFilters] = useState({});

  const normalizedRows = useMemo(
    () =>
      files.map((file, index) => {
        const name = file.FileName || file.FilePath?.split('/').pop() || 'Attachment';
        const type = file.FileType || name.split('.').pop()?.toUpperCase() || 'File';
        const stage = getAttachmentStage(file.Tab, file, assignedIds);
        const uploadedBy = file.CreatedBy || '—';
        const dateStr = formatDate(file.CreatedAt);
        const sizeStr = formatFileSize(file.FileSize);
        return {
          raw: file,
          keyId: file.Id || file.FilePath || index,
          stage,
          display: {
            stage: stage.label,
            fileName: name,
            fileType: type,
            fileSize: sizeStr,
            createdBy: uploadedBy,
            createdAt: dateStr,
          },
          sortVal: {
            stage: stage.label,
            fileName: name,
            fileType: type,
            fileSize: Number(file.FileSize || 0),
            createdBy: uploadedBy,
            createdAt: file.CreatedAt ? new Date(file.CreatedAt).getTime() || 0 : 0,
          },
        };
      }),
    [files, assignedIds]
  );

  const uniqueFilterValues = useMemo(() => {
    const map = {};
    ATTACHMENT_COLUMNS.forEach((col) => {
      const vals = new Set();
      normalizedRows.forEach((r) => {
        const d = r.display[col.key];
        if (d && d !== '—') vals.add(d);
      });
      map[col.key] = Array.from(vals).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    });
    return map;
  }, [normalizedRows]);

  const visibleRows = useMemo(() => {
    const activeFilters = Object.entries(columnFilters).filter(([, vals]) => vals && vals.length > 0);
    let result = activeFilters.length
      ? normalizedRows.filter((row) => activeFilters.every(([k, vals]) => vals.includes(row.display[k])))
      : normalizedRows;
    if (sortConfig.key) {
      result = [...result].sort((a, b) =>
        compareSortValues(a.sortVal[sortConfig.key], b.sortVal[sortConfig.key], sortConfig.direction)
      );
    }
    return result;
  }, [normalizedRows, columnFilters, sortConfig]);

  if (!files.length) return <div className="flex min-h-[140px] items-center justify-center"><EmptyState>No attachments uploaded.</EmptyState></div>;

  return (
    <div className={`${scrollClassName} overflow-auto overscroll-contain`}>
      <table className="w-full min-w-[500px] border-separate border-spacing-0 text-left text-[10px]">
        <thead className="text-muted-foreground">
          <tr>
            {ATTACHMENT_COLUMNS.map((col) => (
              <TableHeaderCell
                key={col.key}
                label={col.label}
                colKey={col.key}
                sortConfig={sortConfig}
                onSort={(key) => setSortConfig((prev) => nextThreeWaySort(prev, key))}
                filterOptions={uniqueFilterValues[col.key] || []}
                selectedFilters={columnFilters[col.key] || []}
                onFilterChange={(vals) => setColumnFilters((prev) => ({ ...prev, [col.key]: vals }))}
              />
            ))}
            <th className="sticky top-0 z-10 border-b border-border bg-card px-1.5 py-1" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {visibleRows.length ? (
            visibleRows.map((row) => (
              <tr key={row.keyId}>
                <td className="whitespace-nowrap px-1.5 py-1">
                  <span className={`inline-flex rounded-full border px-1.5 py-0 text-[9px] font-semibold ${row.stage.badgeClass}`}>
                    {row.stage.label}
                  </span>
                </td>
                <td className="max-w-40 truncate px-1.5 py-1 font-medium" title={row.display.fileName}>
                  {row.display.fileName}
                </td>
                <td className="px-1.5 py-1">{row.display.fileType}</td>
                <td className="whitespace-nowrap px-1.5 py-1">{row.display.fileSize}</td>
                <td className="px-1.5 py-1">{row.display.createdBy}</td>
                <td className="whitespace-nowrap px-1.5 py-1">{row.display.createdAt}</td>
                <td className="px-1.5 py-1">
                  {row.raw.FilePath && (
                    <a
                      href={row.raw.FilePath}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${row.display.fileName}`}
                      className="text-primary hover:underline"
                    >
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={ATTACHMENT_COLUMNS.length + 1} className="px-2 py-6 text-center text-muted-foreground">
                No matching attachments.
                <button
                  type="button"
                  onClick={() => setColumnFilters({})}
                  className="ml-1.5 font-semibold text-primary hover:underline"
                >
                  Reset filters
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function ActivityList({ logs, attachments = [], assignedIds = [] }) {
  if (!logs.length) return <EmptyState>No activity logs found.</EmptyState>;
  return (
    <ol className="space-y-0.5">
      {logs.map((log, index) => {
        const type = String(log.LogType || '').toUpperCase();
        const commentAttachments = type === 'COMMENT'
          ? attachments.filter(
              (attachment) =>
                String(attachment.Tab || '').toUpperCase() === 'LOGS' &&
                Number(attachment.External_Id) === Number(log.Id)
            )
          : [];
        const commentImages = commentAttachments.filter(isImageAttachment);
        const commentOtherFiles = commentAttachments.filter((file) => !isImageAttachment(file));
        const matchedAttachment = type === 'ATTACHMENT'
          ? attachments.find((file) => file.FilePath === log.NewValue || file.FileName === log.FieldName)
          : null;
        const attachmentStageTab = log.OldValue || matchedAttachment?.Tab || '';
        const attachmentStage = attachmentStageTab
          ? getAttachmentStage(attachmentStageTab, matchedAttachment || { Tab: attachmentStageTab, CreatedBy: log.CreatedBy }, assignedIds)
          : null;
        const isDeletedAttachment = type === 'ATTACHMENT' && /delete/i.test(`${log.Comment || ''} ${log.FieldName || ''}`);
        const imagePath = type === 'ATTACHMENT' && !isDeletedAttachment && log.NewValue && isImageAttachment(log.NewValue) ? log.NewValue : '';
        const filePath = type === 'ATTACHMENT' && !isDeletedAttachment && !imagePath ? (log.NewValue || matchedAttachment?.FilePath || '') : '';
        const presentation = type === 'COMMENT'
          ? { Icon: MessageSquareText, color: 'bg-violet-500/10 text-violet-600' }
          : type === 'FIELD_CHANGE'
            ? { Icon: History, color: 'bg-amber-500/10 text-amber-600' }
            : type === 'STATUS_CHANGE'
              ? { Icon: Activity, color: 'bg-sky-500/10 text-sky-600' }
              : type === 'ATTACHMENT'
                ? isDeletedAttachment
                  ? { Icon: Trash2, color: 'bg-destructive/10 text-destructive' }
                  : { Icon: Paperclip, color: 'bg-indigo-500/10 text-indigo-600' }
                : type === 'CREATE'
                  ? { Icon: PlusCircle, color: 'bg-emerald-500/10 text-emerald-600' }
                  : { Icon: ClipboardList, color: 'bg-muted text-muted-foreground' };
        const LogIcon = presentation.Icon;
        const heading = type === 'COMMENT'
          ? 'Comment'
          : type === 'CREATE'
            ? 'Issue Created'
            : log.FieldName || type.replace(/_/g, ' ') || 'Issue Activity';
        const displayComment = type === 'FIELD_CHANGE' ? sanitizeFieldChangeComment(log.Comment) : log.Comment;
        return (
          <li key={log.Id || `${log.CreatedAt}-${index}`} className="flex gap-2 border-b border-border/60 py-1.5 last:border-0">
            <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${presentation.color}`}><LogIcon className="size-3.5" /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1">
                <p className="break-words text-[11px] font-semibold">{heading}</p>
                {attachmentStage && (
                  <span className={`inline-flex rounded-full border px-1.5 py-0 text-[8.5px] font-semibold ${attachmentStage.badgeClass}`}>
                    {attachmentStage.label}
                  </span>
                )}
              </div>
              <p className="flex flex-wrap items-center gap-x-1 text-[10px] text-muted-foreground">
                <span>{formatDateTime(log.CreatedAt)}</span>
                {log.CreatedBy && <><span>·</span><UserRound className="size-2.5 shrink-0" /><span className="break-all">{log.CreatedBy}</span></>}
              </p>
              {displayComment && <p className="mt-0.5 whitespace-pre-wrap break-words text-[11px]">{displayComment}</p>}
              {commentImages.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {commentImages.map((attachment) => (
                    <a
                      key={attachment.Id}
                      href={attachment.FilePath}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={attachment.FileName}
                      className="block overflow-hidden rounded-md border border-border bg-background transition-colors hover:border-primary/50"
                    >
                      <Image src={attachment.FilePath} alt={attachment.FileName || 'Comment image'} width={120} height={80} unoptimized className="h-14 w-20 object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {commentOtherFiles.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {commentOtherFiles.map((attachment) => (
                    <a
                      key={attachment.Id}
                      href={attachment.FilePath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[11px] hover:border-primary/40 hover:text-primary"
                    >
                      <Paperclip className="size-3 shrink-0" />
                      <span className="max-w-48 truncate">{attachment.FileName}</span>
                      <ExternalLink className="size-3 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
              {imagePath && (
                <a href={imagePath} target="_blank" rel="noopener noreferrer" title={log.FieldName || 'Attachment image'} className="mt-1.5 block w-fit overflow-hidden rounded-md border border-border transition-colors hover:border-primary/50">
                  <Image src={imagePath} alt={log.FieldName || 'Activity attachment'} width={120} height={80} unoptimized className="h-14 w-20 object-cover" />
                </a>
              )}
              {filePath && (
                <a href={filePath} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[11px] hover:border-primary/40 hover:text-primary">
                  <Paperclip className="size-3 shrink-0" />
                  <span className="max-w-48 truncate">{log.FieldName || 'Open file'}</span>
                  <ExternalLink className="size-3 shrink-0" />
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function IssueDetailsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center text-xs text-muted-foreground"><Loader2 className="mr-2 size-4 animate-spin" />Loading issue…</div>}>
      <IssueDetailsContent />
    </Suspense>
  );
}
