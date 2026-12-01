"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { getMyAddresses, type SavedAddress } from "@/lib/api";
import {
    CARD_PAYMENTS_ENABLED,
    checkCoupon,
    createOrder,
    getCheckoutQuote,
    type CheckoutDiscounts,
    type CheckoutQuotes,
    type StockShortage
} from "@/lib/checkout-api";
import { BIGGER_DISCOUNT_NOTICE, useCoupon } from "@/lib/coupon";
import {
    EMPTY_FORM,
    buildCheckoutPayload,
    firstInvalidField,
    getDeliveryLga,
    getDeliveryState,
    normalizeLocation,
    splitFullName,
    validateCheckoutForm,
    type CheckoutFormValues,
    type FieldErrors
} from "@/lib/checkout-form";
import { isLgaOfState, isNigerianState } from "@/lib/nigeria-locations";
import { startCardPayment } from "@/lib/payment-flow";
import { CouponBox } from "@/components/app/CouponBox";
import { BillingFields } from "./BillingFields";
import { Field } from "./Field";
import { OrderSummary } from "./OrderSummary";
import { PaymentOptions } from "./PaymentOptions";

function describeShortages(shortages: StockShortage[]): string {
    return shortages
        .map((s) =>
            s.available !== undefined && s.requested !== undefined
                ? `${s.name} (you need ${s.requested}, only ${s.available} left)`
                : s.name
        )
        .join(", ");
}

function Notice({ children }: { children: React.ReactNode }) {
    return <p className="py-16 text-center text-sm text-muted-foreground">{children}</p>;
}

