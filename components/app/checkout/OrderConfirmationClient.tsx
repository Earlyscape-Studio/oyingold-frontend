"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { OrderReceipt } from "@/components/app/receipt/OrderReceipt";

// Where a cash-on-delivery customer lands after placing an order. Card orders go to the
// payment result page instead, which waits for the payment to be confirmed.
export function OrderConfirmationClient({ orderId }: { orderId: string | null }) {
    const { session, loading, isLoggedIn, setAuthMenuOpen } = useAuth();
    const accessToken = session?.access_token;

    if (!orderId) {
        return (
            <div className="mx-auto max-w-lg rounded-lg border px-6 py-12 text-center">
                <h2 className="text-xl font-semibold text-blue-950">We couldn&apos;t find that order</h2>
                <p className="mt-3 text-sm text-muted-foreground">The link is missing its order.</p>
                <Button asChild className="mt-4">
                    <Link href="/account">View my orders</Link>
                </Button>
            </div>
        );
    }

    if (loading) {
        return <p className="py-16 text-center text-sm text-muted-foreground">Loading…</p>;
    }

    if (!isLoggedIn || !accessToken) {
        return (
            <div className="mx-auto max-w-lg rounded-lg border px-6 py-12 text-center">
                <h2 className="text-xl font-semibold text-blue-950">Please log in</h2>
                <p className="mt-3 text-sm text-muted-foreground">Log in to see your order.</p>
                <Button className="mt-4" onClick={() => setAuthMenuOpen(true)}>
                    Log in
                </Button>
            </div>
        );
    }

    return (
        <div>
            <div className="mx-auto max-w-lg rounded-lg border px-6 py-10 text-center">
                <h2 className="text-xl font-semibold text-green-700">Order placed. Thank you!</h2>
                <p className="mt-3 text-sm text-muted-foreground">
                    We&apos;ve received your order and will confirm it shortly. You&apos;ll pay when it&apos;s
                    delivered.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <Button asChild>
                        <Link href="/account">View my orders</Link>
                    </Button>
                    <Button asChild variant="outline">
                        <Link href="/products">Continue shopping</Link>
                    </Button>
                </div>
            </div>

            <OrderReceipt orderId={orderId} accessToken={accessToken} status="PAY_ON_DELIVERY" />
        </div>
    );
}