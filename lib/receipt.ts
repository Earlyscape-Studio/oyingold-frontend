import { formatOrderDate } from "@/lib/format";
import type { CustomerOrderDetail, Order, ShippingAddress } from "@/lib/api";
import type { PaymentSummary } from "@/lib/checkout-api";

// Everything a receipt shows, in one plain object. The on-screen receipt and the PDF are
// both drawn from it, so they can't disagree.

export type ReceiptStatus = "PAID" | "FAILED" | "PAY_ON_DELIVERY";

export type ReceiptItem = {
    name: string;
    detail: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
};

export type ReceiptData = {
    status: ReceiptStatus;
    title: string;
    orderReference: string;
    orderDate: string;
    paymentMethod: string;
    paymentReference: string | null;
    paidAt: string | null;
    customer: { name: string; email: string | null; phone: string | null };
    deliveryLines: string[];
    items: ReceiptItem[];
    subtotal: number;
    shippingFee: number;
    paymentFee: number;
    discount: number;
    // The coupon code behind the discount, if one was used.
    couponCode: string | null;
    // How the discount line reads on screen: "Discount (SAVE10)" or "First order discount".
    discountLabel: string;
    total: number;
    notes: string | null;
};

// The name of the discount line, for the receipt and the admin order totals: a coupon by its
// code, the automatic first-order discount by name, and a plain "Discount" otherwise.
export function discountLineLabel(order: {
    couponCode?: string | null;
    firstOrderDiscount?: boolean | null;
}): string {
    if (order.couponCode) return `Discount (${order.couponCode})`;
    if (order.firstOrderDiscount) return "First order discount";
    return "Discount";
}

// Street, then area, state and country, one line each.
export function formatAddressLines(address: ShippingAddress | null): string[] {
    if (!address) return [];
    return [
        address.street,
        [address.city, address.lga].filter(Boolean).join(", "),
        [address.state, address.zipCode].filter(Boolean).join(" "),
        address.country
    ].filter((line) => line && line.trim().length > 0);
}

const TITLES: Record<ReceiptStatus, string> = {
    PAID: "Payment receipt",
    FAILED: "Payment attempt",
    PAY_ON_DELIVERY: "Order confirmation"
};

export function buildReceiptData(
    order: CustomerOrderDetail,
    options: { status: ReceiptStatus; payment?: PaymentSummary | null }
): ReceiptData {
    const { status, payment } = options;
    const address = order.shippingAddress;

    return {
        status,
        title: TITLES[status],
        orderReference: order.reference,
        orderDate: order.createdAt,
        paymentMethod: order.paymentMethod === "COD" ? "Cash on delivery" : "Card",
        paymentReference: payment?.reference ?? null,
        paidAt: status === "PAID" ? (payment?.paidAt ?? null) : null,
        customer: {
            name: address?.fullName ?? "",
            email: order.contact.email,
            phone: order.contact.phone ?? address?.phone ?? null
        },
        deliveryLines: formatAddressLines(address),
        items: order.items.map((item) => ({
            name: item.name,
            detail: `${item.unitLabel} · ${item.pricingType === "piece" ? "piece" : "carton"}`,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.unitPrice * item.quantity
        })),
        subtotal: order.subtotal,
        shippingFee: order.shippingFee,
        paymentFee: order.paymentFee,
        discount: order.discount,
        couponCode: order.couponCode ?? null,
        discountLabel: discountLineLabel(order),
        total: order.total,
        notes: order.notes
    };
}

export function receiptFileName(data: ReceiptData): string {
    const kind = data.status === "PAID" ? "receipt" : data.status === "FAILED" ? "payment-attempt" : "order";
    return `${data.orderReference}-${kind}.pdf`;
}

// ---- Delivery slip (admin): what goes on the parcel ----

export type DeliverySlipPayment =
    | { kind: "COLLECT"; amount: number }
    | { kind: "PAID" }
    | { kind: "UNPAID" };

export type DeliverySlipData = {
    orderReference: string;
    orderDate: string;
    recipientName: string;
    recipientPhone: string;
    addressLines: string[];
    hasAddress: boolean;
    payment: DeliverySlipPayment;
    items: { name: string; detail: string; quantity: number }[];
    notes: string | null;
    trackingNumber: string | null;
};

export function buildDeliverySlipData(order: Order, orderReference: string): DeliverySlipData {
    const address = order.shippingAddress;
    const paidOnline = order.payments?.some((p) => p.status === "PAID") ?? false;

    const payment: DeliverySlipPayment =
        order.paymentMethod === "COD"
            ? { kind: "COLLECT", amount: Number(order.totalAmount) }
            : paidOnline
              ? { kind: "PAID" }
              : { kind: "UNPAID" };

    return {
        orderReference,
        orderDate: order.createdAt,
        recipientName: address?.fullName ?? "",
        recipientPhone: address?.phone ?? order.contactPhone ?? "",
        addressLines: formatAddressLines(address),
        hasAddress: !!address,
        payment,
        items: order.items.map((item) => ({
            name: item.productVariant.product.name,
            detail: `${item.productVariant.unitLabel} · ${item.pricingType === "piece" ? "piece" : "carton"}`,
            quantity: item.quantity
        })),
        notes: order.notes,
        trackingNumber: order.trackingNumber
    };
}

export function deliverySlipFileName(data: DeliverySlipData): string {
    return `${data.orderReference}-delivery-slip.pdf`;
}

export function formatReceiptDate(iso: string): string {
    return formatOrderDate(iso);
}