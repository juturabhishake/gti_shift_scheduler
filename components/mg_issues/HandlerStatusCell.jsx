'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import StatusPill from '@/components/mg_issues/StatusPill';

export default function HandlerStatusCell({ row, allUsers = [] }) {
  const handlers = Array.isArray(row.HandlerStatuses) ? row.HandlerStatuses : [];
  const [popup, setPopup] = useState(null);
  const closeTimer = useRef(null);
  const isDone = (status) => ['CLOSED', 'TERMINATED', 'TERMINATE'].includes(String(status || '').trim().toUpperCase());
  const closedCount = handlers.filter((handler) => isDone(handler.Status)).length;
  const allTerminated = handlers.length > 0 && handlers.every((handler) => String(handler.Status || '').trim().toUpperCase().includes('TERMINAT'));

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  function showPopup(event) {
    if (!handlers.length) return;
    clearTimeout(closeTimer.current);

    const rect = event.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const showBelow = spaceBelow >= 160 || spaceBelow >= spaceAbove;
    const availableSpace = showBelow ? spaceBelow : spaceAbove;
    const popupHeight = Math.max(96, Math.min(160, availableSpace));
    const widthLimit = window.innerWidth - 232;
    const left = Math.max(8, Math.min(rect.left, widthLimit));
    const top = showBelow
      ? rect.bottom + 6
      : Math.max(8, rect.top - popupHeight - 6);

    const usersById = new Map(
      (Array.isArray(allUsers) ? allUsers : []).map((user) => [
        String(user.EmployeeId).trim().toUpperCase(),
        user,
      ])
    );
    const namedHandlers = handlers.map((handler) => {
      const user = usersById.get(String(handler.HandlerEmpId).trim().toUpperCase());
      return {
        ...handler,
        HandlerName: user?.Username || user?.FullName || handler.HandlerName || handler.HandlerEmpId,
        Department: user?.Position || user?.Department || '',
      };
    });

    setPopup({
      left,
      top,
      handlers: namedHandlers,
      listHeight: Math.max(48, popupHeight - 48),
    });
  }

  function scheduleClose() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPopup(null), 250);
  }

  if (!handlers.length) {
    return row.TaskCompletionStatusByHandler
      ? <StatusPill status={row.TaskCompletionStatusByHandler} size="sm" />
      : '—';
  }

  const status = closedCount === handlers.length
    ? (allTerminated ? 'Terminated' : 'Closed')
    : 'In Progress';

  return (
    <>
      <span
        role="button"
        tabIndex={0}
        aria-label={`Handler tasks: ${handlers.length} assigned, ${closedCount} completed`}
        onMouseEnter={showPopup}
        onMouseLeave={scheduleClose}
        onFocus={showPopup}
        onBlur={scheduleClose}
        className="inline-flex cursor-help items-center gap-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
          status === 'Closed'
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
            : status === 'Terminated'
              ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
              : 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
        }`}>
          {status}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {closedCount}/{handlers.length}
        </span>
      </span>
      {popup && typeof document !== 'undefined' && createPortal(
        <div
          role="tooltip"
          onMouseEnter={() => clearTimeout(closeTimer.current)}
          onMouseLeave={scheduleClose}
          style={{ position: 'fixed', left: popup.left, top: popup.top, zIndex: 1000 }}
          className="w-[min(14rem,calc(100vw-1rem))] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
        >
          <div className="border-b border-border bg-muted/40 px-2.5 py-1.5">
            <div className="text-[11px] font-semibold">Handler tasks</div>
            <div className="text-[10px] text-muted-foreground">
              {popup.handlers.length} assigned
            </div>
          </div>
          <div className="overflow-y-auto p-1" style={{ height: popup.listHeight }}>
            {popup.handlers.map((handler) => {
              const stUpper = String(handler.Status || '').trim().toUpperCase();
              const isClosed = stUpper === 'CLOSED';
              const isTerm = stUpper.includes('TERMINAT');
              const exp = handler.ExpectedTargetDate ? String(handler.ExpectedTargetDate).split('T')[0] : '';
              return (
                <div
                  key={handler.HandlerEmpId}
                  className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1 hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[11px] leading-4 font-medium">{handler.HandlerName}</div>
                    <div className="truncate text-[10px] leading-3 text-muted-foreground">
                      {handler.Department || handler.HandlerEmpId}
                      {exp ? ` · Exp: ${exp}` : ''}
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                    isClosed
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : isTerm
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                  }`}>
                    {handler.Status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
