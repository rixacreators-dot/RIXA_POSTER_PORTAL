import { Suspense } from "react";
import { PosterWizard } from "@/components/forms/poster-wizard";
import { PageHeader } from "@/components/shell/app-shell";
import { Skeleton } from "@/components/ui/feedback";

export const metadata = { title: "Create Poster" };

export default function CreatePosterPage() {
  return (
    <>
      <PageHeader eyebrow="New poster" title="Create an achievement poster" description="Tell us about the achievement. The design engine creates several distinct, editable concepts that respect your official branding." />
      <Suspense fallback={<Skeleton className="h-[520px] w-full rounded-2xl" />}>
        <PosterWizard />
      </Suspense>
    </>
  );
}
