import { describe, it, expect } from "vitest";
import { buildDeliverySlipPdf, buildReceiptPdf } from "@/lib/receipt-pdf";
import { buildDeliverySlipData, buildReceiptData } from "@/lib/receipt";
import { adminOrder, customerOrder } from "../fixtures/receipt-orders";

function pdfHeader(doc: { output: (type: "arraybuffer") => ArrayBuffer }): string {
    return new TextDecoder().decode(new Uint8Array(doc.output("arraybuffer")).slice(0, 5));
}

describe("receipt PDF", () => {
    it("builds a real PDF for a paid order", async () => {
        const data = buildReceiptData(customerOrder(), {
            status: "PAID",
            payment: {
                reference: "OG42-ABC",
                amount: 22950,
                status: "PAID",
                channel: "card",
                paidAt: "2026-11-20T10:15:00.000Z"
            }
        });

        const doc = await buildReceiptPdf(data);

        expect(pdfHeader(doc)).toBe("%PDF-");
        expect(doc.getNumberOfPages()).toBe(1);
    });

    it("builds PDFs for failed and cash on delivery orders too", async () => {
        for (const status of ["FAILED", "PAY_ON_DELIVERY"] as const) {
            const doc = await buildReceiptPdf(buildReceiptData(customerOrder(), { status }));
            expect(pdfHeader(doc)).toBe("%PDF-");
        }
    });

    it("carries a long order and long notes over to more pages", async () => {
        const base = customerOrder();
        const items = Array.from({ length: 40 }, (_, i) => ({
            ...base.items[0],
            id: `i${i}`,
            name: `Product number ${i + 1} with a rather long descriptive name to make it wrap`
        }));

        const doc = await buildReceiptPdf(
            buildReceiptData(
                customerOrder({ items, notes: "Please leave at the gate. ".repeat(30) }),
                { status: "PAID" }
            )
        );

        expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    });
});

describe("delivery slip PDF", () => {
    it("builds a one-page slip for a normal order", async () => {
        const doc = await buildDeliverySlipPdf(buildDeliverySlipData(adminOrder(), "OG-000042"));

        expect(pdfHeader(doc)).toBe("%PDF-");
        expect(doc.getNumberOfPages()).toBe(1);
    });

    it("builds a slip even when the order has no address", async () => {
        const doc = await buildDeliverySlipPdf(
            buildDeliverySlipData(adminOrder({ shippingAddress: null }), "OG-000042")
        );
        expect(pdfHeader(doc)).toBe("%PDF-");
    });

    it("continues onto another page for a big order", async () => {
        const base = adminOrder().items[0];
        const items = Array.from({ length: 30 }, (_, i) => ({ ...base, id: `i${i}` }));

        const doc = await buildDeliverySlipPdf(
            buildDeliverySlipData(adminOrder({ items }), "OG-000042")
        );

        expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    });
});