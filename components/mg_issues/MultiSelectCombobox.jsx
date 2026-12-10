'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, X, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';

export default function MultiSelectCombobox({
  options = [],
  value = '',
  onChange,
  placeholder = 'Select options...',
  disabled = false,
  lockedValues = [],
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const [triggerWidth, setTriggerWidth] = useState(null);

  useEffect(() => {
    if (open && triggerRef.current) {
      setTriggerWidth(triggerRef.current.offsetWidth);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const selectedValues = Array.isArray(value)
    ? value
    : typeof value === 'string' && value.trim()
    ? value.split(',').map((v) => v.trim()).filter(Boolean)
    : [];
  const isLocked = (val) => lockedValues.some((lockedValue) => String(lockedValue) === String(val));

  const filtered = query.trim()
    ? options.filter((item) => {
        const text =
          typeof item === 'object'
            ? `${item.label || item.Username || ''} ${item.value || item.EmployeeId || ''}`
            : String(item);
        return text.toLowerCase().includes(query.toLowerCase());
      })
    : options;

  function toggleValue(val) {
    let next;
    if (selectedValues.includes(val)) {
      if (isLocked(val)) return;
      next = selectedValues.filter((v) => v !== val);
    } else {
      next = [...selectedValues, val];
    }
    const nextString = next.join(', ');
    const selectedObjs = options.filter((opt) => {
      const v = typeof opt === 'object' ? opt.value || opt.EmployeeId : opt;
      return next.includes(v);
    });
    onChange?.(nextString, selectedObjs);
  }

  function handleRemove(val, e) {
    e.stopPropagation();
    if (isLocked(val)) return;
    const next = selectedValues.filter((v) => v !== val);
    const nextString = next.join(', ');
    const selectedObjs = options.filter((opt) => {
      const v = typeof opt === 'object' ? opt.value || opt.EmployeeId : opt;
      return next.includes(v);
    });
    onChange?.(nextString, selectedObjs);
  }

  function handleClearAll(e) {
    e.stopPropagation();
    const next = selectedValues.filter(isLocked);
    const selectedObjs = options.filter((opt) => {
      const v = typeof opt === 'object' ? opt.value || opt.EmployeeId : opt;
      return next.includes(v);
    });
    onChange?.(next.join(', '), selectedObjs);
  }

  function getItemLabel(val) {
    const found = options.find((opt) =>
      typeof opt === 'object' ? (opt.value || opt.EmployeeId) === val : opt === val
    );
    if (found) {
      return typeof found === 'object'
        ? found.Username || found.label || found.EmployeeId
        : found;
    }
    return val;
  }

  return (
    <Popover open={disabled ? false : open} onOpenChange={(v) => { if (!disabled) setOpen(v); }}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          type="button"
          ref={triggerRef}
          disabled={disabled}
          className={cn(
            'flex min-h-8 w-full items-center justify-between rounded-lg border bg-card/80 px-2.5 py-1 text-xs text-left shadow-sm backdrop-blur transition-all',
            'border-border text-foreground hover:border-primary/50',
            open && !disabled && 'border-primary ring-2 ring-primary/20',
            disabled ? 'cursor-not-allowed opacity-50 bg-muted/40 pointer-events-none select-none' : 'cursor-pointer',
            className
          )}
        >
          <div className="flex flex-wrap items-center gap-1.5 py-0.5 overflow-hidden flex-1 mr-2">
            {selectedValues.length === 0 ? (
              <span className="text-muted-foreground text-xs">{placeholder}</span>
            ) : (
              selectedValues.map((val) => (
                <span
                  key={val}
                  className="inline-flex items-center gap-1 rounded-md bg-primary/10 border border-primary/20 px-2 py-0.5 text-xs font-medium text-primary shrink-0"
                >
                  <span className="max-w-[140px] truncate">{getItemLabel(val)}</span>
                  {!disabled && !isLocked(val) && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => handleRemove(val, e)}
                      className="rounded-full p-0.5 hover:bg-primary/20 hover:text-primary transition-colors cursor-pointer"
                    >
                      <X className="size-3" />
                    </span>
                  )}
                </span>
              ))
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
            {selectedValues.some((val) => !isLocked(val)) && !disabled && (
              <span
                role="button"
                tabIndex={0}
                onClick={handleClearAll}
                title="Clear all"
                className="rounded p-1 hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <X className="size-3.5" />
              </span>
            )}
            <ChevronDown className={cn('size-4 transition-transform duration-200', open && !disabled && 'rotate-180')} />
          </div>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        style={{ width: triggerWidth ? `${Math.max(triggerWidth, 260)}px` : 'var(--radix-popover-trigger-width)' }}
        className="z-[9999] rounded-xl border border-border bg-popover p-2 shadow-2xl backdrop-blur-2xl"
      >
        <div className="relative mb-2">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-8 w-full rounded-md border border-border/80 bg-background pl-8 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
          />
        </div>

        <div className="max-h-60 overflow-y-auto space-y-0.5">
          {filtered.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-muted-foreground">No matches found.</div>
          ) : (
            filtered.map((item, idx) => {
              const itemVal = typeof item === 'object' ? item.value || item.EmployeeId : item;
              const itemLabel =
                typeof item === 'object'
                  ? item.label || `${item.EmployeeId} - ${item.Username}`
                  : item;
              const isSelected = selectedValues.includes(itemVal);
              const isLockedSelection = isSelected && isLocked(itemVal);

              return (
                <div
                  key={itemVal ?? idx}
                  onClick={() => toggleValue(itemVal)}
                  className={cn(
                    'flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors select-none',
                    isLockedSelection ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                    isSelected
                      ? 'bg-primary/15 text-primary font-semibold'
                      : 'text-foreground hover:bg-accent hover:text-accent-foreground'
                  )}
                >
                  <span className="truncate pr-2">{itemLabel}</span>
                  <div
                    className={cn(
                      'size-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                      isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40'
                    )}
                  >
                    {isSelected && <Check className="size-3 stroke-[3]" />}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
