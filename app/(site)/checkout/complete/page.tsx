import type { Metadata } from "next";
import Link from "next/link";
import { OrderConfirmationClient } from "@/components/app/checkout/OrderConfirmationClient";
import { PaymentResultClient } from "@/components/app/checkout/PaymentResultClient";

export const metadata: Metadata = {
    title: "Order complete"
};

function first(value: string | string[] | undefined): string | null {
    const picked = Array.isArray(value) ? value[0] : value;
    return picked?.trim() || null;
}

// Customers land here after paying (popup closed, or back from FCMB's hosted page) with a
// payment reference, or after placing a cash-on-delivery order with an order id.
// What the address says about success is never trusted: the page asks the server,
// which asks FCMB.
export default async function CheckoutCompletePage({
    searchParams
}: {
    searchParams: Promise<{ reference?: string | string[]; order?: string | string[] }>;
}) {
    const params = await searchParams;
    // FCMB may add its own parameters when sending customers back; ours comes first.
    const reference = first(params.reference);
    const orderId = first(params.order);
    const isOrderConfirmation = !reference && !!orderId;

    return (
        <div className="mx-auto max-w-6xl px-4 py-8">
            <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/">Home</Link>
                <span>›</span>
                <span className="text-blue-950">{isOrderConfirmation ? "Order" : "Payment"}</span>
            </nav>

            <h1 className="mt-4 text-2xl font-bold text-blue-950">
                {isOrderConfirmation ? "Order" : "Payment"}
            </h1>

            <div className="mt-8">
                {isOrderConfirmation ? (
                    <OrderConfirmationClient orderId={orderId} />
                ) : (
                    <PaymentResultClient reference={reference} />
                )}
            </div>
        </div>
    );
}
