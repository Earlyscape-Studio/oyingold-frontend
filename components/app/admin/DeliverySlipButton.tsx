"use client";

import { DownloadPdfButton } from "@/components/app/DownloadPdfButton";
import type { Order } from "@/lib/api";
import { formatOrderReference } from "@/lib/format";
import { buildDeliverySlipData } from "@/lib/receipt";

// A one-page slip for the parcel: who it goes to, the address, what's inside, and whether
// the rider collects cash.
export function DeliverySlipButton({ order }: { order: Order }) {
    return (
        <DownloadPdfButton
            variant="outline"
            label="Download delivery slip"
            onDownload={async () => {
                const { downloadDeliverySlipPdf } = await import("@/lib/receipt-pdf");
                await downloadDeliverySlipPdf(
                    buildDeliverySlipData(order, formatOrderReference(order.orderNumber))
                );
            }}
        />
    );
}