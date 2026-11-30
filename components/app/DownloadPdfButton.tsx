"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// Runs a PDF download and keeps the button busy meanwhile. The PDF code is loaded on click
// (it is not part of the page), so a first click can take a moment.
export function DownloadPdfButton({
    label,
    busyLabel = "Preparing PDF…",
    onDownload,
    variant = "default"
}: {
    label: string;
    busyLabel?: string;
    onDownload: () => Promise<void>;
    variant?: "default" | "outline";
}) {
    const [busy, setBusy] = useState(false);

    async function handleClick() {
        if (busy) return;
        setBusy(true);
        try {
            await onDownload();
        } catch {
            toast.error("We couldn't create the PDF. Please try again.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Button type="button" variant={variant} size="sm" disabled={busy} onClick={handleClick}>
            {busy ? busyLabel : label}
        </Button>
    );
}