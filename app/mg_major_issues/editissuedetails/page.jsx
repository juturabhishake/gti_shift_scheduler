'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { toast } from 'sonner';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  History,
  Info,
  Loader2,
  Maximize2,
  MessageSquare,
  Paperclip,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  UserRound,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { decryptId } from '@/lib/crypto';
import { getStoredAuth } from '@/lib/auth';
import { useAccessCheck } from '@/lib/useAccessCheck';
import { useAdminAccessCheck } from '@/lib/checkAdmin';
import { useIssues } from '@/app/mg_major_issues/context/IssuesContext';
import Combobox from '@/components/mg_issues/Combobox';
import SectionAttachmentBox from '@/components/mg_issues/SectionAttachmentBox';
import AssignedHeadsCard from '@/components/mg_issues/AssignedHeadsCard';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  extractUploaderEmpId,
  formatBadgeDateTime,
  getAttachmentStage,
  isImageAttachment,
  sortAttachmentsByStage,
} from '@/lib/issueAttachments';

const TABS = [
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'ppc', label: 'PPC Review', icon: ClipboardCheck },
  { id: 'taskStatus', label: 'Task Status', icon: CheckCircle2 },
  { id: 'handler', label: 'Handler', icon: Wrench },
  { id: 'attachments', label: 'Attachments', icon: Paperclip },
  { id: 'stats', label: 'Stats', icon: Info },
];

const INPUT_CLASS =
  'h-7 w-full rounded-md border border-border bg-background px-2 text-[11px] text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:text-muted-foreground';

function dateValue(value) {
  return value ? String(value).split('T')[0] : '';
}

function timeValue(value) {
  if (!value) return '';
  const text = String(value).trim();
  if (text.includes('T')) return text.split('T')[1].slice(0, 5);
  const match = text.match(/^(\d{1,2}):(\d{2})/);
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : text.slice(0, 5);
}

function dateLabel(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value).split('T')[0] : parsed.toLocaleDateString();
}

function dateTimeLabel(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString();
}

