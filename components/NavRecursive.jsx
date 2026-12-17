"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function resolveNavPathname(pathname, searchParams) {
  if (!pathname) return pathname;
  if (
    pathname === "/mg_major_issues/details" ||
    pathname.startsWith("/mg_major_issues/details/") ||
    pathname === "/mg_major_issues/editissuedetails" ||
    pathname.startsWith("/mg_major_issues/editissuedetails/")
  ) {
    const back = searchParams?.get?.("back");
    const from = searchParams?.get?.("from");
    if (back === "history" || from === "history") {
      return "/mg_major_issues/history";
    }
    return "/mg_major_issues/view";
  }
  return pathname;
}

export function isInActiveTree(pathname, item) {
  if (item.url && item.url !== "#" && (pathname === item.url || pathname.startsWith(item.url + "/"))) {
    return true;
  }
  if (item.items?.some((child) => isInActiveTree(pathname, child))) {
    return true;
  }
  return false;
}

function isActive(pathname, item) {
  return !!item.url && item.url !== "#" && pathname === item.url;
}

function ExpandedItem({ item, pathname, onNavigate }) {
  const hasChildren = !!item.items?.length;
  const active = isActive(pathname, item);
  const activeInTree = hasChildren && isInActiveTree(pathname, item);
  const [open, setOpen] = useState(Boolean(item.defaultOpen || activeInTree));
  const [prevActiveInTree, setPrevActiveInTree] = useState(activeInTree);

  if (activeInTree !== prevActiveInTree) {
    setPrevActiveInTree(activeInTree);
    if (activeInTree) setOpen(true);
  }

  if (!hasChildren) {
    return (
      <li>
        <Link
          href={item.url}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group relative flex h-7 items-center gap-2 rounded-md px-2 text-xs transition-all duration-150",
            active
              ? "bg-primary/10 font-medium text-primary"
              : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          )}
        >
          {item.icon && <item.icon className="size-3.5 shrink-0 text-current" />}
          <span className="truncate">{item.title}</span>
          {active && <span className="accent-dot" aria-hidden="true" />}
        </Link>
      </li>
    );
  }

  return (
    <li>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <button
            className={cn(
              "flex h-7 w-full items-center gap-2 rounded-md px-2 text-xs transition-all duration-150",
              activeInTree || active
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            )}
          >
            {item.icon && <item.icon className="size-3.5 shrink-0 text-current" />}
            <span className="flex-1 truncate text-left">{item.title}</span>
            <ChevronDown
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform duration-200",
                open && "rotate-180"
              )}
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="relative ml-3.5 mt-0.5 space-y-0.5 border-l border-sidebar-border pl-2">
            {item.items.map((child) => (
              <ExpandedItem
                key={child.title}
                item={child}
                pathname={pathname}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function ExpandedNav({ items, pathname, onNavigate }) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => (
        <ExpandedItem key={item.title} item={item} pathname={pathname} onNavigate={onNavigate} />
      ))}
    </ul>
  );
}

function FlyoutItems({ items, pathname, onNavigate }) {
  return items.map((item) => {
    const hasChildren = !!item.items?.length;
    const active = isActive(pathname, item);
    const activeInTree = isInActiveTree(pathname, item);

    if (hasChildren) {
      return (
        <DropdownMenuSub key={item.title}>
          <DropdownMenuSubTrigger
            className={cn("text-xs", activeInTree && "bg-accent font-medium text-accent-foreground")}
          >
            {item.icon && <item.icon className="size-3.5" />}
            <span className="truncate">{item.title}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <FlyoutItems items={item.items} pathname={pathname} onNavigate={onNavigate} />
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      );
    }

    return (
      <DropdownMenuItem
        key={item.title}
        asChild
        onClick={onNavigate}
        data-active={active || undefined}
        className="text-xs data-[active=true]:bg-primary/10 data-[active=true]:font-medium data-[active=true]:text-primary"
      >
        <Link href={item.url} className="flex w-full items-center gap-2">
          {item.icon && <item.icon className="size-3.5" />}
          <span className="truncate">{item.title}</span>
        </Link>
      </DropdownMenuItem>
    );
  });
}

function FlyoutTopLevel({ item, pathname, onNavigate }) {
  const hasChildren = !!item.items?.length;
  const active = isActive(pathname, item);
  const activeInTree = isInActiveTree(pathname, item);
  const triggerClasses = cn(
    "flex h-8 w-full items-center justify-center rounded-md transition-colors",
    active || activeInTree
      ? "bg-primary/10 text-primary"
      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
  );

  return (
    <li>
      <Tooltip>
        <TooltipTrigger asChild>
          {hasChildren ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={triggerClasses} aria-label={item.title}>
                  {item.icon && <item.icon className="size-4" />}
                  <span className="sr-only">{item.title}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="start" className="w-52">
                <DropdownMenuLabel className="flex items-center gap-2 text-xs">
                  {item.icon && <item.icon className="size-3.5" />}
                  <span className="truncate">{item.title}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <FlyoutItems items={item.items} pathname={pathname} onNavigate={onNavigate} />
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              href={item.url}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={triggerClasses}
            >
              {item.icon && <item.icon className="size-4" />}
              <span className="sr-only">{item.title}</span>
            </Link>
          )}
        </TooltipTrigger>
        <TooltipContent side="right">{item.title}</TooltipContent>
      </Tooltip>
    </li>
  );
}

function FlyoutNav({ items, pathname, onNavigate }) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => (
        <FlyoutTopLevel key={item.title} item={item} pathname={pathname} onNavigate={onNavigate} />
      ))}
    </ul>
  );
}

export function NavRecursive({ items, collapsed, pathname, onNavigate }) {
  if (collapsed) {
    return <FlyoutNav items={items} pathname={pathname} onNavigate={onNavigate} />;
  }
  return <ExpandedNav items={items} pathname={pathname} onNavigate={onNavigate} />;
}