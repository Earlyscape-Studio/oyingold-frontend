import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import {
    clearStoredCoupon,
    discountRowLabel,
    normalizeCouponInput,
    readStoredCoupon,
    storeCoupon,
    useCoupon
} from "@/lib/coupon";

beforeEach(() => {
    window.sessionStorage.clear();
});

describe("normalizeCouponInput", () => {
    it("trims and upper-cases what the customer typed", () => {
        expect(normalizeCouponInput("  welcome10 ")).toBe("WELCOME10");
    });
});

describe("stored coupon", () => {
    it("round-trips through sessionStorage and can be cleared", () => {
        expect(readStoredCoupon()).toBeNull();
        storeCoupon("SAVE10");
        expect(readStoredCoupon()).toBe("SAVE10");
        clearStoredCoupon();
        expect(readStoredCoupon()).toBeNull();
    });

    it("treats a blank stored value as no coupon", () => {
        window.sessionStorage.setItem("oyingold:coupon", "   ");
        expect(readStoredCoupon()).toBeNull();
    });
});

describe("useCoupon", () => {
    it("reads a saved code once mounted and says when it is ready", async () => {
        window.sessionStorage.setItem("oyingold:coupon", "SAVE10");

        const { result } = renderHook(() => useCoupon());

        await waitFor(() => expect(result.current.ready).toBe(true));
        expect(result.current.code).toBe("SAVE10");
    });

    it("stores a normalised code when set and forgets it when cleared", async () => {
        const { result } = renderHook(() => useCoupon());
        await waitFor(() => expect(result.current.ready).toBe(true));

        act(() => result.current.setCode(" save10 "));
        expect(result.current.code).toBe("SAVE10");
        expect(window.sessionStorage.getItem("oyingold:coupon")).toBe("SAVE10");

        act(() => result.current.clear());
        expect(result.current.code).toBeNull();
        expect(window.sessionStorage.getItem("oyingold:coupon")).toBeNull();
    });
});

describe("discountRowLabel", () => {
    it("names a coupon by its code and the automatic discount by its label", () => {
        expect(discountRowLabel({ source: "coupon", couponCode: "SAVE10", label: "SAVE10" })).toBe(
            "Discount (SAVE10)"
        );
        expect(
            discountRowLabel({ source: "first_order", couponCode: null, label: "First order discount" })
        ).toBe("First order discount");
    });

    it("falls back to a plain label", () => {
        expect(discountRowLabel(null)).toBe("Discount");
        expect(discountRowLabel({ source: null, couponCode: null, label: null })).toBe("Discount");
    });
});