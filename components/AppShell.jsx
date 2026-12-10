"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "./AppSidebar";
import { AppNavbar } from "./AppNavbar";
import { cn } from "@/lib/utils";
import { getStoredAuth, redirectToLogin } from "@/lib/auth";
import { IssuesProvider } from "@/app/mg_major_issues/context/IssuesContext";

export function AppShell({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    const updateViewport = () => setIsDesktop(desktopQuery.matches);
    updateViewport();
    desktopQuery.addEventListener("change", updateViewport);
    return () => desktopQuery.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    if (pathname === "/") return;

    let active = true;
    const verifyCredentials = async () => {
      const auth = getStoredAuth();
      if (!auth?.employeeId || !auth.password) {
        redirectToLogin();
        return;
      }

      try {
        const response = await fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ employeeId: auth.employeeId, password: auth.password, DB: "GTI_PM" }),
        });
        if (response.status === 401 && active) redirectToLogin();
      } catch (error) {
        console.warn("Unable to verify credentials", error);
      }
    };

    verifyCredentials();
    return () => { active = false; };
  }, [pathname]);

  if (pathname === "/") {
    return children;
  }

  const shell = (
    <div className="min-h-dvh bg-transparent">
      <div className="hidden md:block">
        <AppSidebar collapsed={collapsed} />
      </div>

      <div
        className={cn(
          "flex h-dvh min-h-0 flex-col transition-all duration-300",
          collapsed ? "md:pl-[4.25rem]" : "md:pl-[15rem]"
        )}
      >
        <AppNavbar collapsed={collapsed} onToggleSidebar={() => setCollapsed((v) => !v)} />
        <main
          key={pathname}
          style={{ width: isDesktop ? `calc(100vw - ${collapsed ? "4.25rem" : "15rem"})` : "100%" }}
          className="animate-fade-up mt-[3.25rem] h-[calc(100dvh-3.25rem)] min-h-0 min-w-0 flex-none overflow-y-auto px-2 pb-2 pt-2 md:h-[calc(100dvh-3.5rem)] md:px-1 md:pb-2"
        >
          {children}
        </main>
      </div>
    </div>
  );

  if (pathname?.startsWith("/mg_major_issues")) {
    return <IssuesProvider>{shell}</IssuesProvider>;
  }

  return shell;
}