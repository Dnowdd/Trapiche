"use client";

import { useBlock, type Person } from "./use-block";

export default function BlockButton({
  person,
  loggedIn,
  className,
}: {
  person: Person;
  loggedIn: boolean;
  className?: string;
}) {
  const { block, blocking, blockDialog } = useBlock(loggedIn);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={blocking}
        onClick={() => block({ id: person.id, handle: person.handle })}
      >
        Bloquear
      </button>
      {blockDialog}
    </>
  );
}
