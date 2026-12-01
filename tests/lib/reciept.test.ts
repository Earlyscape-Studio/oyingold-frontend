import { describe, it, expect } from "vitest";
import {
    buildDeliverySlipData,
    buildReceiptData,
    deliverySlipFileName,
    discountLineLabel,
    formatAddressLines,
    receiptFileName
} from "@/lib/receipt";
import { adminOrder, customerOrder } from "../fixtures/receipt-orders";

describe("formatAddressLines", () => {
    it("gives street, area, state and country, one per line", () => {
        expect(formatAddressLines(customerOrder().shippingAddress)).toEqual([
            "25 City Drive",
            "Victoria Island, Eti-Osa",
            "Lagos",
            "Nigeria"
        ]);
    });

    it("copes with older addresses that have no local government or postcode", () => {
        const address = { ...customerOrder().shippingAddress!, lga: null, zipCode: "101241" };
        expect(formatAddressLines(address)).toEqual([
            "25 City Drive",
            "Victoria Island",
            "Lagos 101241",
            "Nigeria"
        ]);
    });

    it("returns nothing when there is no address", () => {
        expect(formatAddressLines(null)).toEqual([]);
    });
});

describe("buildReceiptData", () => {
    it("builds a paid card receipt from the order and the payment", () => {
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

        expect(data).toMatchObject({
            status: "PAID",
            title: "Payment receipt",
            orderReference: "OG-000042",
            paymentMethod: "Card",
            paymentReference: "OG42-ABC",
            paidAt: "2026-11-20T10:15:00.000Z",
            subtotal: 21000,
            shippingFee: 1500,
            paymentFee: 450,
            total: 22950
        });
        expect(data.items).toEqual([
            {
                name: "Indomie Instant Noodles",
                detail: "40 pack · carton",
                quantity: 1,
                unitPrice: 21000,
                lineTotal: 21000
            }
        ]);
        expect(receiptFileName(data)).toBe("OG-000042-receipt.pdf");
    });

    it("never shows a paid time on a failed attempt", () => {
        const data = buildReceiptData(customerOrder(), {
            status: "FAILED",
            payment: {
                reference: "OG42-ABC",
                amount: 22950,
                status: "FAILED",
                channel: null,
                paidAt: "2026-11-20T10:15:00.000Z"
            }
        });

        expect(data.title).toBe("Payment attempt");
        expect(data.paidAt).toBeNull();
        expect(receiptFileName(data)).toBe("OG-000042-payment-attempt.pdf");
    });

    it("labels a cash on delivery order as an order confirmation", () => {
        const data = buildReceiptData(customerOrder({ paymentMethod: "COD" }), {
            status: "PAY_ON_DELIVERY"
        });

        expect(data.title).toBe("Order confirmation");
        expect(data.paymentMethod).toBe("Cash on delivery");
        expect(data.paymentReference).toBeNull();
    });
});

describe("buildDeliverySlipData", () => {
    it("tells the rider to collect the total on a cash on delivery order", () => {
        const slip = buildDeliverySlipData(adminOrder(), "OG-000042");

        expect(slip).toMatchObject({
            orderReference: "OG-000042",
            recipientName: "Ada Nwosu",
            recipientPhone: "+234 812 3456 789",
            payment: { kind: "COLLECT", amount: 22500 },
            notes: "Call before arriving",
            hasAddress: true
        });
        expect(slip.addressLines).toContain("Victoria Island, Eti-Osa");
        expect(slip.items).toEqual([
            { name: "Indomie Instant Noodles", detail: "40 pack · carton", quantity: 2 }
        ]);
        expect(deliverySlipFileName(slip)).toBe("OG-000042-delivery-slip.pdf");
    });

    it("says nothing is to be collected on a card order that has been paid", () => {
        const slip = buildDeliverySlipData(
            adminOrder({
                paymentMethod: "CARD",
                payments: [{ id: "p", status: "PAID" } as never]
            }),
            "OG-000042"
        );
        expect(slip.payment).toEqual({ kind: "PAID" });
    });

    it("warns against dispatching a card order that hasn't been paid", () => {
        const slip = buildDeliverySlipData(
            adminOrder({ paymentMethod: "CARD", payments: [{ id: "p", status: "FAILED" } as never] }),
            "OG-000042"
        );
        expect(slip.payment).toEqual({ kind: "UNPAID" });
    });

    it("falls back to the contact phone when there is no address", () => {
        const slip = buildDeliverySlipData(adminOrder({ shippingAddress: null }), "OG-000042");
        expect(slip.hasAddress).toBe(false);
        expect(slip.recipientPhone).toBe("+234 812 3456 789");
    });
});

describe("discountLineLabel", () => {
    it("names a coupon discount by its code", () => {
        expect(discountLineLabel({ couponCode: "SAVE10" })).toBe("Discount (SAVE10)");
    });

    it("names the automatic first-order discount", () => {
        expect(discountLineLabel({ couponCode: null, firstOrderDiscount: true })).toBe("First order discount");
    });

    it("falls back to a plain label for older orders", () => {
        expect(discountLineLabel({})).toBe("Discount");
        expect(discountLineLabel({ couponCode: null, firstOrderDiscount: false })).toBe("Discount");
    });

    it("prefers the coupon when both are somehow present", () => {
        expect(discountLineLabel({ couponCode: "SAVE10", firstOrderDiscount: true })).toBe("Discount (SAVE10)");
    });
});

describe("buildReceiptData discount fields", () => {
    it("carries the coupon code and label from the order", () => {
        const data = buildReceiptData(
            customerOrder({ discount: 2100, couponCode: "SAVE10", firstOrderDiscount: false, discountLabel: "SAVE10" }),
            { status: "PAID" }
        );
        expect(data).toMatchObject({ discount: 2100, couponCode: "SAVE10", discountLabel: "Discount (SAVE10)" });
    });

    it("labels a first-order discount without a coupon code", () => {
        const data = buildReceiptData(
            customerOrder({ discount: 2100, couponCode: null, firstOrderDiscount: true }),
            { status: "PAID" }
        );
        expect(data).toMatchObject({ couponCode: null, discountLabel: "First order discount" });
    });

    it("still builds for orders from before coupons existed", () => {
        const data = buildReceiptData(customerOrder(), { status: "PAID" });
        expect(data).toMatchObject({ discount: 0, couponCode: null, discountLabel: "Discount" });
    });
});