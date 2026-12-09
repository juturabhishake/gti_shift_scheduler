'use client';

import { useMemo, useState } from 'react';
import { Check, Loader2, Lock, Plus, Search, Users, X } from 'lucide-react';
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
  assignedIds = [],
  lockedIds = [],
  allUsers = [],
  handlers = [],
  raisedPersonId = '',
  canAdd = false,
  canRemove = false,
  saving = false,
  onToggle,
  onRemove,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const assignedSet = useMemo(
    () => new Set(assignedIds.map((id) => String(id).trim().toUpperCase())),
    [assignedIds]
  );

  const lockedSet = useMemo(
    () => new Set(lockedIds.map((id) => String(id).trim().toUpperCase())),
    [lockedIds]
  );

  const raisedKey = String(raisedPersonId || '').trim().toUpperCase();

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
        return {
          empId,
          name,
          dept,
          status,
          statusClass,
          initials: initialsFor(name),
          tone: AVATAR_TONES[index % AVATAR_TONES.length],
        };
      }),
    [allUsers, assignedIds, handlers]
  );

  return (
    <div className="rounded-xl border border-border/80 bg-background/70 p-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
          <Users className="size-3.5 text-primary" />
          <span>Assigned To (Multiple)</span>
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
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-2.5 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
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
                  className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-2.5 text-xs text-foreground outline-none focus:border-primary"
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
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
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
        <ul className="divide-y divide-border/50">
          {rows.map((row) => (
            <li key={row.empId} className="flex items-center justify-between gap-2 py-2 first:pt-1 last:pb-0">
              <div className="flex min-w-0 items-center gap-2">
                <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${row.tone}`}>
                  {row.initials}
                </span>
                <p className="min-w-0 truncate text-xs font-semibold text-foreground">
                  {row.name}
                  {row.dept ? (
                    <span className="ml-1 font-normal text-muted-foreground">({row.dept})</span>
                  ) : null}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${row.statusClass}`}>
                  {row.status}
                </span>
                {canRemove && (
                  <button
                    type="button"
                    onClick={() => onRemove?.(row.empId)}
                    disabled={saving}
                    aria-label={`Remove ${row.name}`}
                    className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-3 text-center text-[11px] text-muted-foreground">No assignees added yet.</p>
      )}
    </div>
  );
}
