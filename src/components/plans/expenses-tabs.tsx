"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Switch between the Expenses list and Projects (both live under the Expenses tab). */
export function ExpensesTabs() {
  const pathname = usePathname();
  const onProjects = pathname.split("/").includes("projects");
  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      className={cn(
        "flex-1 rounded-md px-3 py-1.5 text-center text-sm font-medium transition-all",
        active
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      )}
      aria-current={active ? "page" : undefined}
    >
      {label}
    </Link>
  );
  return (
    <nav className="flex gap-1 rounded-lg bg-muted p-1" aria-label="Expenses sections">
      {tab("/expenses", "Expenses", !onProjects)}
      {tab("/projects", "Projects & tags", onProjects)}
    </nav>
  );
}
