import { describe, it, expect } from "vitest";
import {
    EMPTY_COUPON_FORM,
    buildCouponPayload,
    buildFirstOrderPayload,
    couponToFormState,
    describeDiscount,
    describeFirstOrderDiscount,
    describeRules,
    describeUsage,
    describeValidity,
    fromDatetimeLocal,
    settingsToFormState,
    toDatetimeLocal,
    type AdminCoupon,
    type CouponFormState
} from "@/lib/admin-discounts";

function form(overrides: Partial<CouponFormState> = {}): CouponFormState {
    return { ...EMPTY_COUPON_FORM, code: "WELCOME10", value: "10", ...overrides };
}

function coupon(overrides: Partial<AdminCoupon> = {}): AdminCoupon {
    return {
        id: "c1",
        code: "SAVE10",
        description: null,
        type: "PERCENT",
        value: 10,
        maxDiscount: null,
        minSubtotal: null,
        startsAt: null,
        expiresAt: null,
        usageLimit: null,
        perUserLimit: 1,
        firstOrderOnly: false,
        isActive: true,
        createdAt: "2026-11-01T10:00:00.000Z",
        updatedAt: "2026-11-01T10:00:00.000Z",
        timesUsed: 0,
        status: "active",
        ...overrides
    };
}

describe("Lagos time conversion", () => {
    it("reads and writes Lagos time (UTC+1) whatever the computer's time zone is", () => {
        // 23:59 in Lagos is 22:59 UTC
        expect(toDatetimeLocal("2026-12-31T22:59:00.000Z")).toBe("2026-12-31T23:59");
        expect(fromDatetimeLocal("2026-12-31T23:59")).toBe("2026-12-31T22:59:00.000Z");
    });

    it("round-trips", () => {
        const iso = "2026-12-01T09:30:00.000Z";
        expect(fromDatetimeLocal(toDatetimeLocal(iso))).toBe(iso);
    });

    it("treats blank as no date and nonsense as invalid", () => {
        expect(toDatetimeLocal(null)).toBe("");
        expect(fromDatetimeLocal("  ")).toBeNull();
        expect(fromDatetimeLocal("not a date")).toBe("invalid");
    });
});

describe("buildCouponPayload", () => {
    it("builds a plain coupon: upper-cased code, once per customer, switched on, nothing else set", () => {
        expect(buildCouponPayload(form({ code: " welcome10 " }))).toEqual({
            ok: true,
            payload: {
                code: "WELCOME10",
                description: null,
                type: "PERCENT",
                value: 10,
                maxDiscount: null,
                minSubtotal: null,
                startsAt: null,
                expiresAt: null,
                usageLimit: null,
                perUserLimit: 1,
                firstOrderOnly: false,
                isActive: true
            }
        });
    });

    it("keeps every optional rule that was filled in, with times converted from Lagos to UTC", () => {
        const result = buildCouponPayload(
            form({
                description: " Black Friday ",
                maxDiscount: "5000",
                minSubtotal: "10000",
                startsAt: "2026-11-27T00:00",
                expiresAt: "2026-11-30T23:59",
                usageLimit: "200",
                perUserLimit: "2",
                firstOrderOnly: true,
                isActive: false
            })
        );

        expect(result).toMatchObject({
            ok: true,
            payload: {
                description: "Black Friday",
                maxDiscount: 5000,
                minSubtotal: 10000,
                startsAt: "2026-11-26T23:00:00.000Z",
                expiresAt: "2026-11-30T22:59:00.000Z",
                usageLimit: 200,
                perUserLimit: 2,
                firstOrderOnly: true,
                isActive: false
            }
        });
    });

    it("drops the cap for a fixed amount, since a cap only makes sense for a percentage", () => {
        const result = buildCouponPayload(form({ type: "FIXED", value: "2000", maxDiscount: "5000" }));
        expect(result).toMatchObject({ ok: true, payload: { type: "FIXED", value: 2000, maxDiscount: null } });
    });

    it("sends null for unlimited uses per customer", () => {
        const result = buildCouponPayload(form({ unlimitedPerUser: true, perUserLimit: "3" }));
        expect(result).toMatchObject({ ok: true, payload: { perUserLimit: null } });
    });

    it.each([
        ["no code", { code: "" }],
        ["a code with spaces", { code: "TWO WORDS" }],
        ["a code that's too short", { code: "AB" }],
        ["no value", { value: "" }],
        ["a zero value", { value: "0" }],
        ["a value that isn't a number", { value: "ten" }],
        ["a percentage over 100", { value: "101" }],
        ["a zero cap", { maxDiscount: "0" }],
        ["a cap that isn't a number", { maxDiscount: "lots" }],
        ["a negative minimum spend", { minSubtotal: "-5" }],
        ["an expiry before the start", { startsAt: "2026-12-10T00:00", expiresAt: "2026-12-01T00:00" }],
        ["a fractional usage limit", { usageLimit: "2.5" }],
        ["a zero usage limit", { usageLimit: "0" }],
        ["a zero limit per customer", { perUserLimit: "0" }],
        ["a blank limit per customer", { perUserLimit: "" }]
    ])("rejects %s", (_label, overrides) => {
        const result = buildCouponPayload(form(overrides as Partial<CouponFormState>));
        expect(result.ok).toBe(false);
        expect((result as { error: string }).error.length).toBeGreaterThan(5);
    });
});

