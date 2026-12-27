"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { loginHref } from "@/lib/links";
import ReportModal, { type ReportTarget } from "./report-modal";

export default function ReportButton({
  target,
  loggedIn,
  className,
  children,
}: {
  target: ReportTarget;
  loggedIn: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => (loggedIn ? setOpen(true) : router.push(loginHref()))}
      >
        {children}
      </button>
      {open && <ReportModal open onOpenChange={setOpen} target={target} />}
    </>
  );
}
