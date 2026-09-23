/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import { Maximize2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  src: string;
  alt: string;
};

export function QuestionImage({ src, alt }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative w-full overflow-hidden rounded-md border border-border bg-white p-2 text-left shadow-sm transition hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        aria-label="Open question image in zoom view"
      >
        <img src={src} alt={alt} className="mx-auto h-auto max-h-[72vh] w-auto max-w-full object-contain" />
        <span className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/90 text-foreground opacity-0 shadow-sm transition group-hover:opacity-100 group-focus-visible:opacity-100">
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 bg-background/95 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-label="Question image zoom view">
          <div className="flex justify-end pb-3">
            <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
              <X className="mr-2 h-4 w-4" aria-hidden="true" />
              Close
            </Button>
          </div>
          <div className="h-[calc(100vh-5.5rem)] overflow-auto rounded-md bg-white p-3 sm:p-6">
            <img src={src} alt={alt} className="mx-auto h-auto min-w-[720px] max-w-none sm:min-w-0 sm:max-w-full" />
          </div>
        </div>
      ) : null}
    </>
  );
}