describe("couponToFormState", () => {
    it("fills the edit form from a coupon, and it builds back to the same coupon", () => {
        const c = coupon({
            description: "Black Friday",
            maxDiscount: 5000,
            minSubtotal: 10000,
            startsAt: "2026-11-26T23:00:00.000Z",
            expiresAt: "2026-11-30T22:59:00.000Z",
            usageLimit: 200,
            perUserLimit: 2,
            firstOrderOnly: true
        });

        const state = couponToFormState(c);
        expect(state).toMatchObject({
            code: "SAVE10",
            value: "10",
            maxDiscount: "5000",
            startsAt: "2026-11-27T00:00",
            expiresAt: "2026-11-30T23:59",
            perUserLimit: "2",
            unlimitedPerUser: false
        });

        expect(buildCouponPayload(state)).toMatchObject({
            ok: true,
            payload: {
                code: "SAVE10",
                maxDiscount: 5000,
                startsAt: c.startsAt,
                expiresAt: c.expiresAt,
                usageLimit: 200,
                perUserLimit: 2
            }
        });
    });

    it("shows unlimited per customer as the ticked box", () => {
        expect(couponToFormState(coupon({ perUserLimit: null }))).toMatchObject({ unlimitedPerUser: true });
    });
});

describe("wording", () => {
    it("describes a discount", () => {
        expect(describeDiscount({ type: "PERCENT", value: 10, maxDiscount: null })).toBe("10% off");
        expect(describeDiscount({ type: "PERCENT", value: 10, maxDiscount: 5000 })).toBe("10% off, up to ₦5,000");
        expect(describeDiscount({ type: "FIXED", value: 2000, maxDiscount: null })).toBe("₦2,000 off");
    });

    it("lists a coupon's rules", () => {
        expect(describeRules(coupon())).toEqual(["1 per customer"]);
        expect(
            describeRules(coupon({ minSubtotal: 10000, firstOrderOnly: true, perUserLimit: null }))
        ).toEqual(["Min. spend ₦10,000", "First order only", "Unlimited per customer"]);
    });

    it("describes when a coupon is valid", () => {
        expect(describeValidity(coupon())).toBe("No expiry");
        expect(describeValidity(coupon({ expiresAt: "2026-12-31T12:00:00.000Z" }))).toBe("Until 31 Dec 2026");
        expect(describeValidity(coupon({ startsAt: "2026-12-01T12:00:00.000Z" }))).toBe("From 1 Dec 2026");
        expect(
            describeValidity(coupon({ startsAt: "2026-12-01T12:00:00.000Z", expiresAt: "2026-12-31T12:00:00.000Z" }))
        ).toBe("1 Dec 2026 to 31 Dec 2026");
    });

    it("shows usage against the limit when there is one", () => {
        expect(describeUsage({ timesUsed: 3, usageLimit: null })).toBe("3");
        expect(describeUsage({ timesUsed: 3, usageLimit: 50 })).toBe("3 / 50");
    });
});

describe("first-order discount form", () => {
    const settings = { enabled: true, type: "PERCENT" as const, value: 10, maxDiscount: 3000, minSubtotal: null, updatedAt: null };

    it("fills the form from the saved settings and builds the same settings back", () => {
        const state = settingsToFormState(settings);
        expect(state).toEqual({ enabled: true, type: "PERCENT", value: "10", maxDiscount: "3000", minSubtotal: "" });
        expect(buildFirstOrderPayload(state)).toEqual({
            ok: true,
            payload: { enabled: true, type: "PERCENT", value: 10, maxDiscount: 3000, minSubtotal: null }
        });
    });

    it("drops the cap for a fixed amount", () => {
        const result = buildFirstOrderPayload({ enabled: true, type: "FIXED", value: "1500", maxDiscount: "3000", minSubtotal: "" });
        expect(result).toMatchObject({ ok: true, payload: { type: "FIXED", value: 1500, maxDiscount: null } });
    });

    it.each([
        ["no value", { value: "" }],
        ["a zero value", { value: "0" }],
        ["a percentage over 100", { value: "150" }],
        ["a value that isn't a number", { value: "abc" }],
        ["a negative minimum", { minSubtotal: "-1" }]
    ])("rejects %s", (_label, overrides) => {
        const base = { enabled: true, type: "PERCENT" as const, value: "10", maxDiscount: "", minSubtotal: "" };
        expect(buildFirstOrderPayload({ ...base, ...overrides }).ok).toBe(false);
    });

    it("describes what new customers get, switched on or off", () => {
        expect(
            describeFirstOrderDiscount({ enabled: true, type: "PERCENT", value: 10, maxDiscount: 3000, minSubtotal: 10000 })
        ).toBe("New customers get 10% off, up to ₦3,000 their first order on orders of ₦10,000 or more.");
        expect(
            describeFirstOrderDiscount({ enabled: false, type: "FIXED", value: 1500, maxDiscount: null, minSubtotal: null })
        ).toBe("Switched off. New customers get no automatic discount (it would be ₦1,500 off).");
    });
});