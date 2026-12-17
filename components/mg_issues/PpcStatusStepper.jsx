'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const NODE_STYLES = {
  complete: {
    dot: 'border-emerald-600 bg-emerald-500 text-white shadow-xs',
    line: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  },
  progress: {
    dot: 'border-blue-600 bg-blue-500 text-white shadow-xs',
    line: 'bg-blue-500',
    badge: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25',
  },
  open: {
    dot: 'border-amber-500 bg-amber-400 text-amber-950 shadow-xs',
    line: 'bg-amber-400',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  rejected: {
    dot: 'border-rose-600 bg-rose-500 text-white shadow-xs',
    line: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25',
  },
  pending: {
    dot: 'border-muted-foreground/40 bg-background text-muted-foreground',
    line: 'bg-border',
    badge: 'bg-muted text-muted-foreground border-border',
  },
};

function formatShortDate(val) {
  if (!val) return '—';
  return String(val).split('T')[0];
}

function formatDateTime(val) {
  if (!val) return '—';
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? String(val) : parsed.toLocaleString();
}

export default function PpcStatusStepper({ row }) {
  const [tooltip, setTooltip] = useState(null);
  const closeTimer = useRef(null);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const stages = useMemo(() => {
    const isDoneKey = (val) => ['CLOSED', 'TERMINATED', 'TERMINATE'].includes(String(val || '').trim().toUpperCase());
    const handlers = Array.isArray(row?.HandlerStatuses) ? row.HandlerStatuses : [];
    const closedHandlers = handlers.filter(
      (h) => isDoneKey(h.Status)
    ).length;
    const allHandlersClosed = handlers.length > 0 && closedHandlers === handlers.length;
    const anyHandlerActive = handlers.some((h) =>
      ['CLOSED', 'TERMINATED', 'TERMINATE', 'IN PROGRESS'].includes(String(h.Status || '').trim().toUpperCase())
    );
    const allHandlersTerminated = handlers.length > 0 && handlers.every(
      (h) => String(h.Status || '').trim().toUpperCase().includes('TERMINAT')
    );

    const submission = String(row?.SubmissionStatus || '').trim();
    const submissionKey = submission.toUpperCase();
    const ppcTask = String(row?.TaskCompletionStatusByPPC || '').trim();
    const ppcTaskKey = ppcTask.toUpperCase();
    const raisedByTask = String(row?.TaskCompletionStatusByRaisedBy || '').trim();
    const raisedByTaskKey = raisedByTask.toUpperCase();

    const updatedBy = row?.UpdatedBy || row?.CreatedBy || '—';
    const raisedBy = row?.RaisedPersonName
      ? `${row.RaisedPersonName}${row.RaisedPersonId ? ` (${row.RaisedPersonId})` : ''}`
      : row?.CreatedBy || '—';

    const stage1 = {
      id: 'raised',
      title: '1. Issue Raised',
      status: row?.IssueNumber ? 'Created' : 'Pending',
      state: row?.IssueNumber ? 'complete' : 'pending',
      updatedBy: raisedBy,
      meta: `Date: ${formatShortDate(row?.DateRaised)}`,
    };

    const isSolved = submissionKey === 'SOLVED';
    const isTerminalSubmission = isSolved || submissionKey === 'TERMINATED' || submissionKey === 'REJECTED';

    const stage2 = {
      id: 'ppcReview',
      title: '2. PPC Review',
      status: submission || 'Pending',
      state: isSolved
        ? 'complete'
        : submissionKey === 'REJECTED' || submissionKey === 'TERMINATED'
          ? 'rejected'
          : submissionKey === 'SUBMITTED'
            ? 'complete'
            : 'open',
      updatedBy,
      meta: row?.PriorityCategory
        ? `Priority: ${row.PriorityCategory}`
        : row?.PpcSubmittedAt
          ? `At: ${formatDateTime(row.PpcSubmittedAt)}`
          : 'Awaiting PPC review',
    };

    if (isTerminalSubmission) {
      return [stage1, stage2];
    }

    const stage3 = {
      id: 'handlerStatus',
      title: '3. Handler Status',
      status: handlers.length
        ? allHandlersClosed
          ? (allHandlersTerminated ? `Terminated (${closedHandlers}/${handlers.length})` : `Closed (${closedHandlers}/${handlers.length})`)
          : `In Progress (${closedHandlers}/${handlers.length})`
        : submissionKey === 'SUBMITTED'
          ? 'Pending'
          : 'Unassigned',
      state:
        allHandlersClosed
          ? (allHandlersTerminated ? 'rejected' : 'complete')
          : submissionKey === 'SUBMITTED' || anyHandlerActive || handlers.length > 0
            ? 'progress'
            : 'pending',
      updatedBy: handlers.length
        ? handlers.map((h) => `${h.HandlerName}: ${h.Status}`).join(', ')
        : updatedBy,
      meta:
        String(row?.HandlerSequenceMode || '').toLowerCase() === 'sequence'
          ? 'Mode: Sequence'
          : 'Mode: Individual',
    };

    const stage4 = {
      id: 'ppcClose',
      title: '4. PPC Status',
      status: ppcTask || 'Pending',
      state:
        ppcTaskKey === 'CLOSED'
          ? 'complete'
          : isDoneKey(ppcTaskKey)
            ? 'rejected'
            : ppcTaskKey === 'IN PROGRESS' || allHandlersClosed
              ? 'progress'
              : 'pending',
      updatedBy,
      meta: `Target: ${formatShortDate(row?.ExpectedTargetDate)}`,
    };

    const stage5 = {
      id: 'raisedByClose',
      title: '5. Raised By Status',
      status: raisedByTask || 'Pending',
      state:
        raisedByTaskKey === 'CLOSED'
          ? 'complete'
          : isDoneKey(raisedByTaskKey)
            ? 'rejected'
            : isDoneKey(ppcTaskKey)
              ? 'open'
              : 'pending',
      updatedBy: row?.RaisedByStatusName || raisedBy,
      meta: row?.UpdatedAt ? `Updated: ${formatDateTime(row.UpdatedAt)}` : '',
    };

    return [stage1, stage2, stage3, stage4, stage5];
  }, [row]);

  function openTip(event, stage) {
    clearTimeout(closeTimer.current);
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 232;
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8));
    const showBelow = window.innerHeight - rect.bottom > 120;
    const top = showBelow ? rect.bottom + 6 : Math.max(8, rect.top - 108);
    setTooltip({ left, top, stage });
  }

  function scheduleClose() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setTooltip(null), 160);
  }

  return (
    <>
      <div className="inline-flex items-center">
        {stages.map((stage, idx) => {
          const style = NODE_STYLES[stage.state] || NODE_STYLES.pending;
          const nextStyle = stages[idx + 1] ? NODE_STYLES[stages[idx + 1].state] || NODE_STYLES.pending : null;
          const connectorClass =
            stages[idx + 1]?.state === 'pending'
              ? 'bg-border'
              : nextStyle?.line || style.line;
          return (
            <div key={stage.id} className="inline-flex items-center">
              <button
                type="button"
                aria-label={`${stage.title}: ${stage.status}`}
                onMouseEnter={(e) => openTip(e, stage)}
                onMouseLeave={scheduleClose}
                onFocus={(e) => openTip(e, stage)}
                onBlur={scheduleClose}
                className={`flex size-3.5 items-center justify-center rounded-full border-[1.5px] transition-transform hover:scale-125 focus:outline-none ${style.dot}`}
              >
                <span className="size-1 rounded-full bg-current opacity-85" />
              </button>
              {idx < stages.length - 1 && (
                <span className={`h-[2px] w-2 ${connectorClass}`} />
              )}
            </div>
          );
        })}
      </div>
      {tooltip && typeof document !== 'undefined' && createPortal(
        <div
          role="tooltip"
          onMouseEnter={() => clearTimeout(closeTimer.current)}
          onMouseLeave={scheduleClose}
          style={{ position: 'fixed', left: tooltip.left, top: tooltip.top, zIndex: 1100 }}
          className="w-[232px] rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-xl"
        >
          <div className="mb-1 flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold">{tooltip.stage.title}</span>
            <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${NODE_STYLES[tooltip.stage.state]?.badge}`}>
              {tooltip.stage.status}
            </span>
          </div>
          <p className="break-words text-[10px] text-foreground/90">
            <span className="font-semibold text-muted-foreground">Updated by:</span> {tooltip.stage.updatedBy}
          </p>
          {tooltip.stage.meta && (
            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{tooltip.stage.meta}</p>
          )}
        </div>,
        document.body
      )}
    </>
  );
}
