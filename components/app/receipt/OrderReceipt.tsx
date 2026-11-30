"use client";

import { useEffect, useState } from "react";
import { getMyOrder, type CustomerOrderDetail } from "@/lib/api";
import type { PaymentSummary } from "@/lib/checkout-api";
import { buildReceiptData, type ReceiptStatus } from "@/lib/receipt";
import { ReceiptView } from "./ReceiptView";

// Loads an order and shows its receipt. The receipt is an extra: if it can't be loaded, this
// renders nothing, so the payment result above it never depends on it.
export function OrderReceipt({
    orderId,
    accessToken,
    status,
    payment
}: {
    orderId: string;
    accessToken: string;
    status: ReceiptStatus;
    payment?: PaymentSummary | null;
}) {
    const [order, setOrder] = useState<CustomerOrderDetail | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;

        getMyOrder(orderId, accessToken)
            .then((result) => {
                if (!cancelled) setOrder(result);
            })
            .catch(() => {
                if (!cancelled) setFailed(true);
            });

        return () => {
            cancelled = true;
        };
    }, [orderId, accessToken]);

    if (failed) return null;

    if (!order) {
        return <p className="mt-6 text-center text-sm text-muted-foreground">Loading your receipt…</p>;
    }

    return (
        <div className="mt-6">
            <ReceiptView data={buildReceiptData(order, { status, payment })} />
        </div>
    );
}