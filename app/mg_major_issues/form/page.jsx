'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { toast } from 'sonner';
import {
  Save,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ClipboardCheck,
  Wrench,
  ListChecks,
  Info,
  Paperclip,
  MessageSquare,
  Upload,
  ExternalLink,
  Download,
  User,
  Clock,
  History as HistoryIcon,
  PlusCircle,
  Plus,
  Activity,
  FileText,
  ArrowRight,
  Trash2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useIssues } from '@/app/mg_major_issues/context/IssuesContext';
import Combobox from '@/components/mg_issues/Combobox';
import MultiSelectCombobox from '@/components/mg_issues/MultiSelectCombobox';
import SectionAttachmentBox from '@/components/mg_issues/SectionAttachmentBox';
import StatusPill from '@/components/mg_issues/StatusPill';
import { useAccessCheck } from "@/lib/useAccessCheck";
import { useAdminAccessCheck } from "@/lib/checkAdmin";
import { decryptId } from "@/lib/crypto";
import { getStoredAuth } from "@/lib/auth";
import {
  getAttachmentStage,
  isImageAttachment,
  sortAttachmentsByStage,
} from '@/lib/issueAttachments';

const EMPTY_SECTION_1 = {
  IssueNumber: '',
  DateRaised: '',
  TimeRaised: '',
  RaisedSection: '',
  SubSection: '',
  RaisedPersonId: '',
  RaisedPersonName: '',
  TypeOfRequest: '',
  Description: '',
  EffectsOn: '',
  ResponsibleSection: '',
  FirstLevelInformedId: '',
  FirstLevelInformedName: '',
  ResponsibleSectionHeadId: '',
  ResponsibleSectionHeadName: '',
};

const EMPTY_SECTION_2 = {
  PriorityCategory: '',
  ExpectedTargetDate: '',
  SubmissionStatus: '',
};

const EMPTY_SECTION_3 = {
  HandlerGivenTarget: '',
  ActualTaskCompletionDate: '',
  TaskCompletionStatusByHandler: '',
  TaskCompletionStatusByPPC: '',
  TaskCompletionPeriod: '',
};

function calcPeriod(dateRaised, actualCompletion) {
  if (!dateRaised || !actualCompletion) return '';
  const d1 = new Date(dateRaised);
  const d2 = new Date(actualCompletion);
  const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
  if (isNaN(diff)) return '';
  return `${diff} days`;
}

function getCurrentISTDateTime() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const getPart = (type) => parts.find((part) => part.type === type)?.value || '';

  return {
    DateRaised: `${getPart('year')}-${getPart('month')}-${getPart('day')}`,
    TimeRaised: `${getPart('hour')}:${getPart('minute')}`,
  };
}

function formatDateTime(dtStr) {
  if (!dtStr) return '—';
  try {
    const d = new Date(dtStr);
    if (isNaN(d.getTime())) return String(dtStr);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return String(dtStr);
  }
}

function formatISTDateTime(value) {
  if (!value) return '';
  try {
    const rawValue = value instanceof Date ? value.toISOString() : String(value).trim();
    const utcClockValue = (rawValue.includes('T') ? rawValue : rawValue.replace(' ', 'T'))
      .replace(/(?:Z|[+-]\d{2}:?\d{2})$/i, '');
    const parts = utcClockValue.match(
      /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/
    );
    if (!parts) return rawValue;

    const milliseconds = Number((parts[7] || '').padEnd(3, '0').slice(0, 3));
    const utcMilliseconds = Date.UTC(
      Number(parts[1]),
      Number(parts[2]) - 1,
      Number(parts[3]),
      Number(parts[4]),
      Number(parts[5]),
      Number(parts[6] || 0),
      milliseconds
    );
    const istDate = new Date(utcMilliseconds + 5.5 * 60 * 60 * 1000);
    const formatted = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'UTC',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(istDate);
    return `${formatted} IST`;
  } catch {
    return String(value);
  }
}

function formatTimeForInput(val) {
  if (!val) return '';
  const s = String(val).trim();
  if (s.includes('T')) {
    const timePart = s.split('T')[1];
    return timePart.substring(0, 5);
  }
  const match = s.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    const hh = match[1].padStart(2, '0');
    const mm = match[2];
    return `${hh}:${mm}`;
  }
  return s.substring(0, 5);
}

function parseUserTag(rawTag) {
  if (!rawTag) return { empId: '', name: 'System', isSystem: true };
  const str = String(rawTag).trim();
  if (!str || str.toLowerCase() === 'system') {
    return { empId: '', name: 'System', isSystem: true };
  }
  if (str.includes('|')) {
    const parts = str.split('|').map((s) => s.trim());
    return {
      empId: parts[0] || '',
      name: parts[1] || parts[0] || 'User',
      isSystem: false,
    };
  }
  return { empId: str, name: str, isSystem: false };
}

function formatChangeLine(line) {
  if (!line) return null;
  const s = String(line).trim();

  const matchFromTo = s.match(/^(.*?):\s*From\s*["']?(.*?)["']?\s+To\s*["']?(.*?)["']?$/i);
  if (matchFromTo) {
    return {
      field: matchFromTo[1].trim(),
      oldVal: matchFromTo[2]?.trim() || 'None',
      newVal: matchFromTo[3]?.trim() || '',
    };
  }

  if ((s.includes('?') || s.includes('→')) && s.includes(':')) {
    const colonIdx = s.indexOf(':');
    const fieldTitle = s.substring(0, colonIdx).trim();
    const rest = s.substring(colonIdx + 1).trim();
    const sep = rest.includes('→') ? '→' : '?';
    const parts = rest.split(sep);
    if (parts.length >= 2) {
      return {
        field: fieldTitle,
        oldVal: parts[0] ? parts[0].replace(/^["']|["']$/g, '').trim() : 'None',
        newVal: parts[1] ? parts[1].replace(/^["']|["']$/g, '').trim() : '',
      };
    }
  }

  const matchOld = s.match(/^Changed\s+(.*?)\s+from\s*["']?(.*?)["']?\s+to\s*["']?(.*?)["']?$/i);
  if (matchOld) {
    return {
      field: matchOld[1].trim(),
      oldVal: matchOld[2]?.trim() || 'None',
      newVal: matchOld[3]?.trim() || '',
    };
  }

  const matchHandlerUpdate = s.match(/^(.*?)\s+updated status from\s*["']?(.*?)["']?\s+to\s*["']?(.*?)["']?$/i);
  if (matchHandlerUpdate) {
    return {
      field: `Handler Status (${matchHandlerUpdate[1].trim()})`,
      oldVal: matchHandlerUpdate[2]?.trim() || 'None',
      newVal: matchHandlerUpdate[3]?.trim() || '',
    };
  }

  const matchHandlerInitial = s.match(/^(.*?)\s+set initial status to\s*["']?(.*?)["']?$/i);
  if (matchHandlerInitial) {
    return {
      field: `Handler Status (${matchHandlerInitial[1].trim()})`,
      oldVal: 'None',
      newVal: matchHandlerInitial[2]?.trim() || '',
    };
  }
  return null;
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
  'Created By': ['Stats', 'Record Metadata & Audit Details'],
  'Created At': ['Stats', 'Record Metadata & Audit Details'],
  'Updated By': ['Stats', 'Record Metadata & Audit Details'],
  'Updated At': ['Stats', 'Record Metadata & Audit Details'],
};

function getAuditFieldLocation(field) {
  return AUDIT_FIELD_LOCATIONS[field] || ['Logs & Notes', 'Other'];
}

function parseFieldChangeComment(comment) {
  const entries = [];
  const knownFields = Object.keys(AUDIT_FIELD_LOCATIONS);
  let currentField = null;
  let currentLines = [];

  const flushCurrentChange = () => {
    if (!currentField) return;

    const text = currentLines.join('\n');
    const marker = `${currentField}: From "`;
    const valueStart = text.indexOf(marker) + marker.length;
    const separatorIndex = text.indexOf('" To "', valueStart);

    if (separatorIndex === -1) {
      currentLines.forEach((line) => {
        if (line.trim()) entries.push({ text: line.trim() });
      });
    } else {
      const oldVal = text.slice(valueStart, separatorIndex);
      let newVal = text.slice(separatorIndex + '" To "'.length);
      if (newVal.endsWith('"')) newVal = newVal.slice(0, -1);
      entries.push({
        field: currentField,
        oldVal: oldVal || '(empty)',
        newVal: newVal || '(empty)',
      });
    }

    currentField = null;
    currentLines = [];
  };

  String(comment || '').split(/\r?\n/).forEach((line) => {
    const fieldStart = knownFields.find((field) => line.startsWith(`${field}: From "`));
    if (fieldStart) {
      flushCurrentChange();
      currentField = fieldStart;
      currentLines = [line];
    } else if (currentField) {
      currentLines.push(line);
    } else if (line.trim()) {
      entries.push({ text: line.trim() });
    }
  });

  flushCurrentChange();
  return entries;
}

function parseCreateLogComment(comment) {
  const knownFields = new Set(Object.keys(AUDIT_FIELD_LOCATIONS));
  const fields = [];
  let message = '';
  let currentField = null;
  let currentValue = [];

  const flushCurrentField = () => {
    if (!currentField) return;
    fields.push({ field: currentField, value: currentValue.join('\n').trim() });
    currentField = null;
    currentValue = [];
  };

  String(comment || '').split(/\r?\n/).forEach((line) => {
    if (currentField) {
      if (line.endsWith('"')) {
        currentValue.push(line.slice(0, -1));
        flushCurrentField();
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
      const isComplete = value.endsWith('"');
      currentValue = [isComplete ? value.slice(0, -1) : value];
      if (isComplete) flushCurrentField();
    } else if (!message && line.trim()) {
      message = line.trim();
    }
  });

  flushCurrentField();
  return { message, fields };
}

function FieldLabel({ htmlFor, required = true, children }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 block text-[11px] font-semibold text-foreground/85"
    >
      {children} {required && <span className="text-destructive">*</span>}
    </label>
  );
}

function inputCls(disabled) {
  return cn(
    'h-8 w-full rounded-lg border border-border/80 bg-card/60 px-2.5 text-xs shadow-sm backdrop-blur transition-all',
    'text-foreground placeholder:text-muted-foreground outline-none',
    'focus:border-primary focus:ring-2 focus:ring-primary/20',
    disabled ? 'cursor-not-allowed opacity-50 bg-muted/40' : 'cursor-text'
  );
}

function readOnlyCls() {
  return cn(
    'h-8 w-full rounded-lg border border-border/50 bg-muted/30 px-2.5 text-xs',
    'text-muted-foreground cursor-default select-all'
  );
}

function SectionCard({ title, children, locked, lockReason, onSave, onReset, saveState, validationError }) {
  return (
    <div className={cn(
      "rounded-2xl border bg-card/70 p-4 shadow-sm backdrop-blur-xl transition-all",
      locked ? "border-border/40 opacity-70" : "border-border/80 hover:border-border"
    )}>
      <div className="mb-4 flex items-center justify-between border-b border-border/60 pb-2">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold tracking-tight text-foreground">{title}</span>
        </div>
        {locked && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-md">
            <AlertTriangle className="size-3.5 shrink-0" />
            <span>{lockReason}</span>
          </div>
        )}
      </div>

      <div>{children}</div>

      {!locked && onSave && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-5 mt-5 border-t border-border/60">
          <div className="flex-1">
            {validationError ? (
              <div className="flex items-center gap-2 text-xs font-medium text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2 animate-in fade-in">
                <AlertTriangle className="size-4 shrink-0 text-destructive" />
                <span>{validationError}</span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2.5 shrink-0 w-full sm:w-auto">
            {onReset && (
              <button
                type="button"
                onClick={onReset}
                disabled={saveState === 'loading'}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border/80 bg-card/60 px-3.5 text-xs font-medium text-foreground hover:bg-accent transition-all shadow-sm cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span>Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSave}
              disabled={saveState === 'loading'}
              className={cn(
                'flex h-9 min-w-[130px] items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold shadow-sm transition-all cursor-pointer',
                saveState === 'idle' && 'bg-primary text-primary-foreground hover:bg-primary/90 active:scale-95',
                saveState === 'loading' && 'bg-primary/70 text-primary-foreground cursor-wait',
                saveState === 'success' && 'bg-emerald-600 text-white animate-in zoom-in-95',
                saveState === 'error' && 'bg-destructive text-destructive-foreground animate-in shake'
              )}
            >
              {saveState === 'loading' && <Loader2 className="size-3.5 animate-spin" />}
              {saveState === 'success' && <CheckCircle2 className="size-3.5 animate-bounce" />}
              {saveState === 'error' && <XCircle className="size-3.5 animate-bounce" />}
              {saveState === 'idle' && <Save className="size-3.5" />}

              <span>
                {saveState === 'loading'
                  ? 'Saving...'
                  : saveState === 'success'
                  ? 'Saved!'
                  : saveState === 'error'
                  ? 'Error!'
                  : `Save ${title}`}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function IssueFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawIdParam = searchParams.get('id');
  const idParam = rawIdParam ? decryptId(rawIdParam) : null;
  const issueNumberParam = searchParams.get('issueNumber')?.trim() || null;
  const returnToParam = searchParams.get('returnTo');
  const returnToPath = returnToParam === 'history' ? '/mg_major_issues/history' : '/mg_major_issues/view';
  const isEditMode = Boolean(idParam || issueNumberParam);
  const PAGE_ID_FOR_THIS_FORM = 2034;
  
  const {
    isLoading: isAccessLoading,
    hasAccess,
  } = useAccessCheck(PAGE_ID_FOR_THIS_FORM);
  const { hasAccess: isAdmin } = useAdminAccessCheck(PAGE_ID_FOR_THIS_FORM);
  const { dropdowns, currentUser, allUsers } = useIssues();

  const storedAuth = typeof window !== 'undefined' ? getStoredAuth() : null;
  const currentEmpId = currentUser?.EmployeeId || storedAuth?.employeeId || '';
  const raisedByEmployeeId = storedAuth?.employeeId || currentUser?.EmployeeId || '';
  const raisedByName = storedAuth?.fullName || currentUser?.Username || currentUser?.FullName || '';
  const currentRole = String(currentUser?.role || currentUser?.Position || storedAuth?.role || '').trim().toUpperCase();
  const isPPC = currentRole === 'PPC';

  const [recordId, setRecordId] = useState(0);
  const [issueNumberLoading, setIssueNumberLoading] = useState(false);
  const [issueNumberError, setIssueNumberError] = useState('');
  const [ppcSubmittedAt, setPpcSubmittedAt] = useState('');
  const [metaStats, setMetaStats] = useState({
    CreatedBy: '',
    CreatedAt: '',
    UpdatedBy: '',
    UpdatedAt: '',
    SNo: 0,
  });

  const [sec1, setSec1] = useState(() => ({
    ...EMPTY_SECTION_1,
    ...getCurrentISTDateTime(),
  }));
  const [originalResponsibleHeadIds, setOriginalResponsibleHeadIds] = useState([]);
  const [sec2, setSec2] = useState({ ...EMPTY_SECTION_2 });
  const [sec3, setSec3] = useState({ ...EMPTY_SECTION_3 });

  const defaultRaisedUser = allUsers.find(
    (u) => String(u.EmployeeId || '').trim().toUpperCase() === String(raisedByEmployeeId || '').trim().toUpperCase()
  );
  const defaultRaisedEmpId = defaultRaisedUser ? String(defaultRaisedUser.EmployeeId) : String(raisedByEmployeeId || '');
  const defaultRaisedName = defaultRaisedUser?.Username || defaultRaisedUser?.FullName || raisedByName || '';

  const defaultRaisedInitRef = useRef(false);
  useEffect(() => {
    if (isEditMode || recordId > 0 || !defaultRaisedEmpId) return;
    if (defaultRaisedInitRef.current) return;
    if (allUsers.length > 0) defaultRaisedInitRef.current = true;
    setSec1((current) => ({
      ...current,
      RaisedPersonId: current.RaisedPersonId
        ? (allUsers.length > 0 && String(current.RaisedPersonId).trim().toUpperCase() === defaultRaisedEmpId.toUpperCase()
            ? defaultRaisedEmpId
            : current.RaisedPersonId)
        : defaultRaisedEmpId,
      RaisedPersonName: current.RaisedPersonName || defaultRaisedName,
    }));
  }, [allUsers.length, defaultRaisedEmpId, defaultRaisedName, isEditMode, recordId]);

  const raisedPersonId = sec1.RaisedPersonId;
  const raisedPersonName = sec1.RaisedPersonName;

  const [activeTab, setActiveTab] = useState('ppc');

  const [handlerStatuses, setHandlerStatuses] = useState([]);
  const [loadingHandlerStatus, setLoadingHandlerStatus] = useState(false);
  const [savingHandlerEmp, setSavingHandlerEmp] = useState(null);

  const [attachments, setAttachments] = useState([]);
  const [pendingFormFiles, setPendingFormFiles] = useState([]);
  const [commentFiles, setCommentFiles] = useState([]);
  const [commentAttachmentLogId, setCommentAttachmentLogId] = useState(null);
  const formFileInputRef = useRef(null);
  const commentFileInputRef = useRef(null);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingIssue, setDeletingIssue] = useState(false);
  const deleteModalRef = useRef(null);

  useEffect(() => {
    if (!showDeleteModal) return;

    const bodyOverflow = document.body.style.overflow;
    const documentOverflow = document.documentElement.style.overflow;
    const scrollContainer = deleteModalRef.current?.closest('main');
    const scrollContainerOverflow = scrollContainer?.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (scrollContainer) scrollContainer.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = documentOverflow;
      if (scrollContainer) scrollContainer.style.overflow = scrollContainerOverflow;
    };
  }, [showDeleteModal]);

  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const displayLogs = useMemo(() => {
    if (!logs || logs.length === 0) return [];
    const grouped = [];
    logs.forEach((log) => {
      const prev = grouped[grouped.length - 1];
      const prevTime = prev ? new Date(prev.CreatedAt).getTime() : 0;
      const currTime = new Date(log.CreatedAt).getTime();
      const isWithinWindow = Math.abs(prevTime - currTime) < 5000;

      if (
        prev &&
        prev.LogType === log.LogType &&
        prev.LogType === 'FIELD_CHANGE' &&
        prev.CreatedBy === log.CreatedBy &&
        isWithinWindow
      ) {
        const existingLines = prev.Comment ? prev.Comment.split('\n') : [];
        if (log.Comment && !existingLines.includes(log.Comment)) {
          existingLines.push(log.Comment);
        }
        prev.Comment = existingLines.join('\n');
      } else {
        grouped.push({ ...log });
      }
    });
    return grouped;
  }, [logs]);

  const [logFilter, setLogFilter] = useState('all');

  const filteredLogs = useMemo(() => {
    if (!displayLogs || displayLogs.length === 0) return [];
    if (logFilter === 'comments') {
      return displayLogs.filter((l) => l.LogType === 'COMMENT');
    }
    if (logFilter === 'activity') {
      return displayLogs.filter((l) => l.LogType !== 'COMMENT');
    }
    return displayLogs;
  }, [displayLogs, logFilter]);

  const commentsCount = useMemo(() => {
    return displayLogs.filter((l) => l.LogType === 'COMMENT').length;
  }, [displayLogs]);

  const activityCount = useMemo(() => {
    return displayLogs.filter((l) => l.LogType !== 'COMMENT').length;
  }, [displayLogs]);

  const [loading, setLoading] = useState(Boolean(idParam || issueNumberParam));
  const [saveState1, setSaveState1] = useState('idle');
  const [saveState2, setSaveState2] = useState('idle');
  const [saveState3, setSaveState3] = useState('idle');
  const [saveStateTaskStatus, setSaveStateTaskStatus] = useState('idle');

  const [valError1, setValError1] = useState('');
  const [valError2, setValError2] = useState('');
  const [valError3, setValError3] = useState('');

  const isSec1Complete = Boolean(
    recordId > 0 &&
    sec1.IssueNumber &&
    sec1.DateRaised &&
    sec1.TimeRaised &&
    sec1.RaisedSection &&
    sec1.SubSection &&
    sec1.RaisedPersonId &&
    sec1.TypeOfRequest &&
    sec1.Description &&
    sec1.EffectsOn &&
    sec1.ResponsibleSection &&
    sec1.FirstLevelInformedId
  );

  const isPPCSubmitted = Boolean(
    isSec1Complete &&
    sec2.SubmissionStatus &&
    String(sec2.SubmissionStatus).trim().toLowerCase() === 'submitted'
  );

  const isPPCClosed = String(sec3.TaskCompletionStatusByPPC || '').trim().toLowerCase() === 'closed';
  const isHandlerUnlocked = isPPCSubmitted && isPPCClosed;

  const ppcStatusLockReason = useMemo(() => {
    if (isAdmin) return undefined;
    const status = String(sec2.SubmissionStatus || '').trim().toLowerCase();
    if (status === 'rejected') {
      return 'This tab was blocked because of PPC submit status was rejected';
    }
    if (status === 'solved') {
      return 'Already PPC solved this';
    }
    if (status !== 'submitted') {
      return 'PPC Review must be submitted first in the PPC tab';
    }
    return undefined;
  }, [isAdmin, sec2.SubmissionStatus]);

  const isAssignedHead = useMemo(() => {
    if (!currentEmpId || !sec1.ResponsibleSectionHeadId) return false;
    const heads = String(sec1.ResponsibleSectionHeadId)
      .split(',')
      .map((s) => s.trim().toUpperCase());
    return heads.includes(String(currentEmpId).trim().toUpperCase());
  }, [currentEmpId, sec1.ResponsibleSectionHeadId]);

  const isRaisedPerson = Boolean(
    currentEmpId &&
    String(sec1.RaisedPersonId).trim().toUpperCase() === String(currentEmpId).trim().toUpperCase()
  );

  const isAllHandlersClosed = useMemo(() => {
    const assignedHandlerIds = String(sec1.ResponsibleSectionHeadId || '')
      .split(',')
      .map((id) => id.trim().toUpperCase())
      .filter(Boolean);

    if (assignedHandlerIds.length === 0) return false;

    return assignedHandlerIds.every((empId) => {
      const handler = handlerStatuses.find(
        (status) => String(status.HandlerEmpId || '').trim().toUpperCase() === empId
      );
      return String(handler?.Status || '').trim().toLowerCase() === 'closed';
    });
  }, [handlerStatuses, sec1.ResponsibleSectionHeadId]);

  const isClosed = Boolean(
    isPPCClosed &&
    isAllHandlersClosed
  );

  const canEditSection1 = !recordId || isAdmin || (!isClosed && (isRaisedPerson || isPPC || isAssignedHead));
  const section1Disabled = !canEditSection1;
  const adminOnlyFieldsDisabled = recordId > 0 && !isAdmin;

  const lockReasonSection1 = isClosed && !isAdmin
    ? 'Record is closed by both Handler and PPC'
    : recordId && !isAdmin
    ? 'Only the Raised Person, PPC, assigned Responsible Section Head(s), or Admin can edit'
    : undefined;

  const canEditPPC = isAdmin || (!isClosed && (isAdmin || isPPC) && isSec1Complete);
  const canEditHandler = isAdmin || (isHandlerUnlocked && !isClosed && isAssignedHead);
  const canEditTaskStatusPPC = isAdmin || (isPPCSubmitted && !isClosed && isPPC);
  const canUploadAttachment = isAdmin || (isPPCSubmitted && !isClosed && (isPPC || isAssignedHead || isRaisedPerson));
  const canDeleteAttachment = canUploadAttachment;
  const canPostWorkNote = isAdmin || (isPPCSubmitted && !isClosed);

  const lockReasonPPC = !isAdmin && isClosed
    ? 'Record is closed by both Handler and PPC'
    : !recordId
    ? 'Issue details not found'
    : !isSec1Complete
    ? 'Issue details must be saved first'
    : !isAdmin && !isPPC
    ? 'Only PPC role or Admin can edit'
    : undefined;

  const lockReasonHandler = !isAdmin && ppcStatusLockReason
    ? ppcStatusLockReason
    : !isAdmin && isClosed
    ? 'Record is closed by both Handler and PPC'
    : !recordId
    ? 'Issue details not found'
    : !isSec1Complete
    ? 'Issue details must be saved first'
    : !isAdmin && !isPPCClosed
    ? 'PPC must close Task Completion Status by PPC before handler inputs unlock'
    : !isAdmin && !isAssignedHead
    ? 'Only assigned Responsible Section Head(s) or Admin can edit'
    : undefined;

  useEffect(() => {
    if (!idParam && !issueNumberParam) return;
    let cancelled = false;

    const params = new URLSearchParams();
    if (idParam) params.set('id', String(idParam));
    if (issueNumberParam) params.set('issueNumber', issueNumberParam);

    fetch(`/api/issues/get?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch records');
        return res.json();
      })
      .then((record) => {
        if (cancelled) return;
        if (record) {
          const expectedTargetDate = record.ExpectedTargetDate?.split('T')[0] ?? '';
          const actualCompletionDate = record.ActualTaskCompletionDate?.split('T')[0] ?? '';

          setPpcSubmittedAt(record.PpcSubmittedAt ?? record.ppcsubmittedat ?? '');
          setRecordId(record.Id ?? 0);
          setOriginalResponsibleHeadIds(
            String(record.ResponsibleSectionHeadId || '')
              .split(',')
              .map((employeeId) => employeeId.trim())
              .filter(Boolean)
          );
          setMetaStats({
            CreatedBy: record.CreatedBy || '',
            CreatedAt: record.CreatedAt || '',
            UpdatedBy: record.UpdatedBy || '',
            UpdatedAt: record.UpdatedAt || '',
            SNo: record.SNo || 0,
          });
          setSec1({
            IssueNumber: record.IssueNumber ?? '',
            DateRaised: record.DateRaised?.split('T')[0] ?? '',
            TimeRaised: formatTimeForInput(record.TimeRaised),
            RaisedSection: record.RaisedSection ?? '',
            SubSection: record.SubSection ?? '',
            RaisedPersonId: record.RaisedPersonId ?? '',
            RaisedPersonName: record.RaisedPersonName ?? '',
            TypeOfRequest: record.TypeOfRequest ?? '',
            Description: record.Description ?? '',
            EffectsOn: record.EffectsOn ?? '',
            ResponsibleSection: record.ResponsibleSection ?? '',
            FirstLevelInformedId: record.FirstLevelInformedId ?? '',
            FirstLevelInformedName: record.FirstLevelInformedName ?? '',
            ResponsibleSectionHeadId: record.ResponsibleSectionHeadId ?? '',
            ResponsibleSectionHeadName: record.ResponsibleSectionHeadName ?? '',
          });
          setSec2({
            PriorityCategory: record.PriorityCategory ?? '',
            ExpectedTargetDate: expectedTargetDate,
            SubmissionStatus: record.SubmissionStatus ?? '',
          });
          setSec3({
            HandlerGivenTarget: record.HandlerGivenTarget?.split('T')[0] ?? '',
            ActualTaskCompletionDate: actualCompletionDate,
            TaskCompletionStatusByHandler: record.TaskCompletionStatusByHandler ?? '',
            TaskCompletionStatusByPPC: record.TaskCompletionStatusByPPC ?? '',
            TaskCompletionPeriod: calcPeriod(expectedTargetDate, actualCompletionDate),
          });
        } else {
          router.replace(returnToPath);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Load error:', err);
          toast.error('Failed to load record.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idParam, issueNumberParam, returnToPath, router]);

  const nextNumberReqRef = useRef(0);

  async function fetchNextIssueNumber(targetDate = '') {
    const reqId = ++nextNumberReqRef.current;
    setIssueNumberLoading(true);
    setIssueNumberError('');
    try {
      const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(targetDate || '').trim())
        ? String(targetDate).trim()
        : '';
      const url = cleanDate
        ? `/api/issues/next-number?dateRaised=${encodeURIComponent(cleanDate)}`
        : '/api/issues/next-number';
      const response = await fetch(url);
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result?.error || 'Failed to generate issue number.');
      }
      if (!result?.issueNumber || !result?.dateRaised || !Number.isSafeInteger(Number(result.sNo))) {
        throw new Error('Issue number service returned invalid data.');
      }
      if (reqId !== nextNumberReqRef.current) return;

      setSec1((current) => ({
        ...current,
        IssueNumber: String(result.issueNumber),
        DateRaised: String(result.dateRaised),
      }));
      setMetaStats((current) => ({ ...current, SNo: Number(result.sNo) }));
    } catch (error) {
      if (reqId === nextNumberReqRef.current) {
        setIssueNumberError(error.message || 'Failed to generate issue number.');
        toast.error(error.message || 'Failed to generate issue number.');
      }
    } finally {
      if (reqId === nextNumberReqRef.current) setIssueNumberLoading(false);
    }
  }

  useEffect(() => {
    if (isEditMode || isAccessLoading || !hasAccess) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchNextIssueNumber();
    });
    return () => {
      cancelled = true;
      nextNumberReqRef.current += 1;
    };
  }, [hasAccess, isAccessLoading, isEditMode]);

  const currentIssueNumber = sec1.IssueNumber;

  const fetchHandlerStatuses = useMemo(() => {
    return async (issueNum, issueId) => {
      if (!issueNum && !issueId) return;
      try {
        setLoadingHandlerStatus(true);
        const r = await fetch(`/api/issues/handler-status?issueNumber=${encodeURIComponent(issueNum || '')}&issueId=${issueId || ''}`);
        if (r.ok) {
          const d = await r.json();
          setHandlerStatuses(Array.isArray(d) ? d : []);
        }
      } catch (err) {
        console.warn('Failed to load handler status:', err);
      } finally {
        setLoadingHandlerStatus(false);
      }
    };
  }, []);

  const fetchLogs = useMemo(() => {
    return async (issueNum, issueId) => {
      if (!issueNum && !issueId) return;
      try {
        setLoadingLogs(true);
        const r = await fetch(`/api/issues/logs?issueNumber=${encodeURIComponent(issueNum || '')}&issueId=${issueId || ''}`);
        if (r.ok) {
          const d = await r.json();
          setLogs(Array.isArray(d) ? d : []);
        }
      } catch (err) {
        console.warn('Failed to load logs:', err);
      } finally {
        setLoadingLogs(false);
      }
    };
  }, []);

  const fetchAttachments = useMemo(() => {
    return async (issueNum, issueId) => {
      if (!issueNum && !issueId) return;
      try {
        setLoadingAttachments(true);
        const r = await fetch(`/api/issues/attachments?issueNumber=${encodeURIComponent(issueNum || '')}&issueId=${issueId || ''}`);
        if (r.ok) {
          const d = await r.json();
          setAttachments(Array.isArray(d) ? d : []);
        }
      } catch (err) {
        console.warn('Failed to load attachments:', err);
      } finally {
        setLoadingAttachments(false);
      }
    };
  }, []);

  useEffect(() => {
    if (!recordId) return;
    let cancelled = false;

    Promise.resolve().then(() => {
      if (cancelled) return;
      fetchHandlerStatuses(currentIssueNumber, recordId);
      fetchLogs(currentIssueNumber, recordId);
      fetchAttachments(currentIssueNumber, recordId);
    });

    return () => {
      cancelled = true;
    };
  }, [currentIssueNumber, recordId, fetchHandlerStatuses, fetchLogs, fetchAttachments]);

  function getUserTag() {
    if (currentEmpId) {
      const name = currentUser?.Username || storedAuth?.fullName || currentEmpId;
      return `${currentEmpId} | ${name}`;
    }
    return 'System';
  }

  function handleFileSelection(event, setSelectedFiles, { single = false } = {}) {
    const selected = Array.from(event.currentTarget.files || []);
    if (single && selected.length > 1) {
      toast.error('Select one file at a time for Issue Details.');
    }
    const valid = selected.filter((file) => file.size > 0 && file.size <= 20 * 1024 * 1024);
    if (valid.length !== selected.length) {
      toast.error('Each file must be between 1 byte and 20MB');
    }
    if (valid.length) {
      setSelectedFiles((current) => {
        if (single) return [valid[0]];
        const next = [...current];
        valid.forEach((file) => {
          if (!next.some((existing) => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified)) {
            next.push(file);
          }
        });
        return next;
      });
    }
    event.currentTarget.value = '';
  }

  async function uploadIssueFile(file, tab, externalId, issueId = recordId, issueNumber = sec1.IssueNumber) {
    const base64Data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
      reader.readAsDataURL(file);
    });

    const response = await fetch('/api/issues/attachments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issueId,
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
    if (!response.ok) {
      throw new Error(result.error || `Failed to upload ${file.name}`);
    }
    return result;
  }

  async function postIssueData(customPayload, setSaveState, { showSuccess = true, deferSuccess = false } = {}) {
    setSaveState('loading');
    try {
      const fullPayload = {
        Id: recordId,
        ...customPayload,
        UserTag: getUserTag(),
      };

      const res = await fetch('/api/issues/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullPayload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? 'Save failed');
      }

      const resData = await res.json();
      if (Object.prototype.hasOwnProperty.call(resData, 'ppcSubmittedAt')) {
        setPpcSubmittedAt(resData.ppcSubmittedAt || '');
      }
      if (resData.id) {
        setRecordId(resData.id);
      }
      if (resData.issueNumber && !sec1.IssueNumber) {
        setSec1((p) => ({ ...p, IssueNumber: resData.issueNumber }));
      }
      if (resData.sNo || resData.createdAt || resData.createdBy) {
        setMetaStats((prev) => ({
          ...prev,
          CreatedBy: resData.createdBy || prev.CreatedBy,
          CreatedAt: resData.createdAt || prev.CreatedAt,
          UpdatedBy: resData.updatedBy || prev.UpdatedBy,
          UpdatedAt: resData.updatedAt || prev.UpdatedAt,
          SNo: resData.sNo || prev.SNo,
        }));
      }

      if (!deferSuccess) setSaveState('success');
      if (showSuccess) toast.success('Saved successfully!');
      if (!deferSuccess) setTimeout(() => setSaveState('idle'), 3000);

      const effectiveIssueNumber = resData.issueNumber || sec1.IssueNumber;
      const effectiveId = resData.id || recordId;
      if (effectiveIssueNumber || effectiveId) {
        fetchLogs(effectiveIssueNumber, effectiveId);
      }
      return resData;
    } catch (err) {
      console.error('Save error:', err);
      setSaveState('error');
      toast.error(err.message ?? 'Failed to save.');
      setTimeout(() => setSaveState('idle'), 3000);
      return null;
    }
  }

  async function handleSaveSection1() {
    if (!isAdmin && isClosed) {
      toast.error('Record is closed');
      return;
    }
    if (!canEditSection1) {
      toast.error('Only the Raised Person, PPC, or assigned Responsible Section Head(s) can edit');
      return;
    }
    const selectedHeadIds = String(sec1.ResponsibleSectionHeadId || '')
      .split(',')
      .map((employeeId) => employeeId.trim())
      .filter(Boolean);
    const allowedHeadIds = isAdmin || !recordId
      ? selectedHeadIds
      : [...originalResponsibleHeadIds, ...selectedHeadIds].filter(
          (employeeId, index, ids) => ids.findIndex((id) => id.toUpperCase() === employeeId.toUpperCase()) === index
        );
    const section1Payload = {
      ...sec1,
      ResponsibleSectionHeadId: allowedHeadIds.join(', '),
      ResponsibleSectionHeadName: allowedHeadIds
        .map((employeeId) => allUsers.find((user) => String(user.EmployeeId) === employeeId)?.Username || employeeId)
        .join(', '),
      RaisedPersonId: raisedPersonId,
      RaisedPersonName: raisedPersonName,
    };
    const required = [
      ['Issue Number', section1Payload.IssueNumber],
      ['Date Raised', section1Payload.DateRaised],
      ['Raised Time', section1Payload.TimeRaised],
      ['Raised Section', section1Payload.RaisedSection],
      ['Sub Section', section1Payload.SubSection],
      ['Raised Person', section1Payload.RaisedPersonId],
      ['Type of Request', section1Payload.TypeOfRequest],
      ['Description', section1Payload.Description],
      ['Effects On', section1Payload.EffectsOn],
      ['Responsible Section', section1Payload.ResponsibleSection],
      ['First Level Contact', section1Payload.FirstLevelInformedId],
    ];

    if (recordId > 0 && loadingAttachments) {
      toast.error('Please wait while existing attachments load.');
      return;
    }

    const missing = required
      .filter(([, val]) => !val || String(val).trim() === '')
      .map(([name]) => name);

    if (!recordId && pendingFormFiles.length === 0) {
      missing.push('Issue Details Attachment');
    }

    if (missing.length > 0) {
      setValError1(`Missing required fields: ${missing.join(', ')}`);
      toast.error(`Please fill all required fields (${missing.length} missing)`);
      return;
    }

    setValError1('');
    setSec1(section1Payload);
    const saved = await postIssueData(section1Payload, setSaveState1, {
      showSuccess: false,
      deferSuccess: pendingFormFiles.length > 0,
    });
    if (!saved) return;

    const savedIssueId = Number(saved.id || recordId);
    const savedIssueNumber = saved.issueNumber || section1Payload.IssueNumber;
    if (pendingFormFiles.length) {
      setUploadingFile(true);
      try {
        for (const file of pendingFormFiles) {
          await uploadIssueFile(file, 'FORM', savedIssueId, savedIssueId, savedIssueNumber);
          setPendingFormFiles((current) => current.filter((pendingFile) => pendingFile !== file));
        }
        await fetchAttachments(savedIssueNumber, savedIssueId);
        setSaveState1('success');
        setTimeout(() => setSaveState1('idle'), 3000);
      } catch (error) {
        setSaveState1('error');
        toast.error(`Issue details saved, but attachment upload failed: ${error.message}`);
        return;
      } finally {
        setUploadingFile(false);
      }
    }
    toast.success(
      pendingFormFiles.length
        ? 'Issue details and attachments saved.'
        : 'Issue details saved.'
    );
    if (!isAdmin) {
      setOriginalResponsibleHeadIds(allowedHeadIds);
    }
    setTimeout(() => {
      window.location.reload();
    }, 800);
  }

  function handleSavePPC() {
    if (!isAdmin && isClosed) {
      toast.error('Record is closed');
      return;
    }
    const required = [
      ['Priority Category', sec2.PriorityCategory],
      ['Expected Target Date', sec2.ExpectedTargetDate],
      ['Submission Status', sec2.SubmissionStatus],
    ];

    const missing = required
      .filter(([, val]) => !val || String(val).trim() === '')
      .map(([name]) => name);

    if (missing.length > 0) {
      setValError2(`Missing required fields: ${missing.join(', ')}`);
      toast.error(`Please fill all required fields (${missing.length} missing)`);
      return;
    }

    setValError2('');
    postIssueData({ ...sec2, TaskCompletionPeriod: sec3.TaskCompletionPeriod }, setSaveState2);
  }

  function handleSaveHandler() {
    if (!isAdmin && ppcStatusLockReason) {
      toast.error(ppcStatusLockReason);
      return;
    }
    if (!isAdmin && isClosed) {
      toast.error('Record is closed');
      return;
    }
    const required = [
      ['Handler Given Target', sec3.HandlerGivenTarget],
      ['Actual Completion Date', sec3.ActualTaskCompletionDate],
    ];

    const missing = required
      .filter(([, val]) => !val || String(val).trim() === '')
      .map(([name]) => name);

    if (missing.length > 0) {
      setValError3(`Missing required fields: ${missing.join(', ')}`);
      toast.error(`Please fill all required fields (${missing.length} missing)`);
      return;
    }

    setValError3('');
    postIssueData(sec3, setSaveState3);
  }

  async function handleSaveTaskStatusPPC(nextStatus = sec3.TaskCompletionStatusByPPC) {
    if (!isAdmin && ppcStatusLockReason) {
      toast.error(ppcStatusLockReason);
      return;
    }
    if (!isAdmin && isClosed) {
      toast.error('Record is closed');
      return;
    }
    if (!nextStatus) return;
    setSaveStateTaskStatus('loading');
    try {
      await postIssueData({
        TaskCompletionStatusByPPC: nextStatus,
        TaskCompletionPeriod: sec3.TaskCompletionPeriod
      }, setSaveStateTaskStatus);
    } catch {
      setSaveStateTaskStatus('error');
    }
  }

  async function handleSaveIndividualHandlerStatus(handlerEmpId, handlerName, newStatus) {
    if (!isAdmin && ppcStatusLockReason) {
      toast.error(ppcStatusLockReason);
      return;
    }
    if (!isAdmin && !isPPCClosed) {
      toast.error('PPC must close Task Completion Status by PPC first');
      return;
    }
    if (!isAdmin && isClosed) {
      toast.error('Record is closed');
      return;
    }
    if (!sec1.IssueNumber && !recordId) {
      toast.error('Save issue details first');
      return;
    }
    setSavingHandlerEmp(handlerEmpId);
    try {
      const res = await fetch('/api/issues/handler-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueId: recordId,
          issueNumber: sec1.IssueNumber,
          handlerEmpId,
          handlerName,
          status: newStatus,
          userTag: getUserTag(),
        }),
      });
      if (!res.ok) throw new Error('Failed to update handler status');
      toast.success(`Status updated for ${handlerName}`);
      fetchHandlerStatuses(sec1.IssueNumber, recordId);
      fetchLogs(sec1.IssueNumber, recordId);
    } catch (err) {
      toast.error(err.message || 'Error updating status');
    } finally {
      setSavingHandlerEmp(null);
    }
  }

  async function handleAddWorkNote() {
    if (!isAdmin && ppcStatusLockReason) {
      toast.error(ppcStatusLockReason);
      return;
    }
    if (!isAdmin && isClosed) {
      toast.error('Record is closed');
      return;
    }
    if (!commentInput.trim() && commentFiles.length === 0) {
      toast.error('Enter a comment or attach a file');
      return;
    }
    if (!sec1.IssueNumber && !recordId) {
      toast.error('Save issue details first');
      return;
    }
    setPostingComment(true);
    try {
      let logId = commentAttachmentLogId;
      if (!logId) {
        const response = await fetch('/api/issues/logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            issueId: recordId,
            issueNumber: sec1.IssueNumber,
            logType: 'COMMENT',
            comment: commentInput.trim() || 'Attachments',
            userTag: getUserTag(),
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Failed to post note');
        logId = Number(result.logId);
        if (!Number.isSafeInteger(logId) || logId < 1) {
          throw new Error('Comment was saved but the log ID was not returned.');
        }
        setCommentAttachmentLogId(logId);
      }

      for (const file of commentFiles) {
        await uploadIssueFile(file, 'LOGS', logId);
        setCommentFiles((current) => current.filter((pendingFile) => pendingFile !== file));
      }

      toast.success('Comment posted!');
      setCommentInput('');
      setCommentAttachmentLogId(null);
      fetchLogs(sec1.IssueNumber, recordId);
      fetchAttachments(sec1.IssueNumber, recordId);
    } catch (err) {
      toast.error(err.message || 'Failed to post note');
    } finally {
      setPostingComment(false);
    }
  }

  async function uploadSectionFiles(files, tab, allowed = true, denyMessage = 'You do not have permission to upload files here') {
    if (!files?.length) return;
    if (!allowed) {
      toast.error(denyMessage);
      return;
    }
    if (!sec1.IssueNumber && !recordId) {
      toast.error('Save issue details first before uploading attachments');
      return;
    }
    setUploadingFile(true);
    try {
      const externalId = tab === 'ATTACHMENT' ? null : recordId;
      for (const file of files) {
        await uploadIssueFile(file, tab, externalId);
      }
      toast.success('Attachments uploaded successfully!');
      fetchAttachments(sec1.IssueNumber, recordId);
      fetchLogs(sec1.IssueNumber, recordId);
    } catch (err) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleFileUpload(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (!isAdmin && ppcStatusLockReason) {
      toast.error(ppcStatusLockReason);
      e.target.value = '';
      return;
    }
    if (!isAdmin && isClosed) {
      toast.error('Record is closed');
      e.target.value = '';
      return;
    }

    if (!sec1.IssueNumber && !recordId) {
      toast.error('Save issue details first before uploading attachments');
      e.target.value = '';
      return;
    }

    if (files.some((file) => file.size > 20 * 1024 * 1024 || file.size === 0)) {
      toast.error('Each file must be between 1 byte and 20MB');
      e.target.value = '';
      return;
    }

    setUploadingFile(true);
    try {
      for (const file of files) {
        await uploadIssueFile(file, 'ATTACHMENT', null);
      }
      toast.success('Attachments uploaded successfully!');
      fetchAttachments(sec1.IssueNumber, recordId);
      fetchLogs(sec1.IssueNumber, recordId);
    } catch (err) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  }

  async function handleDeleteAttachment(att) {
    const attTab = String(att?.Tab || 'ATTACHMENT').toUpperCase();
    const allowed =
      isAdmin ||
      (attTab === 'FORM' && canEditSection1) ||
      (attTab === 'PPC' && canEditPPC) ||
      (attTab === 'HANDLER' && canEditHandler) ||
      (attTab === 'TASK_PPC' && canEditTaskStatusPPC) ||
      (attTab === 'TASK_HANDLER' && canEditHandler) ||
      ((attTab === 'ATTACHMENT' || attTab === 'LOGS') && canDeleteAttachment);
    if (!allowed) {
      toast.error('You do not have permission to delete this attachment');
      return;
    }
    if (!isAdmin && isClosed) {
      toast.error('Record is closed');
      return;
    }
    if (!confirm(`Are you sure you want to delete attachment "${att.FileName}"?`)) {
      return;
    }
    setDeletingAttachmentId(att.Id);
    try {
      const res = await fetch('/api/issues/attachments', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attachmentId: att.Id,
          issueId: recordId,
          issueNumber: sec1.IssueNumber,
          userTag: getUserTag(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to delete attachment');
      }
      toast.success('Attachment deleted successfully');
      fetchAttachments(sec1.IssueNumber, recordId);
      fetchLogs(sec1.IssueNumber, recordId);
    } catch (err) {
      toast.error(err.message || 'Failed to delete attachment');
    } finally {
      setDeletingAttachmentId(null);
    }
  }

  async function handleDeleteRecord() {
    if (!isAdmin) {
      toast.error('You do not have permission to delete issues');
      return;
    }
    if (!recordId && !sec1.IssueNumber) {
      toast.error('No record found to delete');
      return;
    }
    setDeletingIssue(true);
    try {
      const res = await fetch('/api/issues/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: recordId,
          issueNumber: sec1.IssueNumber,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to delete issue');
      }
      toast.success('Issue deleted successfully');
      setShowDeleteModal(false);
      router.push('/mg_major_issues/view');
    } catch (err) {
      toast.error(err.message || 'Failed to delete issue');
      setDeletingIssue(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[420px] rounded-2xl border border-border/80 bg-card/60 backdrop-blur-xl p-8">
        <div className="flex flex-col items-center gap-3.5 text-center">
          <div className="relative">
            <div className="size-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">Loading data, please wait...</h3>
            <p className="text-xs text-muted-foreground">Fetching issue record and associated details</p>
          </div>
        </div>
      </div>
    );
  }

  const userOptions = allUsers.map((u) => ({
    EmployeeId: u.EmployeeId,
    Username: u.Username,
    Position: u.Position || '',
    value: u.EmployeeId,
    label: `${u.EmployeeId} - ${u.Username} (${u.Position || u.Department || 'Staff'})`,
  }));

  const assignedHeadList = (sec1.ResponsibleSectionHeadId || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((empId) => {
      const u = allUsers.find((x) => x.EmployeeId === empId);
      const name = u?.Username || empId;
      const statusObj = handlerStatuses.find((h) => h.HandlerEmpId === empId);
      return {
        empId,
        name,
        position: u?.Position || 'Section Head',
        status: statusObj?.Status || 'Open',
        updatedAt: statusObj?.UpdatedAt,
      };
    });

  const lockedResponsibleHeadIds = isAdmin
    ? []
    : Array.from(new Set([
        ...originalResponsibleHeadIds,
        ...String(sec1.ResponsibleSectionHeadId || '')
          .split(',')
          .map((employeeId) => employeeId.trim())
          .filter(Boolean),
      ]));

  const assignableUserOptions = userOptions.filter(
    (u) => String(u.EmployeeId).trim().toUpperCase() !== String(raisedPersonId || '').trim().toUpperCase()
  );

  const sortedAttachments = sortAttachmentsByStage(attachments);
  const issueDetailAttachments = sortedAttachments.filter(
    (attachment) => String(attachment.Tab || '').toUpperCase() === 'FORM'
  );
  const ppcAttachments = sortedAttachments.filter(
    (attachment) => String(attachment.Tab || '').toUpperCase() === 'PPC'
  );
  const handlerAttachments = sortedAttachments.filter(
    (attachment) => String(attachment.Tab || '').toUpperCase() === 'HANDLER'
  );
  const taskHandlerAttachments = sortedAttachments.filter(
    (attachment) => String(attachment.Tab || '').toUpperCase() === 'TASK_HANDLER'
  );
  const canManageFormAttachments = !section1Disabled;
  const hasSavedRecord = Boolean(recordId > 0 && sec1.IssueNumber);

  return (
    <div className="flex-1 space-y-4">
      <div className="flex flex-col justify-between gap-3 border-b border-border/60 px-2 py-2 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              {recordId ? `Issue #${sec1.IssueNumber || recordId}` : 'New Issue Tracking Record'}
            </h1>
            {isAdmin && (
              <span className="rounded-full bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                Admin
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Major issues tracking record with audit trail, handler splits, and file attachments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && recordId > 0 && (
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/20 hover:border-destructive/50 transition-all shadow-xs cursor-pointer shrink-0"
              title="Delete this issue record"
            >
              <Trash2 className="size-3.5" />
              <span>Delete Issue</span>
            </button>
          )}
          <StatusPill status={isClosed ? 'Closed' : 'Pending'} size="md" />
          {sec3.TaskCompletionStatusByPPC && (
            <span className="text-xs px-2.5 py-1 rounded-full border border-border bg-card font-medium text-foreground">
              PPC: {sec3.TaskCompletionStatusByPPC}
            </span>
          )}
        </div>
      </div>

      {isClosed && !isAdmin && (
        <div className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          <div>
            <p className="text-sm font-semibold text-destructive">Record Closed</p>
            <p className="text-xs text-muted-foreground">
              This issue has been closed by both Handler and PPC. All fields and tabs are locked.
            </p>
          </div>
        </div>
      )}

      <SectionCard
        title="Issue Details"
        locked={section1Disabled}
        lockReason={lockReasonSection1}
        onSave={handleSaveSection1}
        onReset={recordId > 0 && !isAdmin ? undefined : () => {
          if (recordId) {
            setSec1((current) => ({
              ...EMPTY_SECTION_1,
              IssueNumber: current.IssueNumber,
              DateRaised: current.DateRaised,
              TimeRaised: current.TimeRaised,
              RaisedPersonId: current.RaisedPersonId,
              RaisedPersonName: current.RaisedPersonName,
            }));
          } else {
            const istNow = getCurrentISTDateTime();
            setSec1((current) => ({
              ...EMPTY_SECTION_1,
              ...istNow,
              IssueNumber: current.IssueNumber,
              ...(!isAdmin ? {
                ResponsibleSectionHeadId: current.ResponsibleSectionHeadId,
                ResponsibleSectionHeadName: current.ResponsibleSectionHeadName,
              } : {}),
              RaisedPersonId: defaultRaisedEmpId,
              RaisedPersonName: defaultRaisedName,
            }));
            fetchNextIssueNumber(istNow.DateRaised);
            setPendingFormFiles([]);
          }
          setValError1('');
        }}
        saveState={saveState1}
        validationError={valError1}
      >
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2">
          <div>
            <FieldLabel htmlFor="IssueNumber">Issue Number</FieldLabel>
            <input
              id="IssueNumber"
              type="text"
              value={sec1.IssueNumber}
              placeholder={issueNumberLoading ? 'Generating issue number...' : 'Generated automatically'}
              disabled
              aria-busy={issueNumberLoading}
              className={inputCls(true)}
            />
            {issueNumberError && <p role="alert" className="mt-1 text-[11px] text-destructive">{issueNumberError}</p>}
          </div>

          <div>
            <FieldLabel htmlFor="DateRaised">Date Raised</FieldLabel>
            <input
              id="DateRaised"
              type="date"
              value={sec1.DateRaised}
              disabled={adminOnlyFieldsDisabled}
              onChange={(e) => {
                const val = e.target.value;
                setSec1((p) => ({ ...p, DateRaised: val }));
                if (!recordId && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
                  fetchNextIssueNumber(val);
                }
              }}
              className={inputCls(adminOnlyFieldsDisabled)}
            />
          </div>

          <div>
            <FieldLabel htmlFor="TimeRaised">Raised Time</FieldLabel>
            <input
              id="TimeRaised"
              type="time"
              value={formatTimeForInput(sec1.TimeRaised)}
              disabled
              className={inputCls(true)}
            />
          </div>

          <div>
            <FieldLabel htmlFor="RaisedSection">Raised Section</FieldLabel>
            <Combobox
              options={dropdowns.RaisedSection || []}
              value={sec1.RaisedSection}
              onChange={(val) => setSec1((p) => ({ ...p, RaisedSection: val }))}
              placeholder="Select Raised Section"
              disabled={adminOnlyFieldsDisabled}
            />
          </div>

          <div>
            <FieldLabel htmlFor="SubSection">Sub Section</FieldLabel>
            <Combobox
              options={dropdowns.SubSection || []}
              value={sec1.SubSection}
              onChange={(val) => setSec1((p) => ({ ...p, SubSection: val }))}
              placeholder="Select Sub Section"
              disabled={adminOnlyFieldsDisabled}
            />
          </div>

          <div>
            <FieldLabel htmlFor="RaisedPerson">Raised Person</FieldLabel>
            <Combobox
              options={userOptions}
              value={
                userOptions.find(
                  (u) => String(u.value).trim().toUpperCase() === String(raisedPersonId || '').trim().toUpperCase()
                )?.value || raisedPersonId
              }
              onChange={(val) => {
                const u = allUsers.find((x) => String(x.EmployeeId) === String(val));
                setSec1((p) => ({
                  ...p,
                  RaisedPersonId: val,
                  RaisedPersonName: u?.Username || u?.FullName || '',
                }));
              }}
              placeholder="Select Raised Person"
              disabled={adminOnlyFieldsDisabled}
            />
          </div>

          <div>
            <FieldLabel htmlFor="TypeOfRequest">Type of Request</FieldLabel>
            <Combobox
              options={dropdowns.TypeOfRequest || []}
              value={sec1.TypeOfRequest}
              onChange={(val) => setSec1((p) => ({ ...p, TypeOfRequest: val }))}
              placeholder="Select Request Type"
              disabled={adminOnlyFieldsDisabled}
            />
          </div>

          <div>
            <FieldLabel htmlFor="EffectsOn">Effects On</FieldLabel>
            <Combobox
              options={dropdowns.EffectsOn || []}
              value={sec1.EffectsOn}
              onChange={(val) => setSec1((p) => ({ ...p, EffectsOn: val }))}
              placeholder="Select Effects On"
              disabled={adminOnlyFieldsDisabled}
            />
          </div>

          <div className="md:col-span-2">
            <FieldLabel htmlFor="Description">Description</FieldLabel>
            <textarea
              id="Description"
              value={sec1.Description}
              onChange={(e) => setSec1((p) => ({ ...p, Description: e.target.value }))}
              disabled={adminOnlyFieldsDisabled}
              rows={5}
              placeholder="Describe the issue in detail..."
              className={cn(
                'max-h-36 w-full overflow-y-auto rounded-xl border border-border/80 bg-card/60 p-2 text-xs shadow-sm backdrop-blur transition-all outline-none',
                'text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20',
                adminOnlyFieldsDisabled ? 'cursor-not-allowed opacity-50 bg-muted/40' : 'cursor-text'
              )}
            />
          </div>

          <div>
            <FieldLabel htmlFor="ResponsibleSection">Responsible Section</FieldLabel>
            <Combobox
              options={dropdowns.ResponsibleSection || []}
              value={sec1.ResponsibleSection}
              onChange={(val) => setSec1((p) => ({ ...p, ResponsibleSection: val }))}
              placeholder="Select Responsible Section"
              disabled={adminOnlyFieldsDisabled}
            />
          </div>

          <div>
            <FieldLabel>Issue Informed to First Level</FieldLabel>
            <Combobox
              options={userOptions}
              value={sec1.FirstLevelInformedId}
              onChange={(val) => {
                const u = allUsers.find((x) => x.EmployeeId === val);
                setSec1((p) => ({ ...p, FirstLevelInformedId: val, FirstLevelInformedName: u?.Username || '' }));
              }}
              placeholder="Select First Level Contact"
              disabled={adminOnlyFieldsDisabled}
            />
          </div>

          <div className="md:col-span-2" hidden={!recordId}>
            <FieldLabel required={false}>Responsible Section Head (Multi-Select)</FieldLabel>
            <MultiSelectCombobox
              options={assignableUserOptions}
              value={sec1.ResponsibleSectionHeadId}
              lockedValues={lockedResponsibleHeadIds}
              onChange={(valStr, selectedObjs) => {
                const names = selectedObjs.map((o) => o.Username || o.label || o.EmployeeId).join(', ');
                setSec1((p) => ({
                  ...p,
                  ResponsibleSectionHeadId: valStr,
                  ResponsibleSectionHeadName: names,
                }));
              }}
              placeholder="Select one or more Responsible Section Heads..."
              disabled={section1Disabled}
            />
          </div>

          <div className="md:col-span-2">
            <FieldLabel htmlFor="issueDetailAttachments" required={!recordId}>
              {!recordId ? 'Issue Details Attachment' : 'Issue Details Attachments (Optional)'}
            </FieldLabel>
            <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">
                  {!recordId
                    ? 'At least one supporting file is required. Select one file at a time, up to 20MB.'
                    : 'Optional supporting files. Select one file at a time, up to 20MB.'}
                </p>
                <button
                  type="button"
                  onClick={() => formFileInputRef.current?.click()}
                  disabled={!canManageFormAttachments || section1Disabled || uploadingFile}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="size-3.5" />
                  Add file
                </button>
                <input
                  ref={formFileInputRef}
                  id="issueDetailAttachments"
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.gif,.webp,.bmp"
                  className="hidden"
                  disabled={!canManageFormAttachments || section1Disabled || uploadingFile}
                  onChange={(event) => handleFileSelection(event, setPendingFormFiles, { single: true })}
                />
              </div>
              {(issueDetailAttachments.length > 0 || pendingFormFiles.length > 0) ? (
                <ul className="mt-2 space-y-1">
                  {issueDetailAttachments.map((attachment) => (
                    <li key={`saved-${attachment.Id}`} className="flex items-center gap-2 text-xs">
                      <Paperclip className="size-3 shrink-0 text-primary" />
                      <a href={attachment.FilePath} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate hover:underline">
                        {attachment.FileName}
                      </a>
                      <span className="shrink-0 text-[10px] text-muted-foreground">Saved</span>
                    </li>
                  ))}
                  {pendingFormFiles.map((file) => (
                    <li key={`${file.name}-${file.lastModified}`} className="flex items-center gap-2 text-xs">
                      <Paperclip className="size-3 shrink-0 text-primary" />
                      <span className="min-w-0 truncate">{file.name}</span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">Ready</span>
                      <button
                        type="button"
                        onClick={() => setPendingFormFiles((current) => current.filter((item) => item !== file))}
                        disabled={!canManageFormAttachments || uploadingFile}
                        aria-label={`Remove ${file.name}`}
                        className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-50"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {!recordId
                    ? 'No issue details attachment selected (at least one required).'
                    : 'No issue details attachment selected (optional).'}
                </p>
              )}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* {hasSavedRecord ? ( */}
      {false ? (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border/70 pb-2 scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('ppc')}
            className={cn(
              'flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'ppc'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <ClipboardCheck className="size-4" />
            <span>PPC</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('handler')}
            className={cn(
              'flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'handler'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <Wrench className="size-4" />
            <span>Handler</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={cn(
              'flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'stats'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <Info className="size-4" />
            <span>Stats</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('attachments')}
            className={cn(
              'flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'attachments'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <Paperclip className="size-4" />
            <span>Attachments</span>
            {attachments.length > 0 && (
              <span className={cn(
                'rounded-full px-1.5 py-0.2 text-[10px] font-bold',
                activeTab === 'attachments' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
              )}>
                {attachments.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={cn(
              'flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'logs'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <MessageSquare className="size-4" />
            <span>Logs & Notes</span>
            {logs.length > 0 && (
              <span className={cn(
                'rounded-full px-1.5 py-0.2 text-[10px] font-bold',
                activeTab === 'logs' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
              )}>
                {logs.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('taskStatus')}
            className={cn(
              'flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer select-none',
              activeTab === 'taskStatus'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <ListChecks className="size-4" />
            <span>Task Status</span>
            {assignedHeadList.length > 0 && (
              <span className={cn(
                'rounded-full px-1.5 py-0.2 text-[10px] font-bold',
                activeTab === 'taskStatus' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
              )}>
                {assignedHeadList.length}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'ppc' && (
          <SectionCard
            title="PPC Review & Target"
            locked={!canEditPPC}
            lockReason={lockReasonPPC}
            onSave={handleSavePPC}
            onReset={() => {
              setSec2({ ...EMPTY_SECTION_2 });
              setValError2('');
            }}
            saveState={saveState2}
            validationError={valError2}
          >
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-3">
              <div>
                <FieldLabel htmlFor="PriorityCategory">Priority Category</FieldLabel>
                <Combobox
                  options={dropdowns.PriorityCategory || []}
                  value={sec2.PriorityCategory}
                  onChange={(val) => setSec2((p) => ({ ...p, PriorityCategory: val }))}
                  placeholder="Select Priority"
                  disabled={!canEditPPC}
                />
              </div>

              <div>
                <FieldLabel htmlFor="ExpectedTargetDate">Expected Target Date</FieldLabel>
                <input
                  id="ExpectedTargetDate"
                  type="date"
                  value={sec2.ExpectedTargetDate}
                  onChange={(e) => {
                    const targetDate = e.target.value;
                    setSec2((p) => ({ ...p, ExpectedTargetDate: targetDate }));
                    setSec3((p) => ({
                      ...p,
                      TaskCompletionPeriod: calcPeriod(targetDate, p.ActualTaskCompletionDate),
                    }));
                  }}
                  disabled={!canEditPPC}
                  className={inputCls(!canEditPPC)}
                />
              </div>

              <div>
                <FieldLabel htmlFor="SubmissionStatus">
                  Submission Status
                  {ppcSubmittedAt ? ` (${formatISTDateTime(ppcSubmittedAt)})` : ''}
                </FieldLabel>
                <Combobox
                  options={dropdowns.SubmissionStatus || []}
                  value={sec2.SubmissionStatus}
                  onChange={(val) => setSec2((p) => ({ ...p, SubmissionStatus: val }))}
                  placeholder="Select Status"
                  disabled={!canEditPPC}
                />
              </div>
            </div>
            <div className="mt-4">
              <SectionAttachmentBox
                title="Investigation Attachments (Optional)"
                description="Optional files attached by PPC during investigation."
                files={ppcAttachments}
                canUpload={canEditPPC}
                canDelete={canEditPPC}
                uploading={uploadingFile}
                deletingId={deletingAttachmentId}
                onUpload={(files) => uploadSectionFiles(files, 'PPC', canEditPPC, lockReasonPPC)}
                onDelete={handleDeleteAttachment}
              />
            </div>
          </SectionCard>
        )}

        {activeTab === 'handler' && (
          <SectionCard
            title="Handler Execution Target & Actuals"
            locked={!canEditHandler}
            lockReason={lockReasonHandler}
            onSave={handleSaveHandler}
            onReset={() => {
              setSec3({ ...EMPTY_SECTION_3 });
              setValError3('');
            }}
            saveState={saveState3}
            validationError={valError3}
          >
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2">
              <div>
                <FieldLabel htmlFor="HandlerGivenTarget">Handler Given Target</FieldLabel>
                <input
                  id="HandlerGivenTarget"
                  type="date"
                  value={sec3.HandlerGivenTarget}
                  onChange={(e) => setSec3((p) => ({ ...p, HandlerGivenTarget: e.target.value }))}
                  disabled={!canEditHandler}
                  className={inputCls(!canEditHandler)}
                />
              </div>

              <div>
                <FieldLabel htmlFor="ActualTaskCompletionDate">Actual Task Completion Date</FieldLabel>
                <input
                  id="ActualTaskCompletionDate"
                  type="date"
                  value={sec3.ActualTaskCompletionDate}
                  onChange={(e) => {
                    const dateVal = e.target.value;
                    setSec3((p) => ({
                      ...p,
                      ActualTaskCompletionDate: dateVal,
                      TaskCompletionPeriod: calcPeriod(sec2.ExpectedTargetDate, dateVal),
                    }));
                  }}
                  disabled={!canEditHandler}
                  className={inputCls(!canEditHandler)}
                />
              </div>

              <div className="md:col-span-2">
                <FieldLabel htmlFor="TaskCompletionPeriod" required={false}>Task Completion Period</FieldLabel>
                <div className="flex items-center gap-3">
                  <input
                    id="TaskCompletionPeriod"
                    type="text"
                    value={sec3.TaskCompletionPeriod}
                    disabled
                    placeholder="Calculated from Expected Target Date & Actual Date"
                    className={inputCls(true)}
                  />
                </div>
              </div>
            </div>
            <div className="mt-4">
              <SectionAttachmentBox
                title="Action Taken Attachments (Optional)"
                description="Optional files attached by handlers showing action taken."
                files={handlerAttachments}
                canUpload={canEditHandler}
                canDelete={canEditHandler}
                uploading={uploadingFile}
                deletingId={deletingAttachmentId}
                onUpload={(files) => uploadSectionFiles(files, 'HANDLER', canEditHandler, lockReasonHandler)}
                onDelete={handleDeleteAttachment}
              />
            </div>
          </SectionCard>
        )}

        {activeTab === 'stats' && (
          <div className="rounded-2xl border border-border/80 bg-card/70 p-5 shadow-sm backdrop-blur-xl space-y-4">
            <div className="border-b border-border/60 pb-3">
              <span className="text-sm font-semibold text-foreground">Record Metadata & Audit Details</span>
              <p className="text-xs text-muted-foreground mt-0.5">
                System tracking timestamps and user identities.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-xl border border-border/60 bg-card/60 p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Issue Number</span>
                <p className="text-sm font-bold text-foreground">{sec1.IssueNumber || 'Pending'}</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/60 p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Internal SNo / ID</span>
                <p className="text-sm font-bold text-foreground">#{metaStats.SNo || recordId || '—'}</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/60 p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Created By</span>
                <p className="text-xs font-medium text-foreground truncate">{metaStats.CreatedBy || '—'}</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/60 p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Created At</span>
                <p className="text-xs font-medium text-foreground">{formatDateTime(metaStats.CreatedAt)}</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/60 p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Last Updated By</span>
                <p className="text-xs font-medium text-foreground truncate">{metaStats.UpdatedBy || '—'}</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/60 p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Last Updated At</span>
                <p className="text-xs font-medium text-foreground">{formatDateTime(metaStats.UpdatedAt)}</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/60 p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Total Logs Count</span>
                <p className="text-sm font-bold text-foreground">{logs.length}</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/60 p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">Attachments Count</span>
                <p className="text-sm font-bold text-foreground">{attachments.length}</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'attachments' && (
          <div className="rounded-2xl border border-border/80 bg-card/70 p-5 shadow-sm backdrop-blur-xl space-y-5">
            {!isAdmin && ppcStatusLockReason && (
              <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                <span>{ppcStatusLockReason}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
              <div>
                <span className="text-sm font-semibold text-foreground">Issue Attachments</span>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Attach PDFs, images, documents, or spreadsheets (max 20MB).
                </p>
              </div>

              {canUploadAttachment && (
                <label className="flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-sm cursor-pointer shrink-0">
                  {uploadingFile ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Upload className="size-3.5" />
                  )}
                  <span>{uploadingFile ? 'Uploading...' : 'Upload Attachment'}</span>
                  <input
                    type="file"
                    className="hidden"
                    multiple
                    disabled={uploadingFile}
                    onChange={handleFileUpload}
                  />
                </label>
              )}
            </div>

            {loadingAttachments ? (
              <div className="py-8 flex items-center justify-center text-muted-foreground gap-2">
                <Loader2 className="size-5 animate-spin text-primary" />
                <span className="text-xs">Loading attachments...</span>
              </div>
            ) : sortedAttachments.length === 0 ? (
              <div className="py-12 border-2 border-dashed border-border/60 rounded-xl text-center space-y-2">
                <Paperclip className="size-8 mx-auto text-muted-foreground/60" />
                <p className="text-xs font-medium text-muted-foreground">No attachments added yet.</p>
                {canUploadAttachment && (
                  <p className="text-[11px] text-muted-foreground">Click the upload button above to add documents.</p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sortedAttachments.map((att) => {
                  const stage = getAttachmentStage(att.Tab);
                  const isImg = isImageAttachment(att);
                  return (
                  <div
                    key={att.Id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/60 p-3.5 hover:border-primary/40 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isImg ? (
                        <a href={att.FilePath} target="_blank" rel="noopener noreferrer" className="size-10 rounded-lg overflow-hidden border border-border/70 shrink-0">
                          <Image src={att.FilePath} alt={att.FileName} width={80} height={80} unoptimized className="size-full object-cover" />
                        </a>
                      ) : (
                        <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <FileText className="size-4.5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="mb-1 flex items-center gap-1.5">
                          <span className={`inline-flex rounded-full border px-2 py-0.2 text-[10px] font-semibold ${stage.badgeClass}`}>
                            {stage.label}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-foreground truncate" title={att.FileName}>
                          {att.FileName}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {att.FileSize ? `${Math.round(att.FileSize / 1024)} KB` : 'File'} • {att.CreatedBy} • {formatDateTime(att.CreatedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={att.FilePath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
                      >
                        <ExternalLink className="size-3 text-primary" />
                        <span>View</span>
                      </a>
                      {canDeleteAttachment && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att)}
                          disabled={deletingAttachmentId === att.Id}
                          className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/20 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Delete attachment"
                        >
                          {deletingAttachmentId === att.Id ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Trash2 className="size-3" />
                          )}
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="rounded-2xl border border-border/80 bg-card/70 p-5 shadow-sm backdrop-blur-xl space-y-5">
            <div className="border-b border-border/60 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-sm font-semibold text-foreground">Activity Stream & Work Notes</span>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Comprehensive audit timeline of comments, status updates, and field changes.
                </p>
              </div>

              <div className="w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                <div className="inline-flex items-center rounded-xl border border-border/80 bg-background/80 p-1 shadow-xs shrink-0 whitespace-nowrap min-w-max">
                  <button
                    type="button"
                    onClick={() => setLogFilter('all')}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap',
                      logFilter === 'all'
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    )}
                  >
                    <span>All Logs</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.2 text-[10px] font-mono leading-none',
                        logFilter === 'all'
                          ? 'bg-primary-foreground/20 text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      )}
                    >
                      {displayLogs.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLogFilter('comments')}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap',
                      logFilter === 'comments'
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    )}
                  >
                    <MessageSquare className="size-3" />
                    <span>Comments</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.2 text-[10px] font-mono leading-none',
                        logFilter === 'comments'
                          ? 'bg-primary-foreground/20 text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      )}
                    >
                      {commentsCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLogFilter('activity')}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap',
                      logFilter === 'activity'
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    )}
                  >
                    <HistoryIcon className="size-3" />
                    <span>Activity</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.2 text-[10px] font-mono leading-none',
                        logFilter === 'activity'
                          ? 'bg-primary-foreground/20 text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      )}
                    >
                      {activityCount}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {!isAdmin && ppcStatusLockReason && (
              <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                <span>{ppcStatusLockReason}</span>
              </div>
            )}

            <div className="rounded-xl border border-border/80 bg-background/80 p-3 space-y-2.5">
              <FieldLabel htmlFor="workNote" required={false}>Add Work Note / Comment</FieldLabel>
              <div className="relative">
                <textarea
                  id="workNote"
                  rows={2}
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  disabled={!canPostWorkNote || postingComment || Boolean(commentAttachmentLogId)}
                  placeholder={
                    !isAdmin && ppcStatusLockReason
                      ? ppcStatusLockReason
                      : !canPostWorkNote
                      ? 'Record is closed. Work notes cannot be added.'
                      : 'Type a comment or attach files...'
                  }
                  className={cn(
                    'w-full rounded-lg border border-border/80 bg-card/60 p-2.5 pr-12 text-xs text-foreground placeholder:text-muted-foreground outline-none transition-all resize-y',
                    canPostWorkNote ? 'focus:border-primary' : 'opacity-60 cursor-not-allowed bg-muted/30'
                  )}
                />
                <input
                  ref={commentFileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.gif,.webp,.bmp"
                  className="hidden"
                  disabled={!canPostWorkNote || postingComment}
                  onChange={(event) => handleFileSelection(event, setCommentFiles)}
                />
                <button
                  type="button"
                  onClick={() => commentFileInputRef.current?.click()}
                  disabled={!canPostWorkNote || postingComment}
                  aria-label="Attach files to comment"
                  title="Attach files"
                  className="absolute bottom-2 right-2 flex size-7 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              {commentFiles.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {commentFiles.map((file) => (
                    <li key={`${file.name}-${file.lastModified}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted/40 py-1 pl-2 pr-1 text-[11px]">
                      <Paperclip className="size-3 shrink-0 text-primary" />
                      <span className="max-w-48 truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setCommentFiles((current) => current.filter((item) => item !== file))}
                        disabled={postingComment}
                        aria-label={`Remove ${file.name}`}
                        className="rounded-full p-1 text-muted-foreground hover:bg-background hover:text-destructive disabled:opacity-50"
                      >
                        <XCircle className="size-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddWorkNote}
                  disabled={!canPostWorkNote || postingComment || (!commentInput.trim() && commentFiles.length === 0)}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {postingComment ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <MessageSquare className="size-3.5" />
                  )}
                  <span>Post Work Note</span>
                </button>
              </div>
            </div>

            {loadingLogs ? (
              <div className="py-8 flex items-center justify-center text-muted-foreground gap-2">
                <Loader2 className="size-5 animate-spin text-primary" />
                <span className="text-xs">Loading activity stream...</span>
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                {logFilter === 'comments'
                  ? 'No comments found.'
                  : logFilter === 'activity'
                  ? 'No activity recorded yet.'
                  : 'No activity logged yet.'}
              </div>
            ) : (
              <div className="rounded-xl border border-border/60 bg-muted/10 p-3.5 max-h-[480px] overflow-y-auto pr-3">
                <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-border/60">
                  {filteredLogs.map((log) => {
                  let badgeColor = 'bg-blue-500/10 text-blue-500 border-blue-500/20';
                  let Icon = MessageSquare;

                  const isDel = log.LogType === 'ATTACHMENT' && (
                    (log.Comment && /delete/i.test(log.Comment)) ||
                    (log.FieldName && /delete/i.test(log.FieldName))
                  );

                  if (log.LogType === 'FIELD_CHANGE') {
                    badgeColor = 'bg-amber-500/10 text-amber-500 border-amber-500/20';
                    Icon = HistoryIcon;
                  } else if (log.LogType === 'STATUS_CHANGE') {
                    badgeColor = 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
                    Icon = Activity;
                  } else if (log.LogType === 'ATTACHMENT') {
                    badgeColor = isDel
                      ? 'bg-destructive/10 text-destructive border-destructive/20'
                      : 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20';
                    Icon = isDel ? Trash2 : Paperclip;
                  } else if (log.LogType === 'CREATE') {
                    badgeColor = 'bg-sky-500/10 text-sky-500 border-sky-500/20';
                    Icon = PlusCircle;
                  }

                  const parsedUser = parseUserTag(log.CreatedBy);
                  const isCurrentUser = Boolean(
                    currentEmpId &&
                    parsedUser.empId &&
                    parsedUser.empId.toUpperCase() === currentEmpId.toUpperCase()
                  );
                  const isSystem = parsedUser.isSystem;
                  const isAttachment = log.LogType === 'ATTACHMENT';
                  const isAttachmentDeleted = isAttachment && (
                    (log.Comment && /delete/i.test(log.Comment)) ||
                    (log.FieldName && /delete/i.test(log.FieldName))
                  );
                  const matchingAtt = isAttachment && !isAttachmentDeleted
                    ? attachments.find(
                        (a) =>
                          (log.NewValue && a.FilePath === log.NewValue) ||
                          (log.FieldName && a.FileName === log.FieldName) ||
                          (log.Comment && log.Comment.includes(a.FileName))
                      )
                    : null;
                  const attachmentPath = isAttachment && !isAttachmentDeleted ? (log.NewValue || matchingAtt?.FilePath) : null;
                  const attachmentStageTab = isAttachment ? (log.OldValue || matchingAtt?.Tab || '') : '';
                  const attachmentStage = attachmentStageTab ? getAttachmentStage(attachmentStageTab) : null;
                  const attachmentIsImg = Boolean(attachmentPath && isImageAttachment(matchingAtt || attachmentPath));
                  const attachmentName = isAttachment
                    ? (log.FieldName ||
                       matchingAtt?.FileName ||
                       log.Comment?.replace(/^(Attached file:\s*|Uploaded attachment:\s*|Deleted attachment:\s*)/i, '') ||
                       'Attachment')
                    : null;
                  const commentAttachments = log.LogType === 'COMMENT'
                    ? attachments.filter(
                        (attachment) =>
                          String(attachment.Tab || '').toUpperCase() === 'LOGS' &&
                          Number(attachment.External_Id) === Number(log.Id)
                      )
                    : [];
                  const commentImages = commentAttachments.filter(isImageAttachment);
                  const commentOtherFiles = commentAttachments.filter((file) => !isImageAttachment(file));
                  const commentEntries = log.Comment
                    ? log.LogType === 'FIELD_CHANGE'
                      ? parseFieldChangeComment(log.Comment)
                      : log.Comment.split(/\r?\n/)
                          .map((text) => text.trim())
                          .filter(Boolean)
                          .map((text) => ({ text }))
                    : [];
                  const createSnapshot = log.LogType === 'CREATE'
                    ? parseCreateLogComment(log.Comment)
                    : null;
                  const createGroups = createSnapshot?.fields.reduce((groups, field) => {
                    const [tabName, sectionName] = getAuditFieldLocation(field.field);
                    let group = groups.find(
                      (item) => item.tabName === tabName && item.sectionName === sectionName
                    );
                    if (!group) {
                      group = { tabName, sectionName, fields: [] };
                      groups.push(group);
                    }
                    group.fields.push(field);
                    return groups;
                  }, []) || [];
                  const createIssueNumber =
                    createSnapshot?.message.match(/#([^\s]+)/)?.[1] || log.IssueNumber;

                  return (
                    <div key={log.Id} className="relative group">
                      <div className="absolute -left-6 top-1 size-5 rounded-full bg-background border border-border flex items-center justify-center shadow-xs">
                        <Icon className="size-3 text-primary" />
                      </div>

                      <div className="rounded-xl border border-border/60 bg-card/70 p-3.5 shadow-xs space-y-2 hover:border-primary/40 transition-colors">
                        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border/40 pb-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-full shadow-xs',
                                isCurrentUser
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                                  : isSystem
                                  ? 'bg-muted text-muted-foreground border border-border/80'
                                  : 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                              )}
                            >
                              {isSystem ? <Activity className="size-4" /> : <User className="size-4" />}
                            </div>

                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-foreground leading-tight truncate">
                                  {parsedUser.name}
                                </span>
                                {isCurrentUser && (
                                  <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.2 text-[9px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                    You
                                  </span>
                                )}
                              </div>
                              {parsedUser.empId ? (
                                <span className="text-[10px] text-muted-foreground font-mono leading-none mt-0.5">
                                  {parsedUser.empId}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 flex-wrap">
                            {attachmentStage && (
                              <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold border', attachmentStage.badgeClass)}>
                                {attachmentStage.label}
                              </span>
                            )}
                            <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-bold border', badgeColor)}>
                              {log.LogType}
                            </span>
                            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Clock className="size-3" />
                              <span>{formatDateTime(log.CreatedAt)}</span>
                            </div>
                          </div>
                        </div>

                        {log.LogType === 'CREATE' ? (
                          <div className="space-y-3 pt-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/20 bg-sky-500/5 px-3 py-2.5">
                              <div>
                                <p className="text-sm font-semibold text-foreground">Issue created</p>
                                <p className="text-[11px] text-muted-foreground">
                                  {createGroups.length > 0
                                    ? 'Initial record details'
                                    : createSnapshot.message || 'The issue record was created.'}
                                </p>
                              </div>
                              {createIssueNumber ? (
                                <span className="rounded-md border border-sky-500/20 bg-background/70 px-2.5 py-1 font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">
                                  #{createIssueNumber}
                                </span>
                              ) : null}
                            </div>

                            {createGroups.map((group) => (
                              <section
                                key={`${group.tabName}-${group.sectionName}`}
                                className="overflow-hidden rounded-lg border border-border/60"
                              >
                                <div className="border-b border-border/50 bg-muted/30 px-3 py-2">
                                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    {group.tabName} · {group.sectionName}
                                  </span>
                                </div>
                                <dl className="grid gap-2 p-2 sm:grid-cols-2 lg:grid-cols-3">
                                  {group.fields.map((field) => (
                                    <div
                                      key={field.field}
                                      className={cn(
                                        'min-w-0 rounded-md bg-muted/20 px-2.5 py-2',
                                        field.field === 'Description' && 'sm:col-span-2 lg:col-span-3'
                                      )}
                                    >
                                      <dt className="text-[10px] font-medium text-muted-foreground">
                                        {field.field}
                                      </dt>
                                      <dd
                                        className={cn(
                                          'mt-0.5 break-words text-xs font-medium text-foreground',
                                          field.field === 'Description'
                                            ? 'max-h-40 overflow-y-auto whitespace-pre-wrap'
                                            : 'whitespace-pre-wrap'
                                        )}
                                      >
                                        {field.value && field.value.toLowerCase() !== 'none'
                                          ? field.value
                                          : '—'}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              </section>
                            ))}
                          </div>
                        ) : isAttachment ? (
                          <div className="pt-1">
                            <div
                              className={cn(
                                'flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border transition-all',
                                isAttachmentDeleted
                                  ? 'border-destructive/20 bg-destructive/5'
                                  : 'border-indigo-500/20 bg-indigo-500/5 hover:border-indigo-500/40'
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {attachmentIsImg && attachmentPath ? (
                                  <a href={attachmentPath} target="_blank" rel="noopener noreferrer" className="shrink-0 overflow-hidden rounded-lg border border-border bg-card hover:border-primary/50">
                                    <Image src={attachmentPath} alt={attachmentName} width={160} height={112} unoptimized className="h-14 w-20 object-cover" />
                                  </a>
                                ) : (
                                  <div
                                    className={cn(
                                      'size-8 rounded-lg flex items-center justify-center shrink-0',
                                      isAttachmentDeleted
                                        ? 'bg-destructive/15 text-destructive'
                                        : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                                    )}
                                  >
                                    {isAttachmentDeleted ? (
                                      <Trash2 className="size-4" />
                                    ) : (
                                      <Paperclip className="size-4" />
                                    )}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  {isAttachmentDeleted ? (
                                    <span
                                      className="text-xs font-semibold text-foreground truncate block"
                                      title={attachmentName}
                                    >
                                      {attachmentName}
                                    </span>
                                  ) : (
                                    <a
                                      href={attachmentPath || '#'}
                                      target={attachmentPath ? '_blank' : undefined}
                                      rel="noopener noreferrer"
                                      className={cn(
                                        'text-xs font-semibold text-foreground truncate block',
                                        attachmentPath ? 'hover:underline hover:text-primary cursor-pointer' : ''
                                      )}
                                      title={attachmentName}
                                    >
                                      {attachmentName}
                                    </a>
                                  )}
                                  <p
                                    className={cn(
                                      'text-[10px] mt-0.5',
                                      isAttachmentDeleted
                                        ? 'font-medium text-destructive'
                                        : 'text-muted-foreground'
                                    )}
                                  >
                                    {log.Comment || (isAttachmentDeleted ? 'Attachment deleted' : 'Attachment uploaded')}
                                  </p>
                                </div>
                              </div>

                              {!isAttachmentDeleted && attachmentPath ? (
                                <div className="flex items-center gap-2 shrink-0">
                                  <a
                                    href={attachmentPath}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
                                  >
                                    <ExternalLink className="size-3 text-primary" />
                                    <span>Open</span>
                                  </a>
                                  <a
                                    href={attachmentPath}
                                    download={attachmentName}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground border border-primary/20 px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
                                  >
                                    <Download className="size-3" />
                                    <span>Download</span>
                                  </a>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        ) : log.Comment ? (
                          <div className="space-y-2 pt-1">
                            {commentEntries.map((entry, lIdx) => {
                                const change = entry.field ? entry : formatChangeLine(entry.text);
                                if (change) {
                                  const [tabName, sectionName] = getAuditFieldLocation(change.field);

                                  return (
                                    <div
                                      key={lIdx}
                                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border border-border/60 bg-muted/30"
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold text-foreground sm:min-w-[150px]">
                                          {change.field}
                                        </span>
                                        <span className="rounded-full border border-primary/20 bg-primary/5 px-2 py-0.5 text-[10px] font-medium text-primary">
                                          {tabName} · {sectionName}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2 flex-wrap text-xs">
                                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive">
                                          <span className="text-[10px] font-semibold uppercase tracking-wider text-destructive/80">From:</span>
                                          <span className={cn(
                                            'min-w-0 max-w-[32rem] whitespace-pre-wrap break-words font-medium line-through',
                                            change.field === 'Description' && 'max-h-40 overflow-y-auto'
                                          )}>
                                            {change.oldVal || '(empty)'}
                                          </span>
                                        </div>
                                        <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                                          <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600/80 dark:text-emerald-400/80">To:</span>
                                          <span className={cn(
                                            'min-w-0 max-w-[32rem] whitespace-pre-wrap break-words font-bold',
                                            change.field === 'Description' && 'max-h-40 overflow-y-auto'
                                          )}>
                                            {change.newVal || '(empty)'}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                }
                                return (
                                  <p key={lIdx} className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">
                                    {entry.text}
                                  </p>
                                );
                              })}
                            {commentImages.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {commentImages.map((attachment) => (
                                    <a
                                    key={attachment.Id}
                                    href={attachment.FilePath}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={attachment.FileName}
                                    className="block overflow-hidden rounded-lg border border-border bg-card hover:border-primary/50"
                                  >
                                    <Image src={attachment.FilePath} alt={attachment.FileName || 'Comment image'} width={160} height={112} unoptimized className="h-16 w-24 object-cover" />
                                  </a>
                                ))}
                              </div>
                            )}
                            {commentOtherFiles.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {commentOtherFiles.map((attachment) => (
                                  <a
                                    key={attachment.Id}
                                    href={attachment.FilePath}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs hover:border-primary/40 hover:text-primary"
                                  >
                                    <Paperclip className="size-3 shrink-0" />
                                    <span className="max-w-56 truncate">{attachment.FileName}</span>
                                    <ExternalLink className="size-3 shrink-0" />
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : log.OldValue && log.NewValue ? (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border border-border/60 bg-muted/30 mt-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-foreground sm:min-w-[150px]">
                                {log.FieldName}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap text-xs">
                              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-destructive/80">From:</span>
                                <span className="font-medium line-through">{log.OldValue}</span>
                              </div>
                              <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600/80 dark:text-emerald-400/80">To:</span>
                                <span className="font-bold">{log.NewValue}</span>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'taskStatus' && (
          <div className="space-y-5">
            {!isAdmin && ppcStatusLockReason && (
              <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                <span>{ppcStatusLockReason}</span>
              </div>
            )}

            <div className="rounded-2xl border border-border/80 bg-card/70 p-5 shadow-sm backdrop-blur-xl space-y-4">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">Task Completion Status — By PPC</span>
                  <span className="text-xs text-muted-foreground">(Role: PPC)</span>
                </div>
                <div className="flex items-center gap-2">
                  {saveStateTaskStatus === 'loading' && <Loader2 className="size-3.5 animate-spin text-primary" />}
                  {sec3.TaskCompletionStatusByPPC && (
                    <StatusPill status={sec3.TaskCompletionStatusByPPC} size="sm" />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <FieldLabel htmlFor="TaskCompletionStatusByPPC">Select Status By PPC</FieldLabel>
                  <Combobox
                    options={dropdowns.TaskCompletionStatusByPPC || ['Open', 'In Progress', 'Closed', 'Terminated']}
                    value={sec3.TaskCompletionStatusByPPC}
                    onChange={(val) => {
                      setSec3((p) => ({ ...p, TaskCompletionStatusByPPC: val }));
                      if (val) handleSaveTaskStatusPPC(val);
                    }}
                    placeholder="Select PPC Status"
                    disabled={!canEditTaskStatusPPC || saveStateTaskStatus === 'loading'}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border/80 bg-card/70 p-5 shadow-sm backdrop-blur-xl space-y-4">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div>
                  <span className="text-sm font-semibold text-foreground">Task Completion Status — By Handler</span>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Individual completion status per responsible section head.
                  </p>
                </div>
                <span className="rounded-full bg-primary/10 border border-primary/20 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  {assignedHeadList.length} Assigned Head(s)
                </span>
              </div>

              {!isAdmin && !isHandlerUnlocked && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                  <span>Handler status and verification attachments unlock after PPC closes Task Completion Status by PPC.</span>
                </div>
              )}

              {assignedHeadList.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No Responsible Section Head selected in Issue Details. Select heads above to track their individual status.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {assignedHeadList.map((head) => {
                    const isCurrentUserThisHead = currentEmpId.toUpperCase() === head.empId.toUpperCase();
                    const canEditThisHead = isAdmin || (isHandlerUnlocked && !isClosed && isCurrentUserThisHead);

                    return (
                      <div
                        key={head.empId}
                        className={cn(
                          'rounded-xl border p-4 transition-all shadow-sm flex flex-col justify-between gap-3',
                          isCurrentUserThisHead ? 'border-primary/40 bg-primary/5' : 'border-border/60 bg-card/60'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                              {head.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                <span>{head.name}</span>
                                {isCurrentUserThisHead && (
                                  <span className="rounded bg-primary/20 px-1.5 py-0.2 text-[10px] font-bold text-primary">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {head.empId} • {head.position}
                              </p>
                            </div>
                          </div>

                          <StatusPill status={head.status} size="sm" />
                        </div>

                        <div className="pt-2 border-t border-border/40 flex items-center gap-2">
                          <div className="flex-1">
                            <Combobox
                              options={['Open', 'In Progress', 'Closed', 'Terminated']}
                              value={head.status}
                              disabled={!canEditThisHead || savingHandlerEmp === head.empId}
                              onChange={(status) => handleSaveIndividualHandlerStatus(head.empId, head.name, status)}
                              placeholder="Select handler status"
                              className="h-9 bg-background text-xs"
                            />
                          </div>

                          {savingHandlerEmp === head.empId && (
                            <Loader2 className="size-4 animate-spin text-primary" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <SectionAttachmentBox
                title="Verification Attachments (Optional)"
                description="Optional verification files uploaded by assigned persons."
                files={taskHandlerAttachments}
                canUpload={canEditHandler}
                canDelete={canEditHandler}
                uploading={uploadingFile}
                deletingId={deletingAttachmentId}
                onUpload={(files) => uploadSectionFiles(files, 'TASK_HANDLER', canEditHandler, lockReasonHandler)}
                onDelete={handleDeleteAttachment}
                compact
              />
            </div>
          </div>
        )}
        </div>
      ) : (
        <div hidden className="rounded-2xl border border-dashed border-border/80 bg-card/40 p-8 text-center space-y-2">
          <Info className="size-6 text-muted-foreground mx-auto" />
          <p className="text-xs font-semibold text-foreground">Save Issue Details to unlock remaining sections</p>
          <p className="text-[11px] text-muted-foreground max-w-md mx-auto">
            Once you fill out the required Issue Details above and click &quot;Save Issue Details&quot;, an Issue Number will be generated, unlocking PPC, Handler, Task Status, Attachments, and Activity Log tabs.
          </p>
        </div>
      )}

      {showDeleteModal && (
        <div ref={deleteModalRef} className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl border border-border/80 bg-card p-5 sm:p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="size-10 rounded-xl bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
                <AlertTriangle className="size-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-foreground">Confirm Issue Deletion</h3>
                <p className="text-xs text-muted-foreground">
                  Are you sure to delete this issue from database?
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border/60 bg-muted/40 p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2 border-b border-border/40 pb-2">
                <span className="text-muted-foreground font-medium shrink-0">Issue No:</span>
                <span className="font-bold text-foreground truncate">{sec1.IssueNumber || recordId}</span>
              </div>
              <div className="flex items-start justify-between gap-2 border-b border-border/40 pb-2">
                <span className="text-muted-foreground font-medium shrink-0">Raised By:</span>
                <span className="font-semibold text-foreground truncate">
                  {sec1.RaisedPersonName ? `${sec1.RaisedPersonName} (${sec1.RaisedPersonId})` : sec1.RaisedPersonId || 'N/A'}
                </span>
              </div>
              <div className="space-y-1 pt-0.5">
                <span className="text-muted-foreground font-medium block">Description:</span>
                <p className="max-h-24 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words rounded-lg border border-border/40 bg-background/60 p-2 text-[11px] font-normal text-foreground/90">
                  {sec1.Description || 'No description provided'}
                </p>
              </div>
            </div>

            <p className="text-[11px] text-destructive/90 font-medium">
              This action cannot be undone. All logs, attachments, and handler tasks associated with this issue will be permanently deleted.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={deletingIssue}
                className="h-9 px-4 rounded-xl border border-border/80 bg-background text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteRecord}
                disabled={deletingIssue}
                className="h-9 px-4 rounded-xl bg-destructive text-xs font-semibold text-destructive-foreground hover:bg-destructive/90 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deletingIssue ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Trash2 className="size-3.5" />
                )}
                <span>{deletingIssue ? 'Deleting...' : 'Yes, Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function IssueFormPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center min-h-[420px] rounded-2xl border border-border/80 bg-card/60 backdrop-blur-xl p-8">
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <Loader2 className="size-8 animate-spin text-primary" />
            <span className="text-sm font-medium">Loading form, please wait...</span>
          </div>
        </div>
      }
    >
      <IssueFormContent />
    </Suspense>
  );
}
