"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AppSidebar } from "./AppSidebar";
import { Breadcrumbs } from "./Breadcrumbs";
import { ProfileMenu } from "./ProfileMenu";
import { ThemeToggle } from "./ThemeToggle";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function AppNavbar({ collapsed, onToggleSidebar }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  return (
    <header className={cn(
      "fixed left-2 right-2 top-2 z-30 flex h-11 items-center gap-3 rounded-xl border border-foreground/8 bg-card/75 px-4 shadow-md shadow-black/15 backdrop-blur-2xl backdrop-saturate-150 transition-[left] duration-300",
      collapsed ? "md:left-[4.25rem]" : "md:left-[15rem]"
    )}>
      <button
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground md:hidden"
        aria-label="Open navigation"
        onClick={() => setMobileOpen(true)}
      >
        <Menu className="size-4" />
      </button>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden size-7 shrink-0 place-items-center rounded-md border border-foreground/10 bg-background/35 text-muted-foreground shadow-xs transition-all hover:border-primary/30 hover:bg-primary/10 hover:text-primary md:grid"
        >
          {collapsed ? <PanelLeftOpen className="size-3.5" /> : <PanelLeftClose className="size-3.5" />}
        </button>
        <span className="bg-gradient-to-r from-amber-500 to-emerald-500 bg-clip-text text-xs font-bold tracking-tight text-transparent">
          <span className="hidden min-[390px]:inline">Greentech Industries</span><span className="min-[390px]:hidden">GTI</span>
        </span>
      </div>

      <Breadcrumbs />

      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
        <ProfileMenu />
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="glass-sidebar w-60 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">Sidebar navigation</SheetDescription>
          <AppSidebar collapsed={false} onNavigate={() => setMobileOpen(false)} embedded />
        </SheetContent>
      </Sheet>
    </header>
  );
}