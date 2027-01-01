"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PersonMenu from "@/components/moderation/person-menu";
import ReportModal from "@/components/moderation/report-modal";
import type { Person } from "@/components/moderation/use-block";
import { loginHref } from "@/lib/links";

export default function ProfileMenu({
  person,
  loggedIn,
  className,
}: {
  person: Person;
  loggedIn: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [reporting, setReporting] = useState(false);
  return (
    <>
      <PersonMenu
        person={person}
        loggedIn={loggedIn}
        label={`Mais opções para @${person.handle}`}
        reportLabel="Denunciar perfil"
        onReport={() =>
          loggedIn
            ? setReporting(true)
            : router.push(loginHref(`/u/${person.handle}`))
        }
        className={className}
      />
      {reporting && (
        <ReportModal
          open
          onOpenChange={setReporting}
          target={{ profileId: person.id }}
        />
      )}
    </>
  );
}
