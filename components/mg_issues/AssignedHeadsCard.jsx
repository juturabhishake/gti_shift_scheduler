'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Loader2,
  Lock,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const AVATAR_TONES = [
  'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'bg-amber-500/15 text-amber-700 dark:text-amber-300',
];

const STATUS_BADGE = {
  closed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  'in progress': 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/20',
  terminated: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/20',
  open: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20',
};

function initialsFor(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'U').slice(0, 2).toUpperCase();
}

export default function AssignedHeadsCard({
  title = 'Assigned To (Multiple)',
  className = 'rounded-lg border border-border/80 bg-background/70 p-2',
  listClassName = '',
  assignedIds = [],
  lockedIds = [],
  allUsers = [],
  handlers = [],
  raisedPersonId = '',
  canAdd = false,
  canRemove = false,
  canReorder = false,
  showTargetDate = false,
  canEditTargetDate = false,
  targetDates = {},
  onTargetDateChange,
  sequenceMode = 'Individual',
  activeSequenceEmpId = '',
  saving = false,
  onToggle,
  onRemove,
  onReorder,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const assignedSet = useMemo(
    () => new Set(assignedIds.map((id) => String(id).trim().toUpperCase())),
    [assignedIds]
  );

  const lockedSet = useMemo(
    () => new Set(lockedIds.map((id) => String(id).trim().toUpperCase())),
    [lockedIds]
  );

  const raisedKey = String(raisedPersonId || '').trim().toUpperCase();
  const isSequence = String(sequenceMode || '').trim().toLowerCase() === 'sequence';
  const allowReorder = Boolean(canReorder && isSequence);
  const activeSeqKey = String(activeSequenceEmpId || '').trim().toUpperCase();

  const selectableUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allUsers.filter((user) => {
      const empId = String(user.EmployeeId || '').trim();
      const key = empId.toUpperCase();
      if (!empId || (raisedKey && key === raisedKey)) return false;
      if (!q) return true;
      const text = `${empId} ${user.Username || user.FullName || ''} ${user.Department || ''} ${user.Position || ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [allUsers, query, raisedKey]);

  const rows = useMemo(
    () =>
      assignedIds.map((empId, index) => {
        const key = String(empId).trim().toUpperCase();
        const user = allUsers.find((item) => String(item.EmployeeId || '').trim().toUpperCase() === key);
        const handler = handlers.find((item) => String(item.HandlerEmpId || '').trim().toUpperCase() === key);
        const name = user?.Username || user?.FullName || handler?.HandlerName || empId;
        const dept = user?.Department || user?.Position || '';
        const status = handler?.Status || 'Open';
        const statusClass = STATUS_BADGE[String(status).trim().toLowerCase()] || STATUS_BADGE.open;
        const rawTargetDate = targetDates[key] ?? handler?.ExpectedTargetDate ?? '';
        const targetDate = rawTargetDate ? String(rawTargetDate).split('T')[0] : '';
        return {
          empId,
          key,
          name,
          dept,
          status,
          statusClass,
          targetDate,
          isActiveTurn: Boolean(isSequence && activeSeqKey && key === activeSeqKey),
          initials: initialsFor(name),
          tone: AVATAR_TONES[index % AVATAR_TONES.length],
        };
      }),
    [allUsers, assignedIds, handlers, isSequence, activeSeqKey, targetDates]
  );

  function moveItem(fromIndex, toIndex) {
    if (
      !allowReorder ||
      !onReorder ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= assignedIds.length ||
      toIndex >= assignedIds.length
    ) {
      return;
    }
    const next = [...assignedIds];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onReorder(next);
  }

  return (
    <div className={`@container ${className}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
          <Users className="size-3.5 text-primary" />
          <span>{title}</span>
          {isSequence && (
            <span className="rounded-full border border-primary/25 bg-primary/10 px-1.5 py-0 text-[9px] font-semibold text-primary">
              Sequence
            </span>
          )}
        </div>
        {canAdd && (
          <Popover
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              if (!next) setQuery('');
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={saving}
                className="inline-flex h-6 items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3" />}
                <span>Add Assignee</span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={6} className="z-[9999] w-72 rounded-xl border border-border bg-popover p-2 shadow-2xl">
              <div className="mb-2 flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] font-semibold text-foreground">Select Assignees</span>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setQuery('');
                  }}
                  aria-label="Close assignee selector"
                  className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3" />
                  <span>Close</span>
                </button>
              </div>
              <div className="relative mb-2">
                <Search className="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search user to assign..."
                  className="h-7 w-full rounded-md border border-border bg-background pl-8 pr-2.5 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>
              <div className="max-h-52 space-y-0.5 overflow-y-auto">
                {selectableUsers.length ? (
                  selectableUsers.map((user) => {
                    const key = String(user.EmployeeId || '').trim().toUpperCase();
                    const isSelected = assignedSet.has(key);
                    const isLocked = isSelected && lockedSet.has(key);
                    return (
                      <button
                        key={user.EmployeeId}
                        type="button"
                        disabled={isLocked}
                        onClick={() => onToggle?.(user, !isSelected)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-primary/10 font-semibold text-primary'
                            : 'text-foreground hover:bg-accent'
                        } ${isLocked ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'}`}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {user.Username || user.FullName || user.EmployeeId}
                          <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                            ({user.Department || user.Position || user.EmployeeId})
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {user.EmployeeId}
                          </span>
                          <span
                            className={`flex size-4 items-center justify-center rounded border ${
                              isSelected
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-muted-foreground/40'
                            }`}
                          >
                            {isLocked ? (
                              <Lock className="size-2.5" />
                            ) : isSelected ? (
                              <Check className="size-3" />
                            ) : null}
                          </span>
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="py-4 text-center text-xs text-muted-foreground">No users available to assign.</p>
                )}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {rows.length > 0 ? (
        <ul className={`divide-y divide-border/50 ${listClassName}`.trim()}>
          {rows.map((row, index) => (
            <li
              key={row.empId}
              draggable={allowReorder && rows.length > 1 && !saving}
              onDragStart={(event) => {
                if (!allowReorder) return;
                setDragIndex(index);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', String(index));
              }}
              onDragOver={(event) => {
                if (!allowReorder || dragIndex === null) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                if (dragOverIndex !== index) setDragOverIndex(index);
              }}
              onDragLeave={() => {
                if (dragOverIndex === index) setDragOverIndex(null);
              }}
              onDrop={(event) => {
                event.preventDefault();
                const from = dragIndex !== null ? dragIndex : Number(event.dataTransfer.getData('text/plain'));
                setDragIndex(null);
                setDragOverIndex(null);
                if (!Number.isNaN(from)) moveItem(from, index);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              className={`flex rounded px-1 py-1.5 transition-colors first:pt-1 last:pb-0 ${
                showTargetDate
                  ? 'flex-col gap-1.5 @lg:flex-row @lg:items-center @lg:justify-between'
                  : 'flex-row items-center justify-between gap-1.5'
              } ${
                dragOverIndex === index ? 'bg-primary/10 ring-1 ring-primary/40' : ''
              } ${dragIndex === index ? 'opacity-50' : ''}`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                {allowReorder && rows.length > 1 && (
                  <span title="Drag to reorder" className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing">
                    <GripVertical className="size-3.5 shrink-0" />
                  </span>
                )}
                {isSequence && (
                  <span className="flex size-4 shrink-0 items-center justify-center rounded bg-muted text-[9px] font-bold text-foreground tabular-nums">
                    {index + 1}
                  </span>
                )}
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold ${row.tone}`}>
                  {row.initials}
                </span>
                <p className="min-w-0 truncate text-[11px] font-semibold text-foreground">
                  {row.name}
                  {row.dept ? (
                    <span className="ml-1 font-normal text-muted-foreground">({row.dept})</span>
                  ) : null}
                </p>
              </div>
              <div
                className={`flex items-center gap-1.5 ${
                  showTargetDate
                    ? 'flex-wrap justify-between pl-7 @lg:shrink-0 @lg:flex-nowrap @lg:justify-end @lg:pl-0'
                    : 'shrink-0 justify-end'
                }`}
              >
                <div className="flex shrink-0 items-center gap-1">
                  {row.isActiveTurn && (
                    <span className="rounded-full border border-primary/30 bg-primary/10 px-1.5 py-0 text-[9px] font-semibold text-primary">
                      Active
                    </span>
                  )}
                  <span className={`rounded-full border px-1.5 py-0.2 text-[9.5px] font-semibold ${row.statusClass}`}>
                    {row.status}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {showTargetDate && (
                    canEditTargetDate ? (
                      <label className="flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 focus-within:border-primary">
                        <span
                          title="Expected Target Date"
                          className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground"
                        >
                          E. Target:
                        </span>
                        <input
                          type="date"
                          value={row.targetDate}
                          disabled={saving}
                          aria-label={`Expected target date for ${row.name}`}
                          title={`Expected Target Date for ${row.name}`}
                          onChange={(event) => onTargetDateChange?.(row.empId, event.target.value)}
                          className="h-5 bg-transparent text-[10px] text-foreground outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </label>
                    ) : row.targetDate ? (
                      <span
                        title="Expected Target Date"
                        className="rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[9.5px] font-medium text-muted-foreground"
                      >
                        E. Target: {row.targetDate}
                      </span>
                    ) : null
                  )}
                  {allowReorder && rows.length > 1 && (
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => moveItem(index, index - 1)}
                        disabled={saving || index === 0}
                        aria-label={`Move ${row.name} up`}
                        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowUp className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(index, index + 1)}
                        disabled={saving || index === rows.length - 1}
                        aria-label={`Move ${row.name} down`}
                        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowDown className="size-3" />
                      </button>
                    </div>
                  )}
                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => onRemove?.(row.empId)}
                      disabled={saving}
                      aria-label={`Remove ${row.name}`}
                      className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-center text-[11px] text-muted-foreground">No assignees added yet.</p>
      )}
    </div>
  );
}