function periodBetween(start, end) {
  if (!start || !end) return '';
  const toUtcDay = (value) => {
    const match = dateValue(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return NaN;
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  };
  const startDay = toUtcDay(start);
  const endDay = toUtcDay(end);
  if (!Number.isFinite(startDay) || !Number.isFinite(endDay)) return '';
  return `${Math.round((endDay - startDay) / 86400000)} days`;
}

function normalizeIssueRecord(issueData) {
  if (!issueData) return {};
  const normalized = {
    ...issueData,
    DateRaised: dateValue(issueData.DateRaised),
    TimeRaised: timeValue(issueData.TimeRaised),
    ExpectedTargetDate: dateValue(issueData.ExpectedTargetDate),
    HandlerGivenTarget: dateValue(issueData.HandlerGivenTarget),
    ActualTaskCompletionDate: dateValue(issueData.ActualTaskCompletionDate),
  };
  normalized.TaskCompletionPeriod = periodBetween(normalized.ExpectedTargetDate, normalized.ActualTaskCompletionDate);
  return normalized;
}

function Field({ label, children, wide = false, hint }) {
  return (
    <div className={`min-w-0 ${wide ? '@xs:col-span-2 @2xl:col-span-3' : ''}`}>
      <label className="mb-0.5 block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </label>
      {children}
      {hint && <p className="mt-0.5 text-[9px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ReadValue({ value, multiline = false }) {
  return (
    <div className={`min-h-7 rounded-md border border-border/70 bg-muted/30 px-2 py-1 text-[11px] text-foreground ${multiline ? 'max-h-24 overflow-y-auto whitespace-pre-wrap break-words' : 'break-words'}`}>
      {value || '—'}
    </div>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-1.5 rounded-md border border-border/70 bg-background/80 px-2 py-1.5">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[9px] text-muted-foreground leading-tight">{label}</span>
        <span className="block truncate text-[11px] font-semibold text-foreground">{value}</span>
      </span>
    </div>
  );
}

function SaveActionButton({ feedback = 'idle', label, compact = false, className = '', ...props }) {
  const Icon = feedback === 'loading'
    ? Loader2
    : feedback === 'success'
      ? CheckCircle2
      : feedback === 'error'
        ? AlertTriangle
        : Save;
  const stateClass = feedback === 'success'
    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
    : feedback === 'error'
      ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
      : 'bg-primary text-primary-foreground hover:bg-primary/90';
  const stateLabel = feedback === 'success' ? 'Saved' : feedback === 'error' ? 'Error' : label;
  const sizeClass = compact ? 'h-6 px-2 text-[10px]' : 'h-7 px-2.5 text-[11px]';

  return (
    <button
      type="button"
      {...props}
      className={`inline-flex ${sizeClass} items-center gap-1 rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${stateClass} ${className}`}
    >
      <Icon className={`size-3 ${feedback === 'loading' ? 'animate-spin' : ''} ${feedback === 'success' ? 'animate-pulse' : ''}`} />
      {stateLabel}
    </button>
  );
}

function isDoneTaskStatus(value) {
  const key = String(value || '').trim().toLowerCase();
  return key === 'closed' || key === 'terminated' || key === 'terminate';
}

function StatusSelectWithSave({
  options,
  value,
  onChange,
  onSave,
  disabled = false,
  saveDisabled = false,
  feedback = 'idle',
  placeholder = 'Select status',
  compact = false,
}) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="min-w-0 flex-1">
        <Combobox
          className="h-7 text-[11px]"
          options={options}
          value={value}
          disabled={disabled}
          onChange={onChange}
          placeholder={placeholder}
        />
      </div>
      <SaveActionButton
        onClick={onSave}
        disabled={disabled || saveDisabled}
        feedback={feedback}
        label="Save"
        compact={compact}
        className="shrink-0"
      />
    </div>
  );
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

const AUDIT_FIELD_LOCATIONS = {
  Id: ['Stats', 'Record Metadata & Audit Details'],
  SNo: ['Stats', 'Record Metadata & Audit Details'],
  'Issue Number': ['Main Form', 'Issue Details'],
  'Date Raised': ['Main Form', 'Issue Details'],
  'Time Raised': ['Main Form', 'Issue Details'],
  'Raised Section': ['Main Form', 'Issue Details'],
  'Sub Section': ['Main Form', 'Issue Details'],
  'Raised Person ID': ['Main Form', 'Issue Details'],
  'Raised Person Name': ['Main Form', 'Issue Details'],
  'Type Of Request': ['Main Form', 'Issue Details'],
  Description: ['Main Form', 'Issue Details'],
  'Effects On': ['Main Form', 'Issue Details'],
  'Responsible Section': ['Main Form', 'Issue Details'],
  'First Level Informed ID': ['Main Form', 'Issue Details'],
  'First Level Informed Name': ['Main Form', 'Issue Details'],
  'Responsible Section Head ID': ['Main Form', 'Issue Details'],
  'Responsible Section Head': ['Main Form', 'Issue Details'],
  'Responsible Section Head Name': ['Main Form', 'Issue Details'],
  'Handler Sequence Mode': ['PPC', 'PPC Review & Target'],
  'Priority Category': ['PPC', 'PPC Review & Target'],
  'Expected Target Date': ['PPC', 'PPC Review & Target'],
  'Submission Status': ['PPC', 'PPC Review & Target'],
  'PPC Submitted At': ['PPC', 'PPC Review & Target'],
  'Handler Target Date': ['Handler', 'Handler Execution Target & Actuals'],
  'Handler Given Target': ['Handler', 'Handler Execution Target & Actuals'],
  'Actual Completion Date': ['Handler', 'Handler Execution Target & Actuals'],
  'Actual Task Completion Date': ['Handler', 'Handler Execution Target & Actuals'],
  'Task Completion Period': ['Handler', 'Handler Execution Target & Actuals'],
  'Handler Completion Status': ['Task Status', 'Task Completion Status — By Handler'],
  'Task Status By Handler': ['Task Status', 'Task Completion Status — By Handler'],
  'PPC Completion Status': ['Task Status', 'Task Completion Status — By PPC'],
  'Task Status By PPC': ['Task Status', 'Task Completion Status — By PPC'],
  'Raised By Completion Status': ['Task Status', 'Task Completion Status — By Raised By'],
  'Created By': ['Stats', 'Record Metadata & Audit Details'],
  'Created At': ['Stats', 'Record Metadata & Audit Details'],
  'Updated By': ['Stats', 'Record Metadata & Audit Details'],
  'Updated At': ['Stats', 'Record Metadata & Audit Details'],
};

function getAuditFieldLocation(field) {
  return AUDIT_FIELD_LOCATIONS[field] || ['Logs & Notes', 'Other'];
}

function parseCreateLogComment(comment) {
  const knownFields = new Set(Object.keys(AUDIT_FIELD_LOCATIONS));
  const fields = [];
  let message = '';
  let currentField = '';
  let currentValue = [];
  const flushField = () => {
    if (!currentField) return;
    if (!isHiddenLogField(currentField)) {
      fields.push({ field: currentField, value: currentValue.join('\n').trim() });
    }
    currentField = '';
    currentValue = [];
  };

  String(comment || '').split(/\r?\n/).forEach((line) => {
    if (currentField) {
      if (line.endsWith('"')) {
        currentValue.push(line.slice(0, -1));
        flushField();
      } else {
        currentValue.push(line);
      }
      return;
    }

    const match = line.match(/^([^:]+):\s*"(.*)$/);
    const field = match?.[1]?.trim();
    if (match && knownFields.has(field)) {
      currentField = field;
      const value = match[2];
      const complete = value.endsWith('"');
      currentValue = [complete ? value.slice(0, -1) : value];
      if (complete) flushField();
    } else if (!message && line.trim()) {
      message = line.trim();
    }
  });
  flushField();
  return { message, fields };
}

function parseLogUser(rawTag) {
  const value = String(rawTag || '').trim();
  if (!value || value.toLowerCase() === 'system') {
    return { employeeId: '', name: 'System', isSystem: true };
  }
  const [employeeId, ...nameParts] = value.split('|').map((part) => part.trim());
  return {
    employeeId,
    name: nameParts.join(' | ') || employeeId,
    isSystem: false,
  };
}

function parseLegacyChangeLine(line) {
  const text = String(line || '').trim();
  const fromTo = text.match(/^(.*?):\s*From\s*["']?(.*?)["']?\s+To\s*["']?(.*?)["']?$/i);
  if (fromTo) {
    return { field: fromTo[1].trim(), oldVal: fromTo[2] || '(empty)', newVal: fromTo[3] || '(empty)' };
  }
  const changed = text.match(/^Changed\s+(.*?)\s+from\s*["']?(.*?)["']?\s+to\s*["']?(.*?)["']?$/i);
  if (changed) {
    return { field: changed[1].trim(), oldVal: changed[2] || '(empty)', newVal: changed[3] || '(empty)' };
  }
  const handler = text.match(/^(.*?)\s+updated status from\s*["']?(.*?)["']?\s+to\s*["']?(.*?)["']?$/i);
  if (handler) {
    return { field: `Handler Status (${handler[1].trim()})`, oldVal: handler[2] || '(empty)', newVal: handler[3] || '(empty)' };
  }
  const initialHandler = text.match(/^(.*?)\s+set initial status to\s*["']?(.*?)["']?$/i);
  if (initialHandler) {
    return { field: `Handler Status (${initialHandler[1].trim()})`, oldVal: '(empty)', newVal: initialHandler[2] || '(empty)' };
  }
  return null;
}

function parseLogChanges(log) {
  const logType = String(log.LogType || '').toUpperCase();
  if (logType === 'COMMENT') return [];
  if (['FIELD_CHANGE', 'STATUS_CHANGE'].includes(logType) && log.FieldName && (log.OldValue != null || log.NewValue != null)) {
    if (isHiddenLogField(log.FieldName)) return [];
    return [{
      field: log.FieldName,
      oldVal: log.OldValue || '(empty)',
      newVal: log.NewValue || '(empty)',
    }];
  }
  if (logType !== 'FIELD_CHANGE') return [];

  const knownFields = Object.keys(AUDIT_FIELD_LOCATIONS);
  const entries = [];
  let currentField = '';
  let currentLines = [];
  const flush = () => {
    if (!currentField) return;
    const text = currentLines.join('\n');
    const marker = `${currentField}: From "`;
    const valueStart = text.indexOf(marker) + marker.length;
    const separatorIndex = text.indexOf('" To "', valueStart);
    if (separatorIndex >= marker.length) {
      const oldVal = text.slice(valueStart, separatorIndex);
      const newVal = text.slice(separatorIndex + 6).replace(/"\s*$/, '').trim();
      entries.push({ field: currentField, oldVal: oldVal || '(empty)', newVal: newVal || '(empty)' });
    } else {
      currentLines.filter((line) => line.trim()).forEach((line) => entries.push({ text: line.trim() }));
    }
    currentField = '';
    currentLines = [];
  };

  String(log.Comment || '').split(/\r?\n/).forEach((line) => {
    const field = knownFields.find((name) => line.startsWith(`${name}: From "`));
    if (field) {
      flush();
      currentField = field;
      currentLines = [line];
    } else if (currentField) {
      currentLines.push(line);
    } else if (line.trim()) {
      entries.push(parseLegacyChangeLine(line) || { text: line.trim() });
    }
  });
  flush();

  if (!entries.some((entry) => entry.field) && log.FieldName) {
    const fallback = String(log.Comment || '').match(/^(.*?):\s*From\s*["']?(.*?)["']?\s+To\s*["']?(.*?)["']?$/i);
    if (fallback) {
      return isHiddenLogField(fallback[1].trim())
        ? []
        : [{ field: fallback[1].trim(), oldVal: fallback[2] || '(empty)', newVal: fallback[3] || '(empty)' }];
    }
  }
  return entries.filter((entry) => (entry.field && !isHiddenLogField(entry.field)) || entry.text);
}

function hasOnlyHiddenLogChanges(log, parsedChanges) {
  if (String(log.LogType || '').toUpperCase() !== 'FIELD_CHANGE') return false;
  if (parsedChanges.length > 0) return false;
  if (isHiddenLogField(log.FieldName)) return true;
  const lines = String(log.Comment || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return false;
  return lines.every((line) => {
    const match = line.match(/^([^:]+):/);
    return Boolean(match && isHiddenLogField(match[1]));
  });
}

function EditIssueDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const encryptedId = searchParams.get('id') || '';
  const id = encryptedId ? decryptId(encryptedId) : null;
  const from = searchParams.get('from') === 'history' ? 'history' : 'view';
  const backParam = searchParams.get('back');
  const returnPath = from === 'history' ? '/mg_major_issues/history' : '/mg_major_issues/view';
  const detailsPath = encryptedId
    ? `/mg_major_issues/details?id=${encodeURIComponent(encryptedId)}&from=${from}`
    : returnPath;
  const backPath = backParam === 'history'
    ? '/mg_major_issues/history'
    : backParam === 'view'
      ? '/mg_major_issues/view'
      : detailsPath;
  const { isLoading: isAccessLoading, hasAccess } = useAccessCheck(2034);
  const { isLoading: isAdminLoading, hasAccess: isAdmin } = useAdminAccessCheck(2034);
  const { currentUser, allUsers, dropdowns } = useIssues();
  const storedAuth = typeof window !== 'undefined' ? getStoredAuth() : null;
  const currentEmpId = String(currentUser?.EmployeeId || storedAuth?.employeeId || '');
  const currentRole = String(currentUser?.role || currentUser?.Position || storedAuth?.role || '').trim().toUpperCase();
  const isPPC = currentRole === 'PPC';
  const userOptions = useMemo(
    () => allUsers.map((user) => ({
      EmployeeId: String(user.EmployeeId),
      Username: user.Username || user.FullName || String(user.EmployeeId),
      label: `${user.EmployeeId} - ${user.Username || user.FullName || ''}`,
      value: String(user.EmployeeId),
    })),
    [allUsers]
  );

  const [savedIssue, setSavedIssue] = useState({});
  const [issue, setIssue] = useState({});
  const [originalHeadIds, setOriginalHeadIds] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [logs, setLogs] = useState([]);
  const [handlers, setHandlers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('activity');
  const [detailsWidth, setDetailsWidth] = useState(35);
  const [isResizing, setIsResizing] = useState(false);
  const [saving, setSaving] = useState('');
  const [saveFeedback, setSaveFeedback] = useState({});
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [comment, setComment] = useState('');
  const [commentFiles, setCommentFiles] = useState([]);
  const [commentLogId, setCommentLogId] = useState(null);
  const [postingComment, setPostingComment] = useState(false);
  const [logFilter, setLogFilter] = useState('comments');
  const [ppcTaskStatusDraft, setPpcTaskStatusDraft] = useState('');
  const [raisedByStatusDraft, setRaisedByStatusDraft] = useState('');
  const [handlerStatusDrafts, setHandlerStatusDrafts] = useState({});
  const [handlerTargetDatesDraft, setHandlerTargetDatesDraft] = useState({});
  const [handlerGivenTargetsDraft, setHandlerGivenTargetsDraft] = useState({});
  const [confirmTaskStatus, setConfirmTaskStatus] = useState(null);
  const layoutRef = useRef(null);
  const commentFileRef = useRef(null);
  const attachmentFileRef = useRef(null);
  const saveFeedbackTimers = useRef({});

  useEffect(() => () => {
    Object.values(saveFeedbackTimers.current).forEach((timer) => clearTimeout(timer));
  }, []);

  function setSaveFeedbackFor(key, feedback) {
    clearTimeout(saveFeedbackTimers.current[key]);
    setSaveFeedback((current) => ({ ...current, [key]: feedback }));
    if (feedback === 'success') {
      saveFeedbackTimers.current[key] = setTimeout(() => {
        setSaveFeedback((current) => ({ ...current, [key]: 'idle' }));
        delete saveFeedbackTimers.current[key];
      }, 3000);
    } else {
      delete saveFeedbackTimers.current[key];
    }
  }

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
        const [issueResponse, attachmentResponse, logResponse, handlerResponse] = await Promise.all([
          fetch(`/api/issues/get?id=${encodeURIComponent(id)}`),
          fetch(`/api/issues/attachments?${query}`),
          fetch(`/api/issues/logs?${query}`),
          fetch(`/api/issues/handler-status?${query}`),
        ]);
        if (!issueResponse.ok) throw new Error('Unable to load issue details.');
        if (!attachmentResponse.ok || !logResponse.ok || !handlerResponse.ok) {
          throw new Error('Unable to load attachments or issue history.');
        }
        const [issueData, attachmentData, logData, handlerData] = await Promise.all([
          issueResponse.json(),
          attachmentResponse.json(),
          logResponse.json(),
          handlerResponse.json(),
        ]);
        if (!issueData) throw new Error('The requested issue was not found.');
        if (cancelled) return;
        const normalized = normalizeIssueRecord(issueData);
        setSavedIssue(normalized);
        setIssue(normalized);
        setOriginalHeadIds(String(normalized.ResponsibleSectionHeadId || '').split(',').map((value) => value.trim()).filter(Boolean));
        setPpcTaskStatusDraft(normalized.TaskCompletionStatusByPPC || '');
        setRaisedByStatusDraft(normalized.TaskCompletionStatusByRaisedBy || '');
        const initialHandlerDrafts = {};
        const initialTargetDrafts = {};
        const initialGivenDrafts = {};
        (Array.isArray(handlerData) ? handlerData : []).forEach((item) => {
          const empKey = String(item.HandlerEmpId || '').trim().toUpperCase();
          if (empKey) {
            initialHandlerDrafts[empKey] = item.Status || 'Open';
            initialTargetDrafts[empKey] = dateValue(item.ExpectedTargetDate || normalized.ExpectedTargetDate);
            initialGivenDrafts[empKey] = dateValue(item.HandlerGivenTarget || normalized.HandlerGivenTarget);
          }
        });
        setHandlerStatusDrafts(initialHandlerDrafts);
        setHandlerTargetDatesDraft(initialTargetDrafts);
        setHandlerGivenTargetsDraft(initialGivenDrafts);
        setAttachments(Array.isArray(attachmentData) ? attachmentData : []);
        setLogs(Array.isArray(logData) ? logData : []);
        setHandlers(Array.isArray(handlerData) ? handlerData : []);
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || 'Unable to load issue.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadIssue();
    return () => {
      cancelled = true;
    };
  }, [hasAccess, id, isAccessLoading, returnPath, router]);

  useEffect(() => {
    if (!isResizing) return undefined;
    const handleMove = (event) => {
      const bounds = layoutRef.current?.getBoundingClientRect();
      if (!bounds || !bounds.width) return;
      const nextWidth = ((bounds.right - event.clientX) / bounds.width) * 100;
      setDetailsWidth(Math.max(25, Math.min(45, nextWidth)));
    };
    const handleUp = () => setIsResizing(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isResizing]);

  const issueNumber = savedIssue?.IssueNumber || issue?.IssueNumber || '';
  const draftHeadIdText = issue?.ResponsibleSectionHeadId || '';
  const savedHeadIdText = savedIssue?.ResponsibleSectionHeadId || '';
  const assignedHeadIds = useMemo(
    () => String(draftHeadIdText).split(',').map((value) => value.trim()).filter(Boolean),
    [draftHeadIdText]
  );
  const savedAssignedHeadIds = useMemo(
    () => String(savedHeadIdText).split(',').map((value) => value.trim()).filter(Boolean),
    [savedHeadIdText]
  );
  const isAssignedHead = Boolean(currentEmpId && savedAssignedHeadIds.some((value) => value.toUpperCase() === currentEmpId.toUpperCase()));
  const isRaisedPerson = Boolean(currentEmpId && String(savedIssue?.RaisedPersonId || '').trim().toUpperCase() === currentEmpId.toUpperCase());
  const issueDetailsComplete = Boolean(
    savedIssue?.IssueNumber && savedIssue?.DateRaised && savedIssue?.TimeRaised && savedIssue?.RaisedSection && savedIssue?.SubSection &&
    savedIssue?.RaisedPersonId && savedIssue?.TypeOfRequest && savedIssue?.Description && savedIssue?.EffectsOn &&
    savedIssue?.ResponsibleSection && savedIssue?.FirstLevelInformedId
  );
  const submissionKey = String(savedIssue?.SubmissionStatus || '').trim().toLowerCase();
  const isPpcSubmitted = Boolean(issueDetailsComplete && submissionKey === 'submitted');
  const isTerminalSubmission = Boolean(submissionKey === 'solved' || submissionKey === 'terminated' || submissionKey === 'rejected');
  const isPpcClosed = isDoneTaskStatus(savedIssue?.TaskCompletionStatusByPPC);
  const isRaisedByClosed = isDoneTaskStatus(savedIssue?.TaskCompletionStatusByRaisedBy);
  const allHandlersClosed = savedAssignedHeadIds.length > 0 && savedAssignedHeadIds.every((employeeId) => {
    const status = handlers.find((handler) => String(handler.HandlerEmpId || '').toUpperCase() === employeeId.toUpperCase())?.Status;
    return isDoneTaskStatus(status);
  });
  const isClosed = Boolean(isTerminalSubmission || (isPpcClosed && allHandlersClosed && isRaisedByClosed));
  const savedSequenceMode = String(savedIssue?.HandlerSequenceMode || 'Individual').trim().toLowerCase() === 'sequence' ? 'Sequence' : 'Individual';
  const draftSequenceMode = String(issue?.HandlerSequenceMode || 'Individual').trim().toLowerCase() === 'sequence' ? 'Sequence' : 'Individual';
  const activeSequenceEmpId = useMemo(() => {
    if (savedSequenceMode !== 'Sequence' || !isPpcSubmitted) return '';
    return savedAssignedHeadIds.find((employeeId) => {
      const status = handlers.find((handler) => String(handler.HandlerEmpId || '').toUpperCase() === employeeId.toUpperCase())?.Status;
      return !isDoneTaskStatus(status);
    }) || '';
  }, [savedSequenceMode, isPpcSubmitted, savedAssignedHeadIds, handlers]);
  const myHandlerRecord = handlers.find(
    (handler) => String(handler.HandlerEmpId || '').trim().toUpperCase() === currentEmpId.toUpperCase()
  );
  const isMyHandlerClosed = Boolean(
    isAssignedHead && isDoneTaskStatus(myHandlerRecord?.Status)
  );
  const isHandlerTurn = Boolean(
    isAssignedHead && (
      savedSequenceMode !== 'Sequence' ||
      (activeSequenceEmpId && activeSequenceEmpId.toUpperCase() === currentEmpId.toUpperCase())
    )
  );
  const isWaitingSequenceTurn = Boolean(isAssignedHead && isPpcSubmitted && !allHandlersClosed && !isMyHandlerClosed && !isHandlerTurn);
  const isHandlerUnlocked = isPpcSubmitted;
  const isUserTaskClosed = Boolean(
    !isAdmin && (
      isClosed ||
      (isPPC && isPpcClosed && !isAssignedHead && !isRaisedPerson) ||
      (isAssignedHead && !isPPC && !isRaisedPerson && (isMyHandlerClosed || isWaitingSequenceTurn)) ||
      (isRaisedPerson && !isPPC && !isAssignedHead && isRaisedByClosed)
    )
  );
  const userClosedLockReason = isMyHandlerClosed
    ? 'You have closed or terminated your task status. Editing is locked.'
    : isWaitingSequenceTurn
      ? 'Waiting for previous handler in sequence to close.'
      : isPpcClosed && isPPC
        ? 'You have closed or terminated PPC task status. Editing is locked.'
        : isRaisedByClosed && isRaisedPerson
          ? 'You have closed or terminated the issue. Editing is locked.'
          : 'Issue is closed. Changes are locked.';
  const isRelatedParticipant = Boolean(isPPC || isAssignedHead || isRaisedPerson);
  const hasActiveRoleAccess = Boolean(
    (isPPC && !isPpcClosed) ||
    (isAssignedHead && !isMyHandlerClosed && isHandlerTurn) ||
    (isRaisedPerson && !isRaisedByClosed)
  );
  const canEditDetails = Boolean(
    isAdmin || (!isClosed && !isUserTaskClosed && hasActiveRoleAccess && (isPPC || isAssignedHead && (!isPpcSubmitted || isHandlerTurn) || isRaisedPerson))
  );
  const canEditPpc = Boolean(isAdmin || (!isClosed && !isPpcClosed && isPPC && issueDetailsComplete));
  const canEditHandler = Boolean(isAdmin || (isHandlerUnlocked && !isClosed && !isMyHandlerClosed && isHandlerTurn));
  const canEditPpcTaskStatus = Boolean(isAdmin || (isPpcSubmitted && allHandlersClosed && !isPpcClosed && !isClosed && isPPC));
  const canEditRaisedByStatus = Boolean(isAdmin || (isPpcSubmitted && allHandlersClosed && isPpcClosed && !isRaisedByClosed && !isClosed && isRaisedPerson));
  const canUploadAttachments = Boolean(
    isAdmin || (isPpcSubmitted && !isClosed && !isUserTaskClosed && hasActiveRoleAccess)
  );
  const canPostComment = Boolean(
    isAdmin || (isPpcSubmitted && !isClosed && !isUserTaskClosed && hasActiveRoleAccess)
  );
  const ppcLockReason = isClosed
    ? 'Issue is closed.'
    : isPpcClosed && isPPC
      ? 'You have closed PPC task status. Editing is locked.'
      : !issueDetailsComplete
        ? 'Complete issue details before editing PPC review.'
        : !isPPC
          ? 'Only PPC can edit PPC review.'
          : 'PPC review is not available.';
  const ppcStatusLockReason = isAdmin
    ? ''
    : isClosed
      ? 'Issue is closed. Changes are locked.'
      : isUserTaskClosed
        ? userClosedLockReason
        : submissionKey === 'rejected'
          ? 'PPC review was rejected.'
          : submissionKey === 'solved'
            ? 'PPC has already solved this issue.'
            : submissionKey === 'terminated'
              ? 'PPC terminated this issue.'
              : !isPpcSubmitted
                ? issueDetailsComplete ? 'PPC review must be submitted first.' : 'Issue details must be saved first.'
                : '';
  const handlerLockReason = ppcStatusLockReason ||
    (isMyHandlerClosed ? 'You have closed your task status. Editing is locked.' : '') ||
    (isWaitingSequenceTurn ? 'Waiting for previous handler in sequence to complete and close.' : '') ||
    (!isAssignedHead ? 'Only assigned section heads can update handler work.' : '');
  const taskStatusLockReason = isAdmin
    ? ''
    : isClosed
      ? 'Issue is closed. Changes are locked.'
      : isUserTaskClosed
        ? userClosedLockReason
        : !isPpcSubmitted
          ? 'PPC review must be submitted first.'
          : !allHandlersClosed
            ? 'All assigned handlers must close their tasks before PPC can close PPC Status.'
            : !isPpcClosed && !isPPC
              ? 'Only PPC can update PPC task status.'
              : isPpcClosed && !isRaisedPerson
                ? 'Waiting for the raised person to close Raised By Status.'
                : '';
  const attachmentLockReason = isAdmin
    ? ''
    : !isRelatedParticipant
      ? 'Only the Raised Person, PPC, Assigned Section Heads, or Admin can upload attachments.'
      : ppcStatusLockReason || (!hasActiveRoleAccess ? userClosedLockReason : 'You do not have permission to upload attachments.');
  const commentLockReason = isAdmin
    ? ''
    : !isRelatedParticipant
      ? 'Only the Raised Person, PPC, Assigned Section Heads, or Admin can post comments.'
      : ppcStatusLockReason || (!hasActiveRoleAccess ? userClosedLockReason : 'Work notes are unavailable for this issue.');

  const sortedLogs = useMemo(
    () => [...logs].sort((a, b) => new Date(b.CreatedAt || 0) - new Date(a.CreatedAt || 0)),
    [logs]
  );
  const groupedLogs = useMemo(() => {
    const grouped = [];
    sortedLogs.forEach((log) => {
      const logType = String(log.LogType || '').toUpperCase();
      const parsedChanges = parseLogChanges(log);
      if (hasOnlyHiddenLogChanges(log, parsedChanges)) return;
      const previous = grouped[grouped.length - 1];
      const sameFieldChange = previous &&
        logType === 'FIELD_CHANGE' &&
        String(previous.LogType || '').toUpperCase() === 'FIELD_CHANGE' &&
        previous.CreatedBy === log.CreatedBy &&
        Math.abs(new Date(previous.CreatedAt).getTime() - new Date(log.CreatedAt).getTime()) < 5000;
      if (sameFieldChange) {
        previous.historyChanges.push(...parsedChanges);
        if (log.Comment) previous.Comment = [previous.Comment, log.Comment].filter(Boolean).join('\n');
      } else {
        grouped.push({
          ...log,
          historyChanges: parsedChanges,
          createSnapshot: logType === 'CREATE' ? parseCreateLogComment(log.Comment) : null,
        });
      }
    });
    return grouped;
  }, [sortedLogs]);
  const shownLogs = useMemo(
    () => logFilter === 'all' ? groupedLogs : logFilter === 'comments'
      ? groupedLogs.filter((log) => String(log.LogType).toUpperCase() === 'COMMENT')
      : groupedLogs.filter((log) => String(log.LogType).toUpperCase() !== 'COMMENT'),
    [groupedLogs, logFilter]
  );
  const sortedAttachments = useMemo(
    () => sortAttachmentsByStage(attachments, savedAssignedHeadIds),
    [attachments, savedAssignedHeadIds]
  );
  const savedHandlerTargetDates = useMemo(() => {
    const map = {};
    handlers.forEach((item) => {
      const empKey = String(item.HandlerEmpId || '').trim().toUpperCase();
      if (empKey && item.ExpectedTargetDate) map[empKey] = dateValue(item.ExpectedTargetDate);
    });
    return map;
  }, [handlers]);
  const formAttachments = useMemo(
    () => sortedAttachments.filter((item) => String(item.Tab || '').toUpperCase() === 'FORM'),
    [sortedAttachments]
  );
  const ppcAttachments = useMemo(
    () => sortedAttachments.filter((item) => String(item.Tab || '').toUpperCase() === 'PPC'),
    [sortedAttachments]
  );
  const handlerAttachments = useMemo(
    () => sortedAttachments.filter((item) => String(item.Tab || '').toUpperCase() === 'HANDLER'),
    [sortedAttachments]
  );
  const taskHandlerAttachments = useMemo(
    () => sortedAttachments.filter((item) => String(item.Tab || '').toUpperCase() === 'TASK_HANDLER'),
    [sortedAttachments]
  );
  const headName = (employeeId) => {
    const user = allUsers.find((item) => String(item.EmployeeId).toUpperCase() === String(employeeId).toUpperCase());
    return user?.Username || user?.FullName || employeeId;
  };
  const getUserTag = () => currentEmpId
    ? `${currentEmpId} | ${currentUser?.Username || storedAuth?.fullName || currentEmpId}`
    : 'System';

  function updateIssue(field, value) {
    setIssue((current) => ({ ...current, [field]: value }));
  }

  async function refreshHistory(syncDraftKeys = null) {
    const targetId = savedIssue?.Id || issue?.Id;
    if (!targetId) return;
    const query = `issueId=${encodeURIComponent(targetId)}`;
    const [issueResponse, logResponse, attachmentResponse, handlerResponse] = await Promise.all([
      fetch(`/api/issues/get?id=${encodeURIComponent(targetId)}`),
      fetch(`/api/issues/logs?${query}`),
      fetch(`/api/issues/attachments?${query}`),
      fetch(`/api/issues/handler-status?${query}`),
    ]);
    if (!issueResponse.ok || !logResponse.ok || !attachmentResponse.ok || !handlerResponse.ok) {
      throw new Error('Unable to refresh issue history.');
    }
    const [issueData, nextLogs, nextAttachments, nextHandlers] = await Promise.all([
      issueResponse.json(),
      logResponse.json(),
      attachmentResponse.json(),
      handlerResponse.json(),
    ]);
    if (issueData) {
      const normalized = normalizeIssueRecord(issueData);
      setSavedIssue(normalized);
      setOriginalHeadIds(String(normalized.ResponsibleSectionHeadId || '').split(',').map((value) => value.trim()).filter(Boolean));
      if (Array.isArray(syncDraftKeys) && syncDraftKeys.length) {
        setIssue((current) => {
          const next = { ...current };
          syncDraftKeys.forEach((fieldKey) => {
            next[fieldKey] = normalized[fieldKey];
          });
          return next;
        });
      }
    }
    setLogs(Array.isArray(nextLogs) ? nextLogs : []);
    setAttachments(Array.isArray(nextAttachments) ? nextAttachments : []);
    setHandlers(Array.isArray(nextHandlers) ? nextHandlers : []);
  }

  async function saveFields(key, payload, successMessage, fieldsRequired = []) {
    if (saving) return;
    const missing = fieldsRequired.filter((field) => !String(payload[field] ?? '').trim());
    if (missing.length) {
      setSaveFeedbackFor(key, 'error');
      toast.error(`Please complete: ${missing.join(', ')}`);
      return;
    }
    setSaving(key);
    setSaveFeedbackFor(key, 'loading');
    try {
      const targetId = savedIssue?.Id || issue.Id;
      const nextIssue = { ...savedIssue, ...payload };
      nextIssue.TaskCompletionPeriod = periodBetween(nextIssue.ExpectedTargetDate, nextIssue.ActualTaskCompletionDate);
      const response = await fetch('/api/issues/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...nextIssue, Id: targetId, UserTag: getUserTag() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to save issue changes.');
      setSaveFeedbackFor(key, 'success');
      toast.success(successMessage);
      try {
        await refreshHistory([
          ...Object.keys(payload),
          'PpcSubmittedAt',
          'TaskCompletionPeriod',
          'UpdatedBy',
          'UpdatedAt',
          'ResponsibleSectionHeadId',
          'ResponsibleSectionHeadName',
        ]);
      } catch (refreshError) {
        console.error('Issue saved but history refresh failed:', refreshError);
        toast.error('Issue saved, but history could not be refreshed.');
      }
      return true;
    } catch (saveError) {
      setSaveFeedbackFor(key, 'error');
      toast.error(saveError.message || 'Unable to save changes.');
      return false;
    } finally {
      setSaving('');
    }
  }

  async function syncHandlerOrders(orderedIds, targetDateMap = handlerTargetDatesDraft) {
    const targetIssueId = savedIssue?.Id || issue?.Id;
    if (!targetIssueId || !orderedIds?.length) return [];
    const response = await fetch('/api/issues/handler-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issueId: targetIssueId,
        issueNumber,
        userTag: getUserTag(),
        orders: orderedIds.map((empId, index) => ({
          handlerEmpId: empId,
          handlerName: headName(empId),
          order: index + 1,
          expectedTargetDate: targetDateMap[String(empId || '').trim().toUpperCase()] || null,
        })),
      }),
    }).catch(() => null);
    if (!response || !response.ok) return [];
    const result = await response.json().catch(() => ({}));
    return Array.isArray(result.data) ? result.data : [];
  }

  function resolveAllowedHeadIds(selectedIds) {
    const allowedIds = isAdmin
      ? selectedIds
      : [...originalHeadIds, ...selectedIds].filter(
          (value, index, values) => values.findIndex((item) => item.toUpperCase() === value.toUpperCase()) === index
        );
    return selectedIds
      .filter((value) => allowedIds.some((idVal) => idVal.toUpperCase() === value.toUpperCase()))
      .concat(allowedIds.filter((value) => !selectedIds.some((idVal) => idVal.toUpperCase() === value.toUpperCase())));
  }

  async function saveIssueDetails() {
    if (!canEditDetails) {
      toast.error('You do not have permission to edit issue details.');
      return;
    }
    const selectedIds = canEditPpc ? assignedHeadIds : [...originalHeadIds];
    const orderedAllowedIds = resolveAllowedHeadIds(selectedIds);
    const selectedNames = orderedAllowedIds.map(headName).join(', ');
    const saved = await saveFields(
      'details',
      {
        ...issue,
        ResponsibleSectionHeadId: orderedAllowedIds.join(', '),
        ResponsibleSectionHeadName: selectedNames,
        DateRaised: dateValue(issue.DateRaised),
        TimeRaised: timeValue(issue.TimeRaised),
      },
      'Issue details saved.',
      ['IssueNumber', 'DateRaised', 'TimeRaised', 'RaisedSection', 'SubSection', 'RaisedPersonId', 'TypeOfRequest', 'Description', 'EffectsOn', 'ResponsibleSection', 'FirstLevelInformedId']
    );
    if (saved) {
      if (canEditPpc && orderedAllowedIds.length) {
        await syncHandlerOrders(orderedAllowedIds, handlerTargetDatesDraft);
      }
      await refreshHistory().catch(() => {});
    }
  }

  async function savePpcReview() {
    if (!canEditPpc) {
      toast.error(ppcLockReason);
      return;
    }
    const orderedAllowedIds = resolveAllowedHeadIds(assignedHeadIds);
    const subKey = String(issue.SubmissionStatus || '').trim().toLowerCase();
    if (subKey === 'submitted' && orderedAllowedIds.length === 0) {
      toast.error('Please assign at least one Responsible Section Head before submitting.');
      return;
    }
    if (subKey === 'submitted') {
      const missingDates = orderedAllowedIds.filter(
        (empId) => !String(handlerTargetDatesDraft[String(empId || '').trim().toUpperCase()] || '').trim()
      );
      if (missingDates.length > 0) {
        toast.error(`Please select an Expected Target Date for: ${missingDates.map(headName).join(', ')}`);
        return;
      }
    }
    if ((subKey === 'solved' || subKey === 'terminated') && orderedAllowedIds.length > 0) {
      toast.error(`Remove all assigned handlers before setting Submission Status to ${issue.SubmissionStatus}.`);
      return;
    }
    const assignedDates = orderedAllowedIds
      .map((empId) => String(handlerTargetDatesDraft[String(empId || '').trim().toUpperCase()] || '').trim())
      .filter(Boolean)
      .sort();
    const summaryExpectedDate = assignedDates.length
      ? assignedDates[assignedDates.length - 1]
      : dateValue(savedIssue.ExpectedTargetDate);
    const selectedNames = orderedAllowedIds.map(headName).join(', ');
    const saved = await saveFields(
      'ppc',
      {
        PriorityCategory: issue.PriorityCategory,
        ExpectedTargetDate: summaryExpectedDate,
        SubmissionStatus: issue.SubmissionStatus,
        ResponsibleSectionHeadId: orderedAllowedIds.join(', '),
        ResponsibleSectionHeadName: selectedNames,
        HandlerSequenceMode: draftSequenceMode,
      },
      'PPC review saved.',
      ['PriorityCategory', 'SubmissionStatus']
    );
    if (saved) {
      if (orderedAllowedIds.length) {
        const synced = await syncHandlerOrders(orderedAllowedIds, handlerTargetDatesDraft);
        synced.forEach((item) => {
          const empKey = String(item.HandlerEmpId || '').trim().toUpperCase();
          if (empKey && item.ExpectedTargetDate) {
            setHandlerTargetDatesDraft((curr) => ({ ...curr, [empKey]: dateValue(item.ExpectedTargetDate) }));
          }
        });
        await refreshHistory().catch(() => {});
      }
    }
  }

  function updateAssigneesDraft(nextIds) {
    if (!canEditPpc) {
      toast.error('You do not have permission to update assignees.');
      return;
    }
    const cleanIds = nextIds.filter(Boolean);
    const selectedNames = cleanIds.map(headName).join(', ');
    setIssue((current) => ({
      ...current,
      ResponsibleSectionHeadId: cleanIds.join(', '),
      ResponsibleSectionHeadName: selectedNames,
    }));
  }

  function handleReorderAssignees(nextIds) {
    if (draftSequenceMode !== 'Sequence') return;
    if (!canEditPpc) {
      toast.error('You do not have permission to reorder assignees.');
      return;
    }
    updateAssigneesDraft(nextIds);
  }

  function handleToggleAssignee(user, shouldAdd) {
    const targetId = String(user?.EmployeeId || '').trim();
    if (!targetId) return;
    const targetKey = targetId.toUpperCase();
    if (shouldAdd) {
      if (String(savedIssue?.RaisedPersonId || '').trim().toUpperCase() === targetKey) {
        toast.error('Raised person cannot be added as a responsible section head.');
        return;
      }
      if (assignedHeadIds.some((idVal) => idVal.toUpperCase() === targetKey)) return;
      updateAssigneesDraft([...assignedHeadIds, targetId]);
      return;
    }
    if (!isAdmin && originalHeadIds.some((idVal) => idVal.toUpperCase() === targetKey)) {
      toast.error('Saved assignees cannot be removed.');
      return;
    }
    updateAssigneesDraft(assignedHeadIds.filter((idVal) => idVal.toUpperCase() !== targetKey));
  }

  function handleRemoveAssignee(empId) {
    if (!isAdmin) {
      toast.error('Assignees cannot be removed.');
      return;
    }
    const nextIds = assignedHeadIds.filter((idVal) => idVal.toUpperCase() !== String(empId).trim().toUpperCase());
    updateAssigneesDraft(nextIds);
  }

  async function uploadFile(file, tab, externalId = null) {
    const base64Data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
      reader.readAsDataURL(file);
    });
    const response = await fetch('/api/issues/attachments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issueId: issue.Id,
        issueNumber,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        base64Data,
        userTag: getUserTag(),
        tab,
        externalId,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Unable to upload ${file.name}.`);
    return result;
  }

  function selectFiles(event, setter, multiple = false) {
    const files = Array.from(event.currentTarget.files || []);
    const valid = files.filter((file) => file.size > 0 && file.size <= 20 * 1024 * 1024);
    if (valid.length !== files.length) toast.error('Each file must be between 1 byte and 20MB.');
    if (valid.length) {
      setter((current) => multiple
        ? [...current, ...valid.filter((file) => !current.some((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified))]
        : [valid[0]]);
    }
    event.currentTarget.value = '';
  }

  async function uploadAttachments(event) {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!files.length) return;
    if (!canUploadAttachments) {
      toast.error(attachmentLockReason);
      return;
    }
    if (files.some((file) => !file.size || file.size > 20 * 1024 * 1024)) {
      toast.error('Each file must be between 1 byte and 20MB.');
      return;
    }
    setUploading(true);
    try {
      for (const file of files) await uploadFile(file, 'ATTACHMENT');
      await refreshHistory();
      toast.success('Attachments uploaded.');
    } catch (uploadError) {
      toast.error(uploadError.message || 'Unable to upload attachments.');
    } finally {
      setUploading(false);
    }
  }

  async function uploadSectionFiles(files, tab, allowed = true, denyMessage = 'You do not have permission to upload files here.') {
    if (!files?.length) return;
    if (!allowed) {
      toast.error(denyMessage);
      return;
    }
    setUploading(true);
    try {
      const externalId = tab === 'ATTACHMENT' ? null : issue.Id;
      for (const file of files) await uploadFile(file, tab, externalId);
      await refreshHistory();
      toast.success('Files uploaded.');
    } catch (uploadError) {
      toast.error(uploadError.message || 'Unable to upload files.');
    } finally {
      setUploading(false);
    }
  }

  async function deleteAttachment(attachment) {
    const attTab = String(attachment?.Tab || 'ATTACHMENT').toUpperCase();
    const canDeleteThis =
      isAdmin ||
      (attTab === 'FORM' && canEditDetails) ||
      (attTab === 'PPC' && canEditPpc) ||
      (attTab === 'HANDLER' && canEditHandler) ||
      (attTab === 'TASK_PPC' && canEditPpcTaskStatus) ||
      (attTab === 'TASK_HANDLER' && canEditHandler && (!currentEmpId || extractUploaderEmpId(attachment?.CreatedBy) === currentEmpId.toUpperCase() || Number(attachment?.External_Id) === Number(myHandlerRecord?.Id))) ||
      ((attTab === 'ATTACHMENT' || attTab === 'LOGS') && canUploadAttachments);
    if (!canDeleteThis || !window.confirm(`Delete "${attachment.FileName}"?`)) return;
    setDeletingId(attachment.Id);
    try {
      const response = await fetch('/api/issues/attachments', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attachmentId: attachment.Id, issueId: issue.Id, issueNumber, userTag: getUserTag() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to delete attachment.');
      await refreshHistory();
      toast.success('Attachment deleted.');
    } catch (deleteError) {
      toast.error(deleteError.message || 'Unable to delete attachment.');
    } finally {
      setDeletingId(null);
    }
  }

  async function postComment() {
    if (!canPostComment || (!comment.trim() && commentFiles.length === 0)) return;
    setPostingComment(true);
    try {
      let logId = commentLogId;
      if (!logId) {
        const response = await fetch('/api/issues/logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            issueId: issue.Id,
            issueNumber,
            logType: 'COMMENT',
            comment: comment.trim() || 'Attachments',
            userTag: getUserTag(),
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Unable to post comment.');
        logId = Number(result.logId);
        if (!Number.isSafeInteger(logId) || logId < 1) throw new Error('Comment saved without a log ID.');
        setCommentLogId(logId);
      }
      for (const file of commentFiles) {
        await uploadFile(file, 'LOGS', logId);
        setCommentFiles((current) => current.filter((pending) => pending !== file));
      }
      setComment('');
      setCommentLogId(null);
      await refreshHistory();
      toast.success('Comment posted.');
    } catch (postError) {
      toast.error(postError.message || 'Unable to post comment.');
    } finally {
      setPostingComment(false);
    }
  }

  async function uploadHandlerVerificationFiles(files, handler, allowed) {
    if (!files?.length) return;
    if (!allowed) {
      toast.error(handlerLockReason || 'You do not have permission to attach verification files here.');
      return;
    }
    setUploading(true);
    try {
      let targetExternalId = handler?.Id ? Number(handler.Id) : null;
      if (!targetExternalId) {
        const synced = await syncHandlerOrders(savedAssignedHeadIds, handlerTargetDatesDraft);
        const match = synced.find(
          (item) => String(item.HandlerEmpId || '').trim().toUpperCase() === String(handler?.HandlerEmpId || '').trim().toUpperCase()
        );
        targetExternalId = match?.Id ? Number(match.Id) : Number(savedIssue?.Id || issue.Id);
      }
      for (const file of files) await uploadFile(file, 'TASK_HANDLER', targetExternalId);
      await refreshHistory();
      toast.success('Verification files uploaded.');
    } catch (uploadError) {
      toast.error(uploadError.message || 'Unable to upload verification files.');
    } finally {
      setUploading(false);
    }
  }

  async function saveHandlerStatus(handler, status, givenTargetDate = '') {
    if (saving) return false;
    const empKey = String(handler?.HandlerEmpId || '').trim().toUpperCase();
    if (!isAdmin && (!isHandlerUnlocked || isClosed || isMyHandlerClosed || !isHandlerTurn || empKey !== currentEmpId.toUpperCase())) {
      toast.error(isMyHandlerClosed || isWaitingSequenceTurn ? userClosedLockReason : 'Only the active assigned section head (after PPC submission) can update this status.');
      return false;
    }
    const handlerIndex = savedAssignedHeadIds.findIndex(
      (idVal) => idVal.toUpperCase() === empKey
    );
    const effectiveGivenTarget = String(givenTargetDate || handlerGivenTargetsDraft[empKey] || dateValue(handler?.HandlerGivenTarget) || '').trim();
    const feedbackKey = `handlerStatus:${empKey}`;
    setSaving(feedbackKey);
    setSaveFeedbackFor(feedbackKey, 'loading');
    try {
      const response = await fetch('/api/issues/handler-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueId: savedIssue?.Id || issue.Id,
          issueNumber,
          handlerEmpId: handler.HandlerEmpId,
          handlerName: handler.HandlerName || headName(handler.HandlerEmpId),
          status,
          handlerOrder: handlerIndex >= 0 ? handlerIndex + 1 : null,
          handlerGivenTarget: effectiveGivenTarget || null,
          userTag: getUserTag(),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to update handler status.');
      setHandlerStatusDrafts((current) => ({ ...current, [empKey]: status }));
      if (effectiveGivenTarget) {
        setHandlerGivenTargetsDraft((current) => ({ ...current, [empKey]: effectiveGivenTarget }));
      }
      setSaveFeedbackFor(feedbackKey, 'success');
      await refreshHistory();
      toast.success('Handler task updated.');
      return true;
    } catch (statusError) {
      setSaveFeedbackFor(feedbackKey, 'error');
      toast.error(statusError.message || 'Unable to update handler status.');
      return false;
    } finally {
      setSaving('');
    }
  }

  async function executeSavePpcTaskStatus(value) {
    const ok = await saveFields('taskStatus', { TaskCompletionStatusByPPC: value }, 'PPC task status saved.');
    if (ok) setPpcTaskStatusDraft(value);
    return ok;
  }

  async function executeSaveRaisedByStatus(value) {
    const ok = await saveFields(
      'raisedByStatus',
      {
        TaskCompletionStatusByRaisedBy: value,
        RaisedByStatusEmpId: currentEmpId,
        RaisedByStatusName: headName(currentEmpId),
      },
      'Raised by task status saved.'
    );
    if (ok) setRaisedByStatusDraft(value);
    return ok;
  }

  function requestSavePpcTaskStatus() {
    if (!canEditPpcTaskStatus) {
      toast.error(taskStatusLockReason || 'You do not have permission to update PPC status.');
      return;
    }
    const nextValue = String(ppcTaskStatusDraft || '').trim();
    if (!nextValue) {
      toast.error('Please select a PPC task status.');
      return;
    }
    if (isDoneTaskStatus(nextValue)) {
      setConfirmTaskStatus({
        kind: 'ppc',
        value: nextValue,
        title: `Confirm ${nextValue} — PPC Task Status`,
        description: `Are you sure you want to set PPC Task Status to "${nextValue}"? Once saved, PPC editing access will be disabled.`,
      });
      return;
    }
    executeSavePpcTaskStatus(nextValue);
  }

  function requestSaveRaisedByStatus() {
    if (!canEditRaisedByStatus) {
      toast.error(taskStatusLockReason || 'You do not have permission to update Raised By status.');
      return;
    }
    const nextValue = String(raisedByStatusDraft || '').trim();
    if (!nextValue) {
      toast.error('Please select a Raised By status.');
      return;
    }
    if (isDoneTaskStatus(nextValue)) {
      setConfirmTaskStatus({
        kind: 'raisedBy',
        value: nextValue,
        title: `Confirm ${nextValue} — Raised By Status`,
        description: `Are you sure you want to set Raised By Status to "${nextValue}"? Once saved, task editing access will be disabled.`,
      });
      return;
    }
    executeSaveRaisedByStatus(nextValue);
  }

  function requestSaveHandlerStatus(handler) {
    const empKey = String(handler?.HandlerEmpId || '').trim().toUpperCase();
    const nextValue = String(handlerStatusDrafts[empKey] ?? handler?.Status ?? 'Open').trim();
    const givenTarget = String(handlerGivenTargetsDraft[empKey] ?? dateValue(handler?.HandlerGivenTarget) ?? '').trim();
    if (!givenTarget) {
      toast.error('Please enter Handler Given Target Date first.');
      return;
    }
    if (!nextValue) {
      toast.error('Please select a handler status.');
      return;
    }
    if (isDoneTaskStatus(nextValue)) {
      const targetName = handler?.HandlerName || headName(handler?.HandlerEmpId);
      setConfirmTaskStatus({
        kind: 'handler',
        value: nextValue,
        givenTarget,
        handler,
        title: `Confirm ${nextValue} — Handler Status`,
        description: `Are you sure you want to set ${targetName}'s status to "${nextValue}"? Once saved, Actual Completion Date will record today's date and handler editing access will be disabled.`,
      });
      return;
    }
    saveHandlerStatus(handler, nextValue, givenTarget);
  }

  async function handleConfirmTaskStatusSave() {
    if (!confirmTaskStatus || saving) return;
    const { kind, value, handler, givenTarget } = confirmTaskStatus;
    let ok = false;
    if (kind === 'ppc') {
      ok = await executeSavePpcTaskStatus(value);
    } else if (kind === 'raisedBy') {
      ok = await executeSaveRaisedByStatus(value);
    } else if (kind === 'handler' && handler) {
      ok = await saveHandlerStatus(handler, value, givenTarget);
    }
    if (ok) setConfirmTaskStatus(null);
  }

  const handleLabels = ['Open', 'In Progress', 'Closed', 'Terminated'];
  const detailsPanel = (
    <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card shadow-xs lg:col-start-3 lg:row-start-1 lg:flex lg:h-full lg:min-h-0 lg:flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <FileText className="size-3.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xs font-bold leading-tight">Issue Details</h2>
            <p className="truncate text-[9px] text-muted-foreground">{issueNumber}</p>
          </div>
        </div>
        {canEditDetails && (
          <SaveActionButton
            onClick={saveIssueDetails}
            disabled={Boolean(saving) || uploading}
            feedback={saveFeedback.details || 'idle'}
            label="Save"
            compact
            className="shrink-0"
          />
        )}
      </div>
      <div className="@container min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          <StatCard icon={ShieldCheck} label="Status" value={isClosed ? (isTerminalSubmission ? savedIssue.SubmissionStatus : savedIssue.TaskCompletionStatusByRaisedBy || 'Closed') : savedIssue.SubmissionStatus || 'Open'} />
          <StatCard icon={CalendarDays} label="Target date" value={dateLabel(savedIssue.ExpectedTargetDate)} />
        </div>
        {!canEditDetails && !isAdmin && (
          <div className="flex items-start gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1.5 text-[10px] text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-3 shrink-0" />
            <span>{isClosed ? 'Issue is closed. Details are read-only.' : isUserTaskClosed ? userClosedLockReason : 'You can view these details, but do not have edit access.'}</span>
          </div>
        )}
        <div className="grid grid-cols-1 gap-1.5 @xs:grid-cols-2 @2xl:grid-cols-3">
          <Field label="Issue Number">
            <ReadValue value={issue.IssueNumber} />
          </Field>
          <Field label="Date Raised">
            {isAdmin
              ? <input type="date" value={dateValue(issue.DateRaised)} onChange={(event) => updateIssue('DateRaised', event.target.value)} className={INPUT_CLASS} />
              : <ReadValue value={dateLabel(issue.DateRaised)} />}
          </Field>
          <Field label="Raised Time">
            <ReadValue value={timeValue(issue.TimeRaised)} />
          </Field>
          <Field label="Raised Section">
            {isAdmin ? <Combobox className="h-7 text-[11px]" options={dropdowns.RaisedSection || []} value={issue.RaisedSection || ''} onChange={(value) => updateIssue('RaisedSection', value)} /> : <ReadValue value={issue.RaisedSection} />}
          </Field>
          <Field label="Sub Section">
            {isAdmin ? <Combobox className="h-7 text-[11px]" options={dropdowns.SubSection || []} value={issue.SubSection || ''} onChange={(value) => updateIssue('SubSection', value)} /> : <ReadValue value={issue.SubSection} />}
          </Field>
          <Field label="Raised Person">
            {isAdmin
              ? (
                <Combobox
                  className="h-7 text-[11px]"
                  options={userOptions}
                  value={
                    userOptions.find(
                      (item) => String(item.value).trim().toUpperCase() === String(issue.RaisedPersonId || '').trim().toUpperCase()
                    )?.value || String(issue.RaisedPersonId || '')
                  }
                  onChange={(value) => {
                    const user = allUsers.find((item) => String(item.EmployeeId) === value);
                    setIssue((current) => ({
                      ...current,
                      RaisedPersonId: value,
                      RaisedPersonName: user?.Username || user?.FullName || '',
                    }));
                  }}
                  placeholder="Select raised person"
                />
              )
              : <ReadValue value={issue.RaisedPersonName ? `${issue.RaisedPersonName} (${issue.RaisedPersonId || ''})` : issue.RaisedPersonId} />}
          </Field>
          <Field label="Type of Request">
            {isAdmin ? <Combobox className="h-7 text-[11px]" options={dropdowns.TypeOfRequest || []} value={issue.TypeOfRequest || ''} onChange={(value) => updateIssue('TypeOfRequest', value)} /> : <ReadValue value={issue.TypeOfRequest} />}
          </Field>
          <Field label="Effects On">
            {isAdmin ? <Combobox className="h-7 text-[11px]" options={dropdowns.EffectsOn || []} value={issue.EffectsOn || ''} onChange={(value) => updateIssue('EffectsOn', value)} /> : <ReadValue value={issue.EffectsOn} />}
          </Field>
          <Field label="Description" wide>
            {isAdmin
              ? <textarea value={issue.Description || ''} onChange={(event) => updateIssue('Description', event.target.value)} rows={3} className={`${INPUT_CLASS} h-auto max-h-28 min-h-14 resize-y overflow-y-auto py-1.5`} />
              : <ReadValue value={issue.Description} multiline />}
          </Field>
          <Field label="Responsible Section">
            {isAdmin ? <Combobox className="h-7 text-[11px]" options={dropdowns.ResponsibleSection || []} value={issue.ResponsibleSection || ''} onChange={(value) => updateIssue('ResponsibleSection', value)} /> : <ReadValue value={issue.ResponsibleSection} />}
          </Field>
          <Field label="First Level Contact">
            {isAdmin
              ? <Combobox className="h-7 text-[11px]" options={userOptions} value={String(issue.FirstLevelInformedId || '')} onChange={(value) => {
                const user = allUsers.find((item) => String(item.EmployeeId) === value);
                setIssue((current) => ({ ...current, FirstLevelInformedId: value, FirstLevelInformedName: user?.Username || user?.FullName || '' }));
              }} placeholder="Select contact" />
              : <ReadValue value={issue.FirstLevelInformedName ? `${issue.FirstLevelInformedName} (${issue.FirstLevelInformedId || ''})` : issue.FirstLevelInformedId} />}
          </Field>
          <Field label="Responsible Section Head" wide>
            <AssignedHeadsCard
              assignedIds={assignedHeadIds}
              lockedIds={isAdmin ? [] : originalHeadIds}
              allUsers={allUsers}
              handlers={handlers}
              raisedPersonId={savedIssue.RaisedPersonId || ''}
              canAdd={canEditPpc}
              canRemove={isAdmin}
              canReorder={canEditPpc && draftSequenceMode === 'Sequence'}
              showTargetDate
              canEditTargetDate={canEditPpc}
              targetDates={canEditPpc ? handlerTargetDatesDraft : savedHandlerTargetDates}
              onTargetDateChange={(empId, val) => setHandlerTargetDatesDraft((curr) => ({ ...curr, [String(empId || '').trim().toUpperCase()]: val }))}
              sequenceMode={canEditPpc ? draftSequenceMode : savedSequenceMode}
              activeSequenceEmpId={activeSequenceEmpId}
              saving={saving === 'details' || saving === 'ppc'}
              onToggle={handleToggleAssignee}
              onRemove={handleRemoveAssignee}
              onReorder={handleReorderAssignees}
            />
          </Field>
        </div>
        {(isAssignedHead || isPPC || isRaisedPerson || isAdmin) && (
          <div className="space-y-1.5 rounded-lg border border-border/80 bg-muted/20 p-2">
            <p className="text-[10px] font-semibold text-foreground">Quick Task Status</p>
            <div className="grid grid-cols-1 gap-1.5 @xs:grid-cols-2">
              {isAssignedHead && (() => {
                const empKey = currentEmpId.toUpperCase();
                const myHandler = handlers.find(
                  (item) => String(item.HandlerEmpId || '').trim().toUpperCase() === empKey
                ) || {
                  HandlerEmpId: currentEmpId,
                  HandlerName: headName(currentEmpId),
                  Status: 'Open',
                };
                const myDraft = handlerStatusDrafts[empKey] ?? myHandler.Status ?? 'Open';
                const myGivenDraft = handlerGivenTargetsDraft[empKey] ?? dateValue(myHandler.HandlerGivenTarget) ?? '';
                const canUpdateMyStatus = Boolean(isAdmin || (isHandlerUnlocked && !isClosed && !isMyHandlerClosed && isHandlerTurn));
                const quickHint = !canUpdateMyStatus && !isClosed
                  ? (isMyHandlerClosed ? 'Locked after closing or terminating.' : isWaitingSequenceTurn ? 'Waiting for previous handler.' : 'Unlocks after PPC submits.')
                  : '';
                return (
                  <div className="space-y-1.5 rounded-md border border-border/60 bg-background/60 p-1.5 @xs:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[9.5px] text-muted-foreground">
                      <span>PPC Target: <strong className="text-foreground">{dateLabel(myHandler.ExpectedTargetDate)}</strong></span>
                      {myHandler.ActualCompletionDate && (
                        <span>Completed: <strong className="text-foreground">{dateLabel(myHandler.ActualCompletionDate)}</strong>{myHandler.CompletionPeriod ? ` (${myHandler.CompletionPeriod})` : ''}</span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 @xs:grid-cols-2">
                      <Field label="Given Target Date">
                        <input
                          type="date"
                          value={myGivenDraft}
                          disabled={!canUpdateMyStatus || Boolean(saving)}
                          onChange={(event) => setHandlerGivenTargetsDraft((current) => ({ ...current, [empKey]: event.target.value }))}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label="Your Task Status">
                        <StatusSelectWithSave
                          options={handleLabels}
                          value={myDraft}
                          disabled={!canUpdateMyStatus || Boolean(saving)}
                          saveDisabled={!myDraft}
                          feedback={saveFeedback[`handlerStatus:${empKey}`] || 'idle'}
                          onChange={(status) => setHandlerStatusDrafts((current) => ({ ...current, [empKey]: status }))}
                          onSave={() => requestSaveHandlerStatus(myHandler)}
                          placeholder="Update your status"
                          compact
                        />
                      </Field>
                    </div>
                    {quickHint && <p className="text-[9px] text-muted-foreground">{quickHint}</p>}
                  </div>
                );
              })()}
              {(isPPC || isAdmin) && (
                <Field
                  label="PPC Task Status"
                  hint={!canEditPpcTaskStatus && !isClosed ? (isPpcClosed ? 'Locked after closing or terminating.' : !allHandlersClosed ? 'Unlocks after all handlers finish.' : 'Submit PPC Review first.') : undefined}
                >
                  <StatusSelectWithSave
                    options={dropdowns.TaskCompletionStatusByPPC || handleLabels}
                    value={ppcTaskStatusDraft}
                    disabled={!canEditPpcTaskStatus || Boolean(saving)}
                    saveDisabled={!ppcTaskStatusDraft}
                    feedback={saveFeedback.taskStatus || 'idle'}
                    onChange={(value) => setPpcTaskStatusDraft(value)}
                    onSave={requestSavePpcTaskStatus}
                    placeholder="Select PPC status"
                    compact
                  />
                </Field>
              )}
              {(isRaisedPerson || isAdmin) && (
                <Field
                  label="Raised By Status"
                  hint={!canEditRaisedByStatus && !isClosed ? (isRaisedByClosed ? 'Issue closed.' : 'Unlocks after PPC finishes status.') : undefined}
                >
                  <StatusSelectWithSave
                    options={dropdowns.TaskCompletionStatusByPPC || handleLabels}
                    value={raisedByStatusDraft}
                    disabled={!canEditRaisedByStatus || Boolean(saving)}
                    saveDisabled={!raisedByStatusDraft}
                    feedback={saveFeedback.raisedByStatus || 'idle'}
                    onChange={(value) => setRaisedByStatusDraft(value)}
                    onSave={requestSaveRaisedByStatus}
                    placeholder="Select final status"
                    compact
                  />
                </Field>
              )}
            </div>
          </div>
        )}
        <div className="border-t border-border/70 pt-2">
          <SectionAttachmentBox
            title="Issue Detail Files (Optional)"
            description="Initial report attachments (optional)."
            files={formAttachments}
            canUpload={canEditDetails}
            canDelete={canEditDetails}
            uploading={uploading}
            deletingId={deletingId}
            onUpload={(files) => uploadSectionFiles(files, 'FORM', canEditDetails, 'You do not have permission to attach files here.')}
            onDelete={deleteAttachment}
            compact
          />
        </div>
      </div>
    </section>
  );

  if (isAccessLoading || isAdminLoading || loading) {
    return <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin text-primary" />Loading edit workspace…</div>;
  }
  if (!hasAccess) return null;
  if (error || !issue.Id) {
    return (
      <main className="mx-auto mt-8 max-w-lg rounded-xl border border-border bg-card p-5 text-center [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed">
        <AlertTriangle className="mx-auto mb-2 size-6 text-destructive" />
        <h1 className="text-sm font-semibold">Could not open this issue</h1>
        <p className="mt-1 text-xs text-muted-foreground">{error || 'Issue not found.'}</p>
        <button type="button" onClick={() => router.push(returnPath)} className="mt-4 rounded-lg border border-border px-3 py-2 text-xs hover:bg-muted">Back to issues</button>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full min-w-0 space-y-2 p-2 [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={() => router.push(backPath)} aria-label="Back" className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <ArrowLeft className="size-3.5" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="truncate text-sm font-bold tracking-tight">Issue {issueNumber}</h1>
              <span className={`rounded-full px-1.5 py-0.2 text-[9px] font-semibold ${isClosed ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>{isClosed ? 'Closed' : 'Open'}</span>
              {isAdmin && <span className="rounded-full bg-primary/10 px-1.5 py-0.2 text-[9px] font-semibold text-primary">Admin</span>}
            </div>
            <p className="truncate text-[10px] text-muted-foreground">{issue.Description || 'Issue edit workspace'}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span className="hidden items-center gap-1 sm:inline-flex"><CalendarDays className="size-3" />Raised {dateLabel(issue.DateRaised)}</span>
          <span className="rounded border border-border px-1.5 py-0.5 text-[10px]">ID #{issue.Id}</span>
        </div>
      </header>

      <div
        ref={layoutRef}
        className="grid min-w-0 grid-cols-1 gap-2 lg:h-[calc(100dvh-8rem)] lg:min-h-[460px] lg:grid-cols-[minmax(0,var(--workspace-width))_6px_minmax(320px,var(--details-width))] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch lg:gap-0"
        style={{ '--workspace-width': `${100 - detailsWidth}fr`, '--details-width': `${detailsWidth}fr` }}
      >
        {detailsPanel}
        <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card shadow-xs lg:col-start-1 lg:row-start-1 lg:flex lg:h-full lg:min-h-0 lg:flex-col">
          <nav className="flex gap-1 overflow-x-auto border-b border-border/70 bg-muted/20 p-1" aria-label="Issue edit sections">
            {TABS.map(({ id: tabId, label, icon: Icon }) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-[10px] font-semibold transition-colors sm:px-2.5 ${activeTab === tabId ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:bg-background hover:text-foreground'}`}
              >
                <Icon className="size-3" />
                <span>{label}</span>
                {tabId === 'attachments' && <span className="rounded-full bg-background/20 px-1 text-[9px]">{attachments.length}</span>}
                {tabId === 'activity' && <span className="rounded-full bg-background/20 px-1 text-[9px]">{logs.length}</span>}
              </button>
            ))}
          </nav>
          <div className={activeTab === 'activity' ? '@container flex min-h-0 flex-1 flex-col overflow-hidden p-2.5 sm:p-3' : '@container min-h-0 flex-1 space-y-2.5 overflow-y-auto p-2.5 sm:p-3'}>
            {activeTab === 'activity' && (
              <section className="flex min-h-0 flex-1 flex-col gap-2">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-bold">Activity & Conversation</h2>
                    <p className="text-[10px] text-muted-foreground">Comments, issue creation, and field changes appear in the history.</p>
                  </div>
                  <div className="flex rounded-md border border-border bg-background p-0.5">
                    {[['comments', 'Comments'], ['activity', 'Activity'], ['all', 'All']].map(([value, label]) => (
                      <button key={value} type="button" onClick={() => setLogFilter(value)} className={`rounded px-2 py-0.5 text-[10px] font-semibold ${logFilter === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="shrink-0 rounded-lg border border-border bg-background/70 p-2">
                    {!canPostComment && <p className="mb-1.5 flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300"><AlertTriangle className="size-3" />{commentLockReason}</p>}
                    <textarea value={comment} onChange={(event) => setComment(event.target.value)} disabled={!canPostComment || postingComment || Boolean(commentLogId)} rows={2} placeholder="Write a comment or attach files…" className="w-full resize-y rounded-md border border-border bg-card p-2 text-[11px] outline-none focus:border-primary disabled:opacity-60" />
                    <input ref={commentFileRef} type="file" multiple className="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.gif,.webp,.bmp" disabled={!canPostComment || postingComment} onChange={(event) => selectFiles(event, setCommentFiles, true)} />
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      <button type="button" onClick={() => commentFileRef.current?.click()} disabled={!canPostComment || postingComment} className="inline-flex h-6 items-center gap-1 rounded-md border border-border px-2 text-[10px] font-semibold hover:bg-muted disabled:opacity-50"><Plus className="size-3" />Attach files</button>
                      <button type="button" onClick={postComment} disabled={!canPostComment || postingComment || (!comment.trim() && !commentFiles.length)} className="inline-flex h-6 items-center gap-1 rounded-md bg-primary px-2.5 text-[10px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">{postingComment ? <Loader2 className="size-3 animate-spin" /> : <MessageSquare className="size-3" />}Post comment</button>
                    </div>
                    {commentFiles.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {commentFiles.map((file) => <span key={`${file.name}-${file.lastModified}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted/30 py-1 pl-2 pr-1 text-[10px]"><Paperclip className="size-3 shrink-0 text-primary" /><span className="max-w-40 truncate">{file.name}</span><button type="button" onClick={() => setCommentFiles((current) => current.filter((item) => item !== file))} disabled={postingComment} aria-label={`Remove ${file.name}`}><X className="size-3" /></button></span>)}
                    </div>
                    )}
                  </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 max-lg:max-h-[55dvh]">
                  {shownLogs.length ? (
                    <div className="relative space-y-3 pl-6 pr-1 before:absolute before:bottom-3 before:left-2.5 before:top-3 before:w-0.5 before:bg-border/60">
                      {shownLogs.map((log) => {
                        const logType = String(log.LogType || 'ACTIVITY').toUpperCase();
                        const isComment = logType === 'COMMENT';
                        const isFieldChange = logType === 'FIELD_CHANGE';
                        const isStatusChange = logType === 'STATUS_CHANGE';
                        const actor = parseLogUser(log.CreatedBy);
                        const isCurrentUser = Boolean(currentEmpId && actor.employeeId && actor.employeeId.toUpperCase() === currentEmpId.toUpperCase());
                        const linkedFiles = isComment
                          ? attachments.filter((file) => String(file.Tab || '').toUpperCase() === 'LOGS' && Number(file.External_Id) === Number(log.Id))
                          : [];
                        const linkedImages = linkedFiles.filter(isImageAttachment);
                        const linkedOtherFiles = linkedFiles.filter((file) => !isImageAttachment(file));
                        const attachment = logType === 'ATTACHMENT'
                          ? attachments.find((file) => file.FilePath === log.NewValue || file.FileName === log.FieldName)
                          : null;
                        const isAttachmentDeleted = logType === 'ATTACHMENT' && /delete/i.test(`${log.Comment || ''} ${log.FieldName || ''}`);
                        const attachmentStageTab = logType === 'ATTACHMENT' ? (log.OldValue || attachment?.Tab || '') : '';
                        const attachmentStage = attachmentStageTab
                          ? getAttachmentStage(attachmentStageTab, attachment || { Tab: attachmentStageTab, CreatedBy: log.CreatedBy }, savedAssignedHeadIds)
                          : null;
                        const attachmentUrl = logType === 'ATTACHMENT' && !isAttachmentDeleted ? (log.NewValue || attachment?.FilePath || '') : '';
                        const attachmentIsImage = Boolean(attachmentUrl && isImageAttachment(attachment || attachmentUrl));
                        const typeColor = isComment
                          ? 'border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                          : isFieldChange
                            ? 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : logType === 'ATTACHMENT'
                              ? 'border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                              : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
                        const MarkerIcon = isComment ? MessageSquare : actor.isSystem ? Activity : isFieldChange ? History : User;
                        const changes = log.historyChanges || [];
                        const createSnapshot = log.createSnapshot || { message: '', fields: [] };
                        const createGroups = createSnapshot.fields.reduce((groups, field) => {
                          const [tabName, sectionName] = getAuditFieldLocation(field.field);
                          let group = groups.find((item) => item.tabName === tabName && item.sectionName === sectionName);
                          if (!group) {
                            group = { tabName, sectionName, fields: [] };
                            groups.push(group);
                          }
                          group.fields.push(field);
                          return groups;
                        }, []);
                        const createIssueNumber = createSnapshot.message.match(/#([^\s]+)/)?.[1] || log.IssueNumber;
                        const plainText = logType === 'CREATE'
                          ? ''
                          : logType === 'ATTACHMENT'
                          ? log.Comment || (attachment ? `Attached file: ${attachment.FileName}` : log.FieldName || 'Attachment updated')
                          : (isFieldChange || isStatusChange) && changes.some((change) => change.field)
                            ? ''
                            : log.Comment || (log.FieldName ? `${log.FieldName}: ${log.OldValue || '—'} → ${log.NewValue || '—'}` : log.NewValue || 'Issue updated');

                        return (
                          <article key={log.Id} className="group relative">
                            <span className="absolute -left-6 top-1 flex size-5 items-center justify-center rounded-full border border-border bg-background shadow-sm">
                              <MarkerIcon className="size-3 text-primary" />
                            </span>
                            <div className="space-y-2 rounded-xl border border-border/70 bg-background/60 p-3 transition-colors hover:border-primary/40">
                              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className={`flex size-8 shrink-0 items-center justify-center rounded-full border ${actor.isSystem ? 'border-border bg-muted text-muted-foreground' : isCurrentUser ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600' : 'border-primary/20 bg-primary/10 text-primary'}`}>
                                    {actor.isSystem ? <Activity className="size-4" /> : <UserRound className="size-4" />}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="truncate text-xs font-semibold">{actor.name}</span>
                                      {isCurrentUser && <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600">You</span>}
                                    </div>
                                    {actor.employeeId && <span className="font-mono text-[9px] text-muted-foreground">{actor.employeeId}</span>}
                                  </div>
                                </div>
                                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                  {attachmentStage && (
                                    <span className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${attachmentStage.badgeClass}`}>{attachmentStage.label}</span>
                                  )}
                                  <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${typeColor}`}>{logType}</span>
                                  <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="size-3" />{dateTimeLabel(log.CreatedAt)}</span>
                                </div>
                              </header>

                              {logType === 'CREATE' ? (
                                <div className="space-y-3 pt-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/20 bg-sky-500/5 px-3 py-2.5">
                                    <div>
                                      <p className="text-sm font-semibold">Issue created</p>
                                      <p className="text-[11px] text-muted-foreground">
                                        {createGroups.length ? 'Initial record details' : createSnapshot.message || 'The issue record was created.'}
                                      </p>
                                    </div>
                                    {createIssueNumber && <span className="rounded-md border border-sky-500/20 bg-background/70 px-2.5 py-1 font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">#{createIssueNumber}</span>}
                                  </div>
                                  {createGroups.map((group) => (
                                    <section key={`${group.tabName}-${group.sectionName}`} className="overflow-hidden rounded-lg border border-border/60">
                                      <div className="border-b border-border/50 bg-muted/30 px-3 py-2">
                                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{group.tabName} · {group.sectionName}</span>
                                      </div>
                                      <dl className="grid grid-cols-1 gap-2 p-2 @lg:grid-cols-2 @4xl:grid-cols-3">
                                        {group.fields.map((field) => (
                                          <div key={field.field} className={`min-w-0 rounded-md bg-muted/20 px-2.5 py-2 ${field.field === 'Description' ? '@lg:col-span-2 @4xl:col-span-3' : ''}`}>
                                            <dt className="text-[10px] font-medium text-muted-foreground">{field.field}</dt>
                                            <dd className={`mt-0.5 break-words text-xs font-medium text-foreground ${field.field === 'Description' ? 'max-h-40 overflow-y-auto whitespace-pre-wrap' : 'whitespace-pre-wrap'}`}>
                                              {field.value && field.value.toLowerCase() !== 'none' ? field.value : '—'}
                                            </dd>
                                          </div>
                                        ))}
                                      </dl>
                                    </section>
                                  ))}
                                </div>
                              ) : changes.length > 0 && (
                                <div className="space-y-2 pt-1">
                                  {changes.map((change, index) => change.field ? (
                                    <div key={`${change.field}-${index}`} className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-2.5">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold">{change.field}</span>
                                        <span className="rounded-full border border-primary/20 bg-primary/5 px-2 py-0.5 text-[9px] font-medium text-primary">{getAuditFieldLocation(change.field).join(' · ')}</span>
                                      </div>
                                      <div className="grid min-w-0 grid-cols-1 gap-2 @sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @sm:items-center">
                                        <div className="flex min-w-0 items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-2 text-destructive">
                                          <span className="w-9 shrink-0 pt-0.5 text-[9px] font-semibold uppercase tracking-wide">From</span>
                                          <span className={`block min-w-0 flex-1 whitespace-pre-wrap break-words text-[11px] line-through ${change.field === 'Description' ? 'max-h-32 overflow-y-auto' : ''}`}>{change.oldVal || '(empty)'}</span>
                                        </div>
                                        <ArrowRight className="mx-auto hidden size-4 shrink-0 text-muted-foreground @sm:block" />
                                        <div className="flex min-w-0 items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2 text-emerald-700 dark:text-emerald-300">
                                          <span className="w-9 shrink-0 pt-0.5 text-[9px] font-semibold uppercase tracking-wide">To</span>
                                          <span className={`block min-w-0 flex-1 whitespace-pre-wrap break-words text-[11px] font-semibold ${change.field === 'Description' ? 'max-h-32 overflow-y-auto' : ''}`}>{change.newVal || '(empty)'}</span>
                                        </div>
                                      </div>
                                    </div>
                                  ) : (
                                    <p key={`text-${index}`} className="whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">{change.text}</p>
                                  ))}
                                </div>
                              )}
                              {plainText && <p className="whitespace-pre-wrap break-words pt-1 text-xs leading-relaxed text-foreground">{plainText}</p>}
                              {linkedImages.length > 0 && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {linkedImages.map((file) => (
                                    <a key={file.Id} href={file.FilePath} target="_blank" rel="noopener noreferrer" title={file.FileName} className="block overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/50">
                                      <Image src={file.FilePath} alt={file.FileName || 'Comment image'} width={160} height={112} unoptimized className="h-16 w-24 object-cover" />
                                    </a>
                                  ))}
                                </div>
                              )}
                              {linkedOtherFiles.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {linkedOtherFiles.map((file) => (
                                    <a key={file.Id} href={file.FilePath} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1.5 text-[10px] hover:border-primary/40 hover:text-primary">
                                      <Paperclip className="size-3 shrink-0" />
                                      <span className="max-w-48 truncate">{file.FileName}</span>
                                    </a>
                                  ))}
                                </div>
                              )}
                              {attachmentIsImage && attachmentUrl && (
                                <a href={attachmentUrl} target="_blank" rel="noopener noreferrer" title={log.FieldName || 'Attachment image'} className="block w-fit overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/50">
                                  <Image src={attachmentUrl} alt={log.FieldName || 'Attachment image'} width={160} height={112} unoptimized className="h-16 w-24 object-cover" />
                                </a>
                              )}
                              {!attachmentIsImage && attachmentUrl && (
                                <a href={attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1.5 text-[10px] hover:border-primary/40 hover:text-primary">
                                  <Paperclip className="size-3 shrink-0" />
                                  <span>{attachment?.FileName || log.FieldName || 'Open attachment'}</span>
                                </a>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : <p className="rounded-xl border border-dashed border-border px-3 py-8 text-center text-xs text-muted-foreground">No {logFilter === 'comments' ? 'comments' : 'activity'} to show.</p>}
                </div>
              </section>
            )}

            {activeTab === 'ppc' && (
              <section className="space-y-2">
                <div className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-md bg-violet-500/10 text-violet-600"><ClipboardCheck className="size-3.5" /></span><div><h2 className="text-xs font-bold">PPC Review</h2><p className="text-[10px] text-muted-foreground">Priority, handler assignment with per-user target dates, and submission state.</p></div></div>
                {!canEditPpc && !isAdmin && <p className="flex items-center gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-200"><AlertTriangle className="size-3 shrink-0" />{ppcLockReason}</p>}
                <div className="grid grid-cols-1 gap-2 @lg:grid-cols-2 @4xl:grid-cols-3">
                  <Field label="Priority Category">{canEditPpc ? <Combobox className="h-7 text-[11px]" options={dropdowns.PriorityCategory || []} value={issue.PriorityCategory || ''} onChange={(value) => updateIssue('PriorityCategory', value)} /> : <ReadValue value={savedIssue.PriorityCategory} />}</Field>
                  <Field label="Submission Status">{canEditPpc ? <Combobox className="h-7 text-[11px]" options={dropdowns.SubmissionStatus || []} value={issue.SubmissionStatus || ''} onChange={(value) => updateIssue('SubmissionStatus', value)} /> : <ReadValue value={savedIssue.SubmissionStatus} />}</Field>
                  <Field label="Submitted At"><ReadValue value={dateTimeLabel(savedIssue.PpcSubmittedAt || savedIssue.ppcsubmittedat)} /></Field>
                  <Field label="Handler Execution Mode" wide>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {['Individual', 'Sequence'].map((mode) => {
                        const activeMode = canEditPpc ? draftSequenceMode : savedSequenceMode;
                        const isSelected = activeMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            disabled={!canEditPpc || Boolean(saving)}
                            onClick={() => updateIssue('HandlerSequenceMode', mode)}
                            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                              isSelected
                                ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                            }`}
                          >
                            <span className={`size-2 rounded-full border ${isSelected ? 'border-primary-foreground bg-primary-foreground' : 'border-muted-foreground/50'}`} />
                            <span>{mode}</span>
                          </button>
                        );
                      })}
                      <span className="text-[10px] text-muted-foreground">
                        {(canEditPpc ? draftSequenceMode : savedSequenceMode) === 'Sequence' ? 'Handlers work & close strictly in order (drag to reorder).' : 'All assigned handlers can work & close independently.'}
                      </span>
                    </div>
                  </Field>
                </div>
                <AssignedHeadsCard
                  assignedIds={assignedHeadIds}
                  lockedIds={isAdmin ? [] : originalHeadIds}
                  allUsers={allUsers}
                  handlers={handlers}
                  raisedPersonId={savedIssue.RaisedPersonId || ''}
                  canAdd={canEditPpc}
                  canRemove={isAdmin}
                  canReorder={canEditPpc && draftSequenceMode === 'Sequence'}
                  showTargetDate
                  canEditTargetDate={canEditPpc}
                  targetDates={canEditPpc ? handlerTargetDatesDraft : savedHandlerTargetDates}
                  onTargetDateChange={(empId, val) => setHandlerTargetDatesDraft((curr) => ({ ...curr, [String(empId || '').trim().toUpperCase()]: val }))}
                  sequenceMode={canEditPpc ? draftSequenceMode : savedSequenceMode}
                  activeSequenceEmpId={activeSequenceEmpId}
                  saving={saving === 'ppc' || saving === 'details'}
                  onToggle={handleToggleAssignee}
                  onRemove={handleRemoveAssignee}
                  onReorder={handleReorderAssignees}
                />
                <SectionAttachmentBox
                  title="Investigation Attachments (Optional)"
                  description="Optional files attached by PPC during investigation."
                  files={ppcAttachments}
                  canUpload={canEditPpc}
                  canDelete={canEditPpc}
                  uploading={uploading}
                  deletingId={deletingId}
                  onUpload={(files) => uploadSectionFiles(files, 'PPC', canEditPpc, ppcLockReason)}
                  onDelete={deleteAttachment}
                  compact
                />
                {canEditPpc && <div className="flex justify-end"><SaveActionButton onClick={savePpcReview} disabled={Boolean(saving)} feedback={saveFeedback.ppc || 'idle'} label="Save PPC review" /></div>}
              </section>
            )}

            {activeTab === 'handler' && (
              <section className="space-y-2.5">
                <div className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-md bg-sky-500/10 text-sky-600"><Wrench className="size-3.5" /></span><div><h2 className="text-xs font-bold">Handler Summary</h2><p className="text-[10px] text-muted-foreground">Read-only view of each handler&apos;s targets, actual completion date, completion days, and attachments.</p></div></div>
                {savedAssignedHeadIds.length ? (
                  <div className="grid grid-cols-1 gap-2 @lg:grid-cols-2">
                    {savedAssignedHeadIds.map((employeeId, idx) => {
                      const empKey = String(employeeId).trim().toUpperCase();
                      const handler = handlers.find((item) => String(item.HandlerEmpId || '').trim().toUpperCase() === empKey) || { HandlerEmpId: employeeId, HandlerName: headName(employeeId), Status: 'Open' };
                      const user = allUsers.find((item) => String(item.EmployeeId || '').trim().toUpperCase() === empKey);
                      const statusText = handler.Status || 'Open';
                      const stKey = statusText.trim().toLowerCase();
                      const statusBadge = stKey === 'closed'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                        : stKey.includes('terminat')
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/20'
                          : stKey === 'in progress'
                            ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/20'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20';
                      const verifFiles = taskHandlerAttachments.filter(
                        (file) =>
                          (handler.Id && Number(file.External_Id) === Number(handler.Id)) ||
                          (Number(file.External_Id) === Number(savedIssue.Id) && extractUploaderEmpId(file.CreatedBy) === empKey)
                      );
                      const actionFiles = sortedAttachments.filter((file) => {
                        const t = String(file.Tab || '').toUpperCase();
                        return (t === 'LOGS' || t === 'ATTACHMENT' || t === 'HANDLER') && extractUploaderEmpId(file.CreatedBy) === empKey;
                      });
                      const cardFiles = [...verifFiles, ...actionFiles];
                      return (
                        <article key={employeeId} className="flex h-full flex-col justify-between gap-2 rounded-lg border border-border/80 bg-background/60 p-2.5">
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2 border-b border-border/60 pb-1.5">
                              <div className="min-w-0">
                                <h3 className="truncate text-xs font-bold text-foreground">
                                  {savedSequenceMode === 'Sequence' ? `${idx + 1}. ` : ''}{user?.Username || user?.FullName || handler.HandlerName || employeeId}
                                </h3>
                                <p className="truncate text-[10px] text-muted-foreground">
                                  {employeeId}{user?.Department || user?.Position ? ` · ${user?.Department || user?.Position}` : ''}
                                </p>
                              </div>
                              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${statusBadge}`}>
                                {statusText}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                              <div className="rounded border border-border/60 bg-card/70 px-2 py-1">
                                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">PPC Expected Target</span>
                                <span className="font-medium text-foreground">{dateLabel(handler.ExpectedTargetDate)}</span>
                              </div>
                              <div className="rounded border border-border/60 bg-card/70 px-2 py-1">
                                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Handler Given Target</span>
                                <span className="font-medium text-foreground">{dateLabel(handler.HandlerGivenTarget)}</span>
                              </div>
                              <div className="rounded border border-border/60 bg-card/70 px-2 py-1">
                                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Actual Completion Date</span>
                                <span className="font-medium text-foreground">{dateLabel(handler.ActualCompletionDate)}</span>
                              </div>
                              <div className="rounded border border-border/60 bg-card/70 px-2 py-1">
                                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Completion Period</span>
                                <span className="font-medium text-foreground">{handler.CompletionPeriod || '—'}</span>
                              </div>
                            </div>
                          </div>
                          <HandlerAttachmentStrip files={cardFiles} assignedIds={savedAssignedHeadIds} />
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-[11px] text-muted-foreground">No handlers are assigned.</p>
                )}
              </section>
            )}

            {activeTab === 'taskStatus' && (
              <section className="space-y-2.5">
                <div className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600"><CheckCircle2 className="size-3.5" /></span><div><h2 className="text-xs font-bold">Task Completion Status</h2><p className="text-[10px] text-muted-foreground">Handlers set their given target date, optional verification file, and status; then PPC closes, and Raised By closes the task.</p></div></div>
                {!canEditPpcTaskStatus && !canEditRaisedByStatus && !isAdmin && taskStatusLockReason && <p className="flex items-center gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-200"><AlertTriangle className="size-3 shrink-0" />{taskStatusLockReason}</p>}
                <div className="grid grid-cols-1 gap-2 @lg:grid-cols-2">
                  <Field label="Task Completion Status by PPC" hint={!canEditPpcTaskStatus && !isClosed && !isPpcClosed ? 'Unlocks once all assigned handlers finish.' : undefined}>
                    {canEditPpcTaskStatus
                      ? (
                        <StatusSelectWithSave
                          options={dropdowns.TaskCompletionStatusByPPC || handleLabels}
                          value={ppcTaskStatusDraft}
                          disabled={Boolean(saving)}
                          saveDisabled={!ppcTaskStatusDraft}
                          feedback={saveFeedback.taskStatus || 'idle'}
                          onChange={(value) => setPpcTaskStatusDraft(value)}
                          onSave={requestSavePpcTaskStatus}
                          placeholder="Select PPC status"
                        />
                      )
                      : <ReadValue value={savedIssue.TaskCompletionStatusByPPC} />}
                  </Field>
                  <Field label="Raised By Status" hint={!canEditRaisedByStatus && !isClosed && !isRaisedByClosed ? 'Unlocks after PPC closes or terminates PPC Task Status.' : undefined}>
                    {canEditRaisedByStatus
                      ? (
                        <StatusSelectWithSave
                          options={dropdowns.TaskCompletionStatusByPPC || handleLabels}
                          value={raisedByStatusDraft}
                          disabled={Boolean(saving)}
                          saveDisabled={!raisedByStatusDraft}
                          feedback={saveFeedback.raisedByStatus || 'idle'}
                          onChange={(value) => setRaisedByStatusDraft(value)}
                          onSave={requestSaveRaisedByStatus}
                          placeholder="Select final status"
                        />
                      )
                      : <ReadValue value={savedIssue.TaskCompletionStatusByRaisedBy} />}
                  </Field>
                </div>
                <div className="space-y-2 border-t border-border/70 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[11px] font-bold">
                      Handler completion status {savedSequenceMode === 'Sequence' ? '(Sequence)' : '(Individual)'}
                    </h3>
                    {!isHandlerUnlocked && !isAdmin && (
                      <span className="text-[10px] text-amber-700 dark:text-amber-300">
                        Unlocks once PPC submits the issue
                      </span>
                    )}
                  </div>
                  {savedAssignedHeadIds.length ? <div className="grid grid-cols-1 gap-2 @lg:grid-cols-2">{savedAssignedHeadIds.map((employeeId, idx) => {
                    const empKey = String(employeeId).trim().toUpperCase();
                    const handler = handlers.find((item) => String(item.HandlerEmpId || '').trim().toUpperCase() === empKey) || { HandlerEmpId: employeeId, HandlerName: headName(employeeId), Status: 'Open' };
                    const empDraft = handlerStatusDrafts[empKey] ?? handler.Status ?? 'Open';
                    const givenDraft = handlerGivenTargetsDraft[empKey] ?? dateValue(handler.HandlerGivenTarget) ?? '';
                    const isSelf = empKey === currentEmpId.toUpperCase();
                    const isClosedSelf = isDoneTaskStatus(handler.Status);
                    const isTurn = savedSequenceMode !== 'Sequence' || (activeSequenceEmpId && activeSequenceEmpId.toUpperCase() === empKey);
                    const canUpdate = isAdmin || (isHandlerUnlocked && !isClosed && isSelf && !isClosedSelf && isTurn);
                    const handlerVerifFiles = taskHandlerAttachments.filter(
                      (file) =>
                        (handler.Id && Number(file.External_Id) === Number(handler.Id)) ||
                        (Number(file.External_Id) === Number(savedIssue.Id) && extractUploaderEmpId(file.CreatedBy) === empKey)
                    );
                    return (
                      <div key={employeeId} className="space-y-2 rounded-lg border border-border/70 bg-background/60 p-2.5">
                        <div className="flex items-center justify-between gap-1.5 border-b border-border/50 pb-1">
                          <div className="min-w-0">
                            <span className="block truncate text-[11px] font-semibold">
                              {savedSequenceMode === 'Sequence' ? `${idx + 1}. ` : ''}{headName(employeeId)}
                            </span>
                            <span className="block text-[9.5px] text-muted-foreground">
                              PPC Target: {dateLabel(handler.ExpectedTargetDate)}
                              {handler.ActualCompletionDate ? ` · Completed: ${dateLabel(handler.ActualCompletionDate)}` : ''}
                              {handler.CompletionPeriod ? ` (${handler.CompletionPeriod})` : ''}
                            </span>
                          </div>
                          <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.2 text-[9px] font-semibold">{handler.Status || 'Open'}</span>
                        </div>
                        {canUpdate ? (
                          <div className="space-y-1.5">
                            <Field label="Handler Given Target">
                              <input
                                type="date"
                                value={givenDraft}
                                disabled={Boolean(saving)}
                                onChange={(event) => setHandlerGivenTargetsDraft((current) => ({ ...current, [empKey]: event.target.value }))}
                                className={INPUT_CLASS}
                              />
                            </Field>
                            <Field label="Status">
                              <StatusSelectWithSave
                                options={handleLabels}
                                value={empDraft}
                                disabled={Boolean(saving)}
                                saveDisabled={!empDraft}
                                feedback={saveFeedback[`handlerStatus:${empKey}`] || 'idle'}
                                onChange={(status) => setHandlerStatusDrafts((current) => ({ ...current, [empKey]: status }))}
                                onSave={() => requestSaveHandlerStatus(handler)}
                                placeholder="Update status"
                                compact
                              />
                            </Field>
                          </div>
                        ) : (
                          <div className="space-y-1 text-[10px] text-muted-foreground">
                            <p>Given Target: {dateLabel(handler.HandlerGivenTarget)}</p>
                            <p>
                              {isSelf && isClosedSelf ? `Status: ${handler.Status}` : isSelf && savedSequenceMode === 'Sequence' && isHandlerUnlocked && !isTurn ? 'Waiting in sequence' : `Emp ID: ${employeeId}`}
                            </p>
                          </div>
                        )}
                        <SectionAttachmentBox
                          title="Verification Attachment (Optional)"
                          description="Optional verification file for this handler."
                          files={handlerVerifFiles}
                          canUpload={canUpdate && !uploading}
                          canDelete={canUpdate}
                          uploading={uploading}
                          deletingId={deletingId}
                          onUpload={(files) => uploadHandlerVerificationFiles(files, handler, canUpdate)}
                          onDelete={deleteAttachment}
                          compact
                        />
                      </div>
                    );
                  })}</div> : <p className="text-[11px] text-muted-foreground">No handlers are assigned.</p>}
                </div>
              </section>
            )}

            {activeTab === 'attachments' && (
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-md bg-indigo-500/10 text-indigo-600"><Paperclip className="size-3.5" /></span><div><h2 className="text-xs font-bold">All Attachments ({sortedAttachments.length})</h2><p className="text-[10px] text-muted-foreground">Ordered by Initial Report, Investigation, Action Taken, Verification, then Comments.</p></div></div>
                  {canUploadAttachments && <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md bg-primary px-2 text-[10px] font-semibold text-primary-foreground hover:bg-primary/90">{uploading ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />}Upload files<input ref={attachmentFileRef} type="file" multiple className="hidden" disabled={uploading} onChange={uploadAttachments} /></label>}
                </div>
                {!canUploadAttachments && !isAdmin && <p className="flex items-center gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-200"><AlertTriangle className="size-3 shrink-0" />{attachmentLockReason}</p>}
                {sortedAttachments.length ? <div className="grid grid-cols-1 gap-1.5 @lg:grid-cols-2 @4xl:grid-cols-3">{sortedAttachments.map((file) => {
                  const stage = getAttachmentStage(file.Tab, file, savedAssignedHeadIds);
                  const isImg = isImageAttachment(file);
                  return (
                    <article key={file.Id} className="flex min-w-0 items-center gap-2 rounded-md border border-border/70 bg-background/60 p-2">
                      {isImg ? (
                        <a href={file.FilePath} target="_blank" rel="noopener noreferrer" className="shrink-0 overflow-hidden rounded border border-border/70">
                          <Image src={file.FilePath} alt={file.FileName} width={80} height={80} unoptimized className="size-8 object-cover" />
                        </a>
                      ) : (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><FileText className="size-3.5" /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="mb-0.5 flex items-center gap-1">
                          <span className={`inline-flex rounded-full border px-1.5 py-0 text-[8.5px] font-semibold ${stage.badgeClass}`}>{stage.label}</span>
                        </div>
                        <a href={file.FilePath} target="_blank" rel="noopener noreferrer" className="block truncate text-[11px] font-semibold hover:text-primary">{file.FileName}</a>
                        <p className="mt-0.5 truncate text-[9px] text-muted-foreground">{file.CreatedBy || '—'} · {dateTimeLabel(file.CreatedAt)}</p>
                      </div>
                      {canUploadAttachments && <button type="button" onClick={() => deleteAttachment(file)} disabled={deletingId === file.Id} aria-label={`Delete ${file.FileName}`} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50">{deletingId === file.Id ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}</button>}
                    </article>
                  );
                })}</div> : <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-[11px] text-muted-foreground">No attachments have been uploaded.</p>}
              </section>
            )}

            {activeTab === 'stats' && (
              <section className="space-y-2.5">
                <div className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600"><Info className="size-3.5" /></span><div><h2 className="text-xs font-bold">Issue Summary & Audit Details</h2><p className="text-[10px] text-muted-foreground">Current state and audit metadata.</p></div></div>
                <div className="grid grid-cols-1 gap-1.5 @lg:grid-cols-2 @4xl:grid-cols-3">
                  <StatCard icon={Users} label="Assigned heads" value={savedAssignedHeadIds.length} />
                  <StatCard icon={Activity} label="History entries" value={logs.length} />
                  <StatCard icon={Paperclip} label="Attachments" value={attachments.length} />
                  <StatCard icon={CheckCircle2} label="Handler statuses completed" value={`${handlers.filter((item) => isDoneTaskStatus(item.Status)).length}/${savedAssignedHeadIds.length}`} />
                  <StatCard icon={CalendarDays} label="Expected target" value={dateLabel(savedIssue.ExpectedTargetDate)} />
                  <StatCard icon={ShieldCheck} label="PPC status" value={savedIssue.SubmissionStatus || '—'} />
                </div>
                <dl className="grid grid-cols-1 gap-1.5 rounded-lg border border-border/70 bg-background/60 p-2.5 @lg:grid-cols-2 @4xl:grid-cols-3">
                  {[['Internal ID', savedIssue.Id], ['Serial No.', savedIssue.SNo], ['Created by', savedIssue.CreatedBy], ['Created at', dateTimeLabel(savedIssue.CreatedAt)], ['Updated by', savedIssue.UpdatedBy], ['Updated at', dateTimeLabel(savedIssue.UpdatedAt)]].map(([label, value]) => <div key={label} className="border-b border-border/50 py-1"><dt className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words text-[11px]">{value || '—'}</dd></div>)}
                </dl>
              </section>
            )}
          </div>
        </section>
        <div
          role="separator"
          aria-label="Resize issue details panel"
          aria-orientation="vertical"
          onPointerDown={(event) => {
            event.preventDefault();
            setIsResizing(true);
          }}
          className="group hidden cursor-col-resize items-center justify-center rounded-full bg-transparent lg:col-start-2 lg:row-start-1 lg:flex"
        >
          <span className="h-12 w-1 rounded-full bg-muted-foreground/30 transition-colors group-hover:bg-primary/60" />
        </div>
      </div>

      <Dialog
        open={Boolean(confirmTaskStatus)}
        onOpenChange={(open) => {
          if (!open && !saving) setConfirmTaskStatus(null);
        }}
      >
        <DialogContent className="max-w-lg p-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-bold">
              <AlertTriangle className="size-4 shrink-0 text-amber-600" />
              <span>{confirmTaskStatus?.title || 'Confirm Task Status'}</span>
            </DialogTitle>
            <p className="text-xs text-muted-foreground">
              {confirmTaskStatus?.description}
            </p>
          </DialogHeader>

          <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-1.5">
              <div>
                <span className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Issue Number</span>
                <p className="font-mono text-xs font-bold text-foreground">{issue.IssueNumber || '—'}</p>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  String(confirmTaskStatus?.value || '').trim().toLowerCase().includes('terminat')
                    ? 'border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                Status: {confirmTaskStatus?.value}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <div>
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Date &amp; Time Raised</span>
                <span className="font-medium text-foreground">
                  {dateLabel(issue.DateRaised)} {timeValue(issue.TimeRaised) || ''}
                </span>
              </div>
              <div>
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Raised By</span>
                <span className="font-medium text-foreground">
                  {issue.RaisedPersonName ? `${issue.RaisedPersonName} (${issue.RaisedPersonId || ''})` : issue.RaisedPersonId || '—'}
                </span>
              </div>
              <div>
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Raised Section / Sub Section</span>
                <span className="font-medium text-foreground">
                  {issue.RaisedSection || '—'} / {issue.SubSection || '—'}
                </span>
              </div>
              <div>
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Responsible Section</span>
                <span className="font-medium text-foreground">{issue.ResponsibleSection || '—'}</span>
              </div>
              <div>
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Type / Effects On</span>
                <span className="font-medium text-foreground">
                  {issue.TypeOfRequest || '—'} / {issue.EffectsOn || '—'}
                </span>
              </div>
              <div>
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Priority / Target Date</span>
                <span className="font-medium text-foreground">
                  {issue.PriorityCategory || '—'} / {dateLabel(confirmTaskStatus?.kind === 'handler' ? (confirmTaskStatus?.handler?.ExpectedTargetDate || issue.ExpectedTargetDate) : issue.ExpectedTargetDate)}
                </span>
              </div>
              {confirmTaskStatus?.kind === 'handler' && (
                <div>
                  <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Handler Given Target</span>
                  <span className="font-medium text-foreground">
                    {dateLabel(confirmTaskStatus?.givenTarget)}
                  </span>
                </div>
              )}
              <div className="sm:col-span-2">
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Assigned Handlers</span>
                <span className="font-medium text-foreground">
                  {assignedHeadIds.length ? assignedHeadIds.map(headName).join(', ') : 'None'}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Description</span>
                <p className="max-h-24 overflow-y-auto whitespace-pre-wrap break-words rounded border border-border/60 bg-background/70 p-1.5 text-[11px] text-foreground">
                  {issue.Description || '—'}
                </p>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              disabled={Boolean(saving)}
              onClick={() => setConfirmTaskStatus(null)}
              className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={Boolean(saving)}
              onClick={handleConfirmTaskStatusSave}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                String(confirmTaskStatus?.value || '').trim().toLowerCase().includes('terminat')
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-primary hover:bg-primary/90'
              }`}
            >
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              OK, Save Status
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function HandlerAttachmentStrip({ files = [], assignedIds = [] }) {
  const stripRef = useRef(null);

  return (
    <div className="border-t border-border/50 pt-1.5">
      <p className="mb-1 text-[9.5px] font-semibold uppercase tracking-wide text-muted-foreground">
        Attachments ({files.length})
      </p>
      {files.length > 0 ? (
        <div className="flex h-[132px] items-center gap-1">
          <button
            type="button"
            aria-label="Scroll handler attachments left"
            onClick={() => stripRef.current?.scrollBy({ left: -200, behavior: 'smooth' })}
            className="hidden size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
          >
            <ChevronLeft className="size-3.5" />
          </button>
          <div
            ref={stripRef}
            className="flex min-w-0 flex-1 snap-x items-center gap-1.5 overflow-x-auto overflow-y-hidden py-1 [scrollbar-width:thin]"
          >
            {files.map((file) => {
              const stage = getAttachmentStage(file.Tab, file, assignedIds);
              const isImg = isImageAttachment(file);
              return (
                <a
                  key={file.Id || file.FilePath}
                  href={file.FilePath}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={file.FileName}
                  className="group flex h-[110px] w-28 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-md border border-border/80 bg-card p-1 transition-colors hover:border-primary/50"
                >
                  <div className="relative flex h-14 w-full items-center justify-center overflow-hidden rounded border border-border/60 bg-muted">
                    {isImg ? (
                      <Image
                        src={file.FilePath}
                        alt={file.FileName || 'Handler attachment'}
                        width={224}
                        height={112}
                        unoptimized
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-0.5 text-muted-foreground">
                        <FileText className="size-4 text-primary" />
                        <span className="max-w-20 truncate text-[8px] font-semibold uppercase">
                          {file.FileName?.split('.').pop() || 'FILE'}
                        </span>
                      </div>
                    )}
                    <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded bg-background/85 text-foreground shadow-sm">
                      <Maximize2 className="size-2.5" />
                    </span>
                  </div>
                  <div className="mt-1 flex flex-col items-center gap-0.5 text-center">
                    <span className={`inline-flex w-full items-center justify-center truncate rounded border px-1.5 py-0 text-[8.5px] font-semibold leading-tight ${stage.badgeClass}`}>
                      {stage.label}
                    </span>
                    <span className="w-full truncate text-[9px] font-medium leading-tight text-foreground">
                      {file.FileName || 'Attachment'}
                    </span>
                    <span className="text-[8px] leading-tight text-muted-foreground">
                      {formatBadgeDateTime(file.CreatedAt)}
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Scroll handler attachments right"
            onClick={() => stripRef.current?.scrollBy({ left: 200, behavior: 'smooth' })}
            className="hidden size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
          >
            <ChevronRight className="size-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex h-[132px] items-center justify-center rounded-md border border-dashed border-border/60 bg-card/30 text-[10px] text-muted-foreground">
          No attachments uploaded.
        </div>
      )}
    </div>
  );
}

export default function EditIssueDetailsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">Loading editor…</div>}>
      <EditIssueDetailsContent />
    </Suspense>
  );
}