export function CheckoutClient() {
    const router = useRouter();
    const { session, user, loading: authLoading, isLoggedIn, setAuthMenuOpen } = useAuth();
    const { cart, loading: cartLoading, error: cartError, refreshCart } = useCart();

    const [values, setValues] = useState<CheckoutFormValues>({
        ...EMPTY_FORM,
        paymentMethod: CARD_PAYMENTS_ENABLED ? "CARD" : "COD"
    });
    const [errors, setErrors] = useState<FieldErrors>({});
    const [submitting, setSubmitting] = useState(false);
    const [placedReference, setPlacedReference] = useState<string | null>(null);
    const submittingRef = useRef(false);

    const [quotes, setQuotes] = useState<CheckoutQuotes | null>(null);
    const [quotesLoading, setQuotesLoading] = useState(false);
    const [quotesError, setQuotesError] = useState<string | null>(null);
    const [quoteRetry, setQuoteRetry] = useState(0);
    const [discounts, setDiscounts] = useState<CheckoutDiscounts | null>(null);

    const { code: couponCode, ready: couponReady, setCode: applyCode, clear: clearCoupon } = useCoupon();
    const [couponBusy, setCouponBusy] = useState(false);
    const [couponError, setCouponError] = useState<string | null>(null);
    const [couponNotice, setCouponNotice] = useState<string | null>(null);

    const [savedAddress, setSavedAddress] = useState<SavedAddress | null>(null);
    const savedChecked = useRef(false);
    const accessToken = session?.access_token;
    const deliveryState = getDeliveryState(values);
    const deliveryLga = getDeliveryLga(values);
    // Shipping is priced from where the order goes, so nothing is quoted until the state and
    // the local government are both chosen.
    const locationReady = isNigerianState(deliveryState) && isLgaOfState(deliveryState, deliveryLga);
    const hasItems = !!cart && cart.items.length > 0;

    function update(patch: Partial<CheckoutFormValues>) {
        setValues((prev) => normalizeLocation({ ...prev, ...patch }));
        // Clear the message for any field being edited.
        setErrors((prev) => {
            const next = { ...prev };
            for (const key of Object.keys(patch) as (keyof CheckoutFormValues)[]) delete next[key];
            return next;
        });
    }

    // The form starts empty. The account details and the last-used saved address are only
    // offered, through "Use my saved details", never filled in on their own.
    useEffect(() => {
        if (!accessToken || !user || savedChecked.current) return;
        savedChecked.current = true;

        getMyAddresses(accessToken)
            .then((addresses) => {
                if (addresses.length === 0) {
                    // First address: offer to remember it. With saved addresses we
                    // don't, so repeat orders don't pile up duplicates.
                    setValues((prev) => ({ ...prev, saveAddress: true }));
                    return;
                }

                setSavedAddress(
                    addresses.find((a) => a.isLastUsed) ??
                        addresses.find((a) => a.isDefault) ??
                        addresses[0]
                );
            })
            .catch(() => {
                // This is a convenience; a failure just means nothing is offered.
            });
    }, [accessToken, user]);

    function applySavedDetails() {
        if (!user) return;

        const account = splitFullName(user.fullName);
        const addressName = savedAddress ? splitFullName(savedAddress.fullName) : null;
        const state =
            savedAddress && isNigerianState(savedAddress.state) ? savedAddress.state : "";
        // Older saved addresses have no LGA, and one only fits the state it was saved with.
        const lga =
            savedAddress?.lga && state && isLgaOfState(state, savedAddress.lga)
                ? savedAddress.lga
                : "";

        setValues((prev) =>
            normalizeLocation({
                ...prev,
                firstName: account.firstName || addressName?.firstName || "",
                lastName: account.lastName || addressName?.lastName || "",
                email: user.email,
                phone: user.phone || savedAddress?.phone || "",
                address: savedAddress?.street ?? prev.address,
                city: savedAddress?.city ?? prev.city,
                state: state || prev.state,
                lga
            })
        );
        setErrors({});
    }

    // Shipping depends on where the order goes, so totals are re-quoted when the
    // delivery state or the cart changes. Both payment methods come back at once.
    useEffect(() => {
        // Wait until the saved coupon has been read, so the first quote already includes it.
        if (!accessToken || !hasItems || !couponReady) return;

        if (!locationReady) {
            setQuotes(null);
            setDiscounts(null);
            setQuotesLoading(false);
            setQuotesError(null);
            return;
        }

        if (!locationReady) {
            setQuotes(null);
            setQuotesLoading(false);
            setQuotesError(null);
            return;
        }

        if (!locationReady) {
            setQuotes(null);
            setQuotesLoading(false);
            setQuotesError(null);
            return;
        }

        let cancelled = false;
        setQuotesLoading(true);
        setQuotesError(null);

        getCheckoutQuote(deliveryState, accessToken, couponCode ?? undefined).then((result) => {
            if (cancelled) return;
            setQuotesLoading(false);
            if (result.ok) {
                setQuotes(result.quotes);
                setDiscounts(result.discounts ?? null);
            } else {
                setQuotesError(result.error);
            }
        });

        return () => {
            cancelled = true;
        };
    }, [accessToken, hasItems, cart, deliveryState, locationReady, quoteRetry, couponReady, couponCode]);

    // What the server says the order gets off, for the payment method chosen.
    const discount = discounts?.[values.paymentMethod] ?? null;

    // The server refuses an order whose coupon doesn't work, so a code that has stopped working
    // (expired, used up, now below its minimum) is dropped here and the customer is told why.
    const failure = couponCode ? discount?.couponError : null;
    useEffect(() => {
        if (!failure) return;
        toast.error(failure.message);
        clearCoupon();
    }, [failure, clearCoupon]);

    async function handleApplyCoupon(input: string) {
        if (!accessToken) return;

        setCouponBusy(true);
        setCouponError(null);
        setCouponNotice(null);

        const result = await checkCoupon(input, accessToken, deliveryState, values.paymentMethod);

        setCouponBusy(false);

        if (!result.ok) {
            setCouponError(result.error);
            return;
        }

        if (result.outcome === "not_needed") {
            setCouponNotice(BIGGER_DISCOUNT_NOTICE);
            return;
        }

        applyCode(result.code);
        toast.success("Coupon applied");
    }

    function handleRemoveCoupon() {
        clearCoupon();
        setCouponError(null);
        setCouponNotice(null);
    }

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (submittingRef.current || !accessToken) return;

        const found = validateCheckoutForm(values);
        setErrors(found);

        const firstInvalid = firstInvalidField(found);
        if (firstInvalid) {
            const el = document.getElementById(`field-${firstInvalid}`);
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
            el?.focus();
            return;
        }

        if (values.paymentMethod === "CARD" && !CARD_PAYMENTS_ENABLED) {
            toast.info("Card payments are coming soon. Please choose Cash on Delivery.");
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);

        const result = await createOrder(
            { ...buildCheckoutPayload(values, "INLINE"), ...(couponCode ? { couponCode } : {}) },
            accessToken
        );

        if (!result.ok) {
            submittingRef.current = false;
            setSubmitting(false);

            if (result.code === "COUPON_INVALID") {
                // The coupon stopped working between the quote and the order. Nothing was placed.
                clearCoupon();
                toast.error(result.error);
                setQuoteRetry((n) => n + 1);
            } else if (result.shortages?.length) {
                toast.error(result.error, { description: describeShortages(result.shortages) });
                await refreshCart();
            } else {
                toast.error(result.error);
            }
            return;
        }

        if (result.payment) {
            // Card: the order exists but is unpaid. Take the customer to pay. The
            // cart stays until the payment is confirmed, and the form stays locked
            // while the popup is open or the page is redirecting.
            const completeUrl = (ref: string) =>
                `/checkout/complete?reference=${encodeURIComponent(ref)}`;

            const started = await startCardPayment({
                reference: result.payment.reference,
                orderId: result.order.id,
                accessToken,
                onFinished: (ref) => {
                    clearCoupon();
                    router.push(completeUrl(ref));
                }
            });

            if (!started.ok) {
                // The order is saved; the result page lets the customer try again.
                toast.error(started.error);
                router.push(completeUrl(result.payment.reference));
            }
            return;
        }

        // Cash on delivery: the order is placed and waits for the shop to confirm
        // it. The submit stays locked until the page changes so a second click
        // can't place another order.
        clearCoupon();
        setPlacedReference(result.order.reference);
        toast.success(`Order ${result.order.reference} placed`);
        router.push(`/checkout/complete?order=${encodeURIComponent(result.order.id)}`);
        void refreshCart();
    }

    if (placedReference) {
        return (
            <div className="py-16 text-center">
                <p className="text-lg font-semibold text-blue-950">Thank you! Your order is placed.</p>
                <p className="mt-2 text-sm text-muted-foreground">
                    Order {placedReference}. Taking you to your receipt…
                </p>
            </div>
        );
    }

    if (authLoading || (isLoggedIn && cartLoading)) return <Notice>Loading checkout…</Notice>;

    if (!isLoggedIn) {
        return (
            <div className="rounded-lg border py-16 text-center">
                <p className="text-sm text-muted-foreground">Please log in to check out.</p>
                <Button className="mt-4" onClick={() => setAuthMenuOpen(true)}>
                    Log in
                </Button>
            </div>
        );
    }

    if (cartError) {
        return (
            <div className="rounded-lg border py-16 text-center">
                <p className="text-sm text-destructive">{cartError}</p>
                <Button variant="outline" className="mt-4" onClick={() => refreshCart()}>
                    Try again
                </Button>
            </div>
        );
    }

    if (!cart || cart.items.length === 0) {
        return (
            <div className="rounded-lg border py-16 text-center">
                <p className="text-sm text-muted-foreground">Your cart is empty.</p>
                <Button asChild className="mt-4">
                    <Link href="/products">Return To Shop</Link>
                </Button>
            </div>
        );
    }

    return (
        <form
            onSubmit={handleSubmit}
            noValidate
            className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start"
        >
            <div className="space-y-10">
                <section>
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-lg font-medium text-blue-950">Billing Information</h2>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={submitting}
                            onClick={applySavedDetails}
                        >
                            Use my saved details
                        </Button>
                    </div>
                    <BillingFields
                        values={values}
                        errors={errors}
                        disabled={submitting}
                        onChange={update}
                    />
                </section>

                <section>
                    <h2 className="mb-5 text-lg font-medium text-blue-950">Payment Option</h2>
                    <PaymentOptions
                        value={values.paymentMethod}
                        disabled={submitting}
                        onChange={(paymentMethod) => update({ paymentMethod })}
                    />
                </section>

                <section>
                    <h2 className="mb-5 text-lg font-medium text-blue-950">Additional Information</h2>
                    <Field name="notes" label="Order Notes " optional error={errors.notes}>
                        <Textarea
                            id="field-notes"
                            value={values.notes}
                            disabled={submitting}
                            onChange={(e) => update({ notes: e.target.value })}
                            placeholder="Notes about your order, e.g. special notes for delivery"
                            rows={4}
                            aria-invalid={!!errors.notes}
                            aria-describedby={errors.notes ? "field-notes-error" : undefined}
                        />
                    </Field>
                </section>
            </div>

            <OrderSummary
                cart={cart}
                totals={quotes?.[values.paymentMethod] ?? null}
                awaitingLocation={!locationReady}
                totalsLoading={quotesLoading}
                totalsError={quotesError}
                submitting={submitting}
                onRetryTotals={() => setQuoteRetry((n) => n + 1)}
                discount={discount}
                couponSlot={
                    <CouponBox
                        appliedCode={couponCode}
                        busy={couponBusy || submitting}
                        error={couponError}
                        notice={
                            couponCode && discount && discount.source !== "coupon"
                                ? BIGGER_DISCOUNT_NOTICE
                                : couponNotice
                        }
                        onApply={handleApplyCoupon}
                        onRemove={handleRemoveCoupon}
                    />
                }
            />
        </form>
    );
}