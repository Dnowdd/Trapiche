import { LoadingCover, LoadingSea } from "@/components/shared/clicked-cover";
import { Skeleton } from "@/components/shared/skeleton";

export default function Loading() {
  return (
    <div className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden">
      <div className="relative pt-7 md:pt-8 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15">
        <LoadingSea />
        <div className="hidden md:block h-8 mb-6" />
        <div className="relative grid gap-8 md:gap-10 lg:gap-14 items-start md:grid-cols-[220px_1fr] lg:grid-cols-[280px_1fr]">
          <LoadingCover className="w-50 md:w-full aspect-2/3 rounded-[3px] mx-auto" />
          <div className="flex flex-col gap-4 md:pt-38">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-10 w-4/5" />
            <Skeleton className="h-4 w-48" />
            <div className="flex gap-2.5 mt-3">
              <Skeleton className="h-10 w-32 rounded-[14px]" />
              <Skeleton className="h-10 w-32 rounded-[14px]" />
            </div>
            <div className="flex flex-col gap-2.5 mt-6">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
