import { ViewTransition, type ReactNode } from "react";

export default function CoverMorph({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <ViewTransition name={`cover-${id}`} share="cover" default="none">
      {children}
    </ViewTransition>
  );
}
