"use client";

import { useCallback, useEffect, useState } from "react";
import type { DiscountInfo } from "@/lib/checkout-api";

// The coupon code a customer has applied lives in sessionStorage, so it survives the trip from
// the cart to checkout (and a refresh) without being sent anywhere until an order is placed.
// It is only ever a code the customer typed; the server decides what, if anything, it is worth.
const STORAGE_KEY = "oyingold:coupon";

export function normalizeCouponInput(raw: string): string {
    return raw.trim().toUpperCase();
}

export function readStoredCoupon(): string | null {
    try {
        const value = window.sessionStorage.getItem(STORAGE_KEY);
        return value && value.trim() ? value : null;
    } catch {
        // Storage can be blocked (private mode, strict settings); coupons then just don't persist.
        return null;
    }
}

export function storeCoupon(code: string): void {
    try {
        window.sessionStorage.setItem(STORAGE_KEY, code);
    } catch {
        // see readStoredCoupon
    }
}

export function clearStoredCoupon(): void {
    try {
        window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
        // see readStoredCoupon
    }
}

/**
 * The applied coupon code. `ready` turns true once the stored code has been read, so a quote
 * isn't requested a moment too early without it.
 */
export function useCoupon() {
    const [code, setCodeState] = useState<string | null>(null);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        setCodeState(readStoredCoupon());
        setReady(true);
    }, []);

    const setCode = useCallback((next: string) => {
        const normalized = normalizeCouponInput(next);
        storeCoupon(normalized);
        setCodeState(normalized);
    }, []);

    const clear = useCallback(() => {
        clearStoredCoupon();
        setCodeState(null);
    }, []);

    return { code, ready, setCode, clear };
}

// How the discount line is named in the cart, the checkout summary and the receipt:
// a coupon by its code, the automatic discount by name.
export function discountRowLabel(info: Pick<DiscountInfo, "source" | "couponCode" | "label"> | null): string {
    if (!info) return "Discount";
    if (info.source === "coupon" && info.couponCode) return `Discount (${info.couponCode})`;
    return info.label ?? "Discount";
}

export const BIGGER_DISCOUNT_NOTICE =
    "A bigger discount is already applied to this order, so this code isn't needed.";