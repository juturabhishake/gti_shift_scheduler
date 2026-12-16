"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import { Home } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { navItems, navSecondaryItems } from "@/app/config/navigation";
import { resolveNavPathname } from "./NavRecursive";

function findTrail(items, pathname) {
  for (const item of items) {
    if (item.url && item.url !== "#" && (pathname === item.url || pathname.startsWith(item.url + "/"))) {
      return [item];
    }
    if (item.items?.length) {
      const sub = findTrail(item.items, pathname);
      if (sub) return [item, ...sub];
    }
  }
  return null;
}

function BreadcrumbsListView({ trail }) {
  return (
    <Breadcrumb className="hidden min-w-0 flex-1 md:block">
      <BreadcrumbList className="min-w-0 flex-nowrap text-[11px] sm:gap-1.5">
        <BreadcrumbItem className="shrink-0">
          <BreadcrumbLink asChild>
            <Link href="/dashboard" className="flex items-center gap-1">
              <Home className="size-3" />
              <span className="hidden xl:inline">Home</span>
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>

        {trail.map((item, i) => {
          const last = i === trail.length - 1;
          return (
            <Fragment key={item.title}>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                {last ? (
                  <BreadcrumbPage className="truncate font-medium">{item.title}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={item.url} className="truncate">{item.title}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function BreadcrumbsWithParams() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activePathname = resolveNavPathname(pathname, searchParams);
  const trail = findTrail([...navItems, ...navSecondaryItems], activePathname) || [];
  return <BreadcrumbsListView trail={trail} />;
}

function BreadcrumbsFallback() {
  const pathname = usePathname();
  const trail = findTrail([...navItems, ...navSecondaryItems], pathname) || [];
  return <BreadcrumbsListView trail={trail} />;
}

export function Breadcrumbs() {
  return (
    <Suspense fallback={<BreadcrumbsFallback />}>
      <BreadcrumbsWithParams />
    </Suspense>
  );
}