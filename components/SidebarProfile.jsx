"use client";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ProfileMenuContent } from "./ProfileMenu";

export function SidebarProfile({ collapsed, user }) {
  return (
    <div className={cn("shrink-0 border-t border-sidebar-border", collapsed ? "p-1" : "p-1.5")}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className={cn(
              "flex w-full items-center gap-2 rounded-md p-1.5 transition-colors hover:bg-sidebar-accent",
              collapsed && "justify-center gap-0 p-1.5"
            )}
            aria-label={`${user.name || "Account"} — open account menu`}
          >
            <Avatar className="size-7 shrink-0">
              <AvatarFallback className="bg-primary/10 text-[11px] font-semibold text-primary">
                {user.initials || "GT"}
              </AvatarFallback>
            </Avatar>
            <span
              className={cn(
                "flex min-w-0 flex-col items-start transition-all duration-300",
                collapsed && "w-0 overflow-hidden opacity-0"
              )}
            >
              <span className="truncate text-xs font-medium text-sidebar-foreground">
                {user.name || "Account"}
              </span>
              <span className="truncate text-[10px] text-muted-foreground">
                {user.role || "Team member"}
              </span>
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" sideOffset={8} className="w-52 p-1">
          <ProfileMenuContent />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}