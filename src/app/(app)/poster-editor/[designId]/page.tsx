"use client";

import { useParams } from "next/navigation";
import { PosterEditor } from "@/components/editor/poster-editor";

export default function PosterEditorPage() {
  const { designId } = useParams<{ designId: string }>();
  return <PosterEditor key={designId} designId={designId} />;
}
