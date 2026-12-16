"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { navItems, navSecondaryItems } from "@/app/config/navigation";
import { NavRecursive, resolveNavPathname } from "./NavRecursive";
import { SidebarProfile } from "./SidebarProfile";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getStoredAuth, redirectToLogin } from "@/lib/auth";

function SidebarNavSections({ items, secondaryItems, collapsed, pathname, onNavigate }) {
  const searchParams = useSearchParams();
  const activePathname = resolveNavPathname(pathname, searchParams);

  return (
    <>
      <NavRecursive items={items} collapsed={collapsed} pathname={activePathname} onNavigate={onNavigate} />
      {secondaryItems.length > 0 && (
        <div className="mx-1 mt-2.5 border-t border-sidebar-border/70 pt-2">
          <NavRecursive items={secondaryItems} collapsed={collapsed} pathname={activePathname} onNavigate={onNavigate} />
        </div>
      )}
    </>
  );
}

export function AppSidebar({ collapsed = false, onNavigate, embedded = false }) {
  const pathname = usePathname();
  const [items, setItems] = useState([]);
  const [secondaryItems, setSecondaryItems] = useState([]);
  const [user, setUser] = useState({ name: "", role: "", initials: "GT" });

  useEffect(() => {
    let active = true;
    const loadNavigation = async () => {
      try {
        const auth = getStoredAuth();
        const { employeeId, fullName, role } = auth || {};
        if (!employeeId || !auth.password) {
          redirectToLogin();
          return;
        }
        if (active) {
          setUser({
            name: fullName || employeeId,
            role: role || "Team member",
            initials: (fullName || employeeId).split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
          });
        }
        const response = await fetch("/api/access/user-access", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ empId: employeeId }),
        });
        if (response.status === 401) {
          redirectToLogin();
          return;
        }
        const accessList = await response.json();
        const canOpen = (url, adminOnly = false) => {
          const entry = accessList.find((access) => access.url === url);
          return entry && (adminOnly ? entry.access === 3 : entry.access !== 4);
        };
        const filterTree = (tree) => tree.reduce((result, item) => {
          const children = item.items ? filterTree(item.items) : [];
          if (children.length || (!item.items && canOpen(item.url))) {
            result.push(children.length ? { ...item, items: children } : item);
          }
          return result;
        }, []);
        if (active) {
          setItems(filterTree(navItems));
          setSecondaryItems(navSecondaryItems.filter((item) => canOpen(item.url, item.adminOnly)));
        }
      } catch (error) {
        console.warn("Unable to load navigation access", error);
        redirectToLogin();
      }
    };
    loadNavigation();
    return () => { active = false; };
  }, []);

  return (
    <TooltipProvider>
      <aside
        className={cn(
          "glass-sidebar flex flex-col transition-all duration-300 ease-in-out",
          embedded
            ? "h-full w-full"
            : "fixed inset-y-2 left-2 z-40 h-[calc(100dvh-1rem)] rounded-2xl",
          !embedded && (collapsed ? "w-[3.25rem]" : "w-56")
        )}
        aria-label="Primary navigation"
      >
        <div className="mx-1.5 mt-1.5 flex h-10 shrink-0 items-center gap-2 px-1.5">
          <Image
            src="/icon.png"
            alt="Greentech Industries"
            width={28}
            height={28}
            className={cn("shrink-0 object-contain transition-all duration-300", collapsed ? "size-6" : "size-5")}
          />
          <span
            className={cn(
              "truncate text-xs font-bold tracking-tight transition-all duration-300",
              collapsed ? "w-0 opacity-0" : "w-auto opacity-100"
            )}
          >
            <span className="hidden min-[390px]:inline">Greentech Industries</span><span className="min-[390px]:hidden">GTI</span>
          </span>
        </div>

        <nav className={cn("flex-1 overflow-y-auto py-2", collapsed ? "px-1.5" : "px-2")}>
          <Suspense
            fallback={(
              <>
                <NavRecursive items={items} collapsed={collapsed} pathname={pathname} onNavigate={onNavigate} />
                {secondaryItems.length > 0 && (
                  <div className="mx-1 mt-2.5 border-t border-sidebar-border/70 pt-2">
                    <NavRecursive items={secondaryItems} collapsed={collapsed} pathname={pathname} onNavigate={onNavigate} />
                  </div>
                )}
              </>
            )}
          >
            <SidebarNavSections
              items={items}
              secondaryItems={secondaryItems}
              collapsed={collapsed}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          </Suspense>
        </nav>

        <SidebarProfile collapsed={collapsed} user={user} />
      </aside>
    </TooltipProvider>
  );
}