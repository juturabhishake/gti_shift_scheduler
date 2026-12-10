"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function MgMajorIssuesPage() {
  const router = useRouter();
  useEffect(() => { router.replace("/mg_major_issues/form"); }, [router]);
  return null;
}
