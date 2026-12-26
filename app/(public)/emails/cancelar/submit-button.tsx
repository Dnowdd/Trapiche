"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/shared/form";

export default function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} className="h-11 px-5 text-[14px]">
      Parar de receber
    </Button>
  );
}
