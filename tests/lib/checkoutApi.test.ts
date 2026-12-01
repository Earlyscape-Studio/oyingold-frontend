import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { checkCoupon, createOrder, getCheckoutQuote, NO_DISCOUNT } from "@/lib/checkout-api";

const fetchMock = vi.fn();

const totals = { subtotal: 21000, shippingFee: 0, paymentFee: 0, discount: 0, total: 21000 };

function respond(body: unknown, status = 200) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

const couponInfo = {
    source: "coupon",
    couponCode: "SAVE10",
    label: "SAVE10",
    amount: 2100,
    couponError: null
};

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("getCheckoutQuote", () => {
    it("sends the state and the coupon as query parameters, and only when there are any", async () => {
        respond({ quotes: { COD: totals, CARD: totals } });
        await getCheckoutQuote("Lagos", "tok", "SAVE10");
        const url = new URL(fetchMock.mock.calls[0][0]);
        expect(url.pathname).toBe("/checkout/quote");
        expect(url.searchParams.get("state")).toBe("Lagos");
        expect(url.searchParams.get("coupon")).toBe("SAVE10");

        respond({ quotes: { COD: totals, CARD: totals } });
        await getCheckoutQuote("", "tok");
        const bare = new URL(fetchMock.mock.calls[1][0]);
        expect(bare.searchParams.has("state")).toBe(false);
        expect(bare.searchParams.has("coupon")).toBe(false);
    });

    it("returns the discounts the server worked out", async () => {
        respond({
            quotes: { COD: totals, CARD: totals },
            discounts: { COD: couponInfo, CARD: couponInfo }
        });
        const result = await getCheckoutQuote("Lagos", "tok", "SAVE10");
        expect(result).toMatchObject({ ok: true, discounts: { COD: { amount: 2100 } } });
    });

    it("copes with a server that sends no discounts", async () => {
        respond({ quotes: { COD: totals, CARD: totals } });
        const result = await getCheckoutQuote("Lagos", "tok");
        expect(result).toMatchObject({ ok: true, discounts: { COD: NO_DISCOUNT, CARD: NO_DISCOUNT } });
    });

    it("reports the server's error", async () => {
        respond({ error: "Your cart is empty" }, 400);
        expect(await getCheckoutQuote("", "tok")).toEqual({ ok: false, error: "Your cart is empty" });
    });
});

describe("checkCoupon", () => {
    it("says applied when the code takes money off", async () => {
        respond({ quotes: { COD: totals, CARD: totals }, discounts: { COD: couponInfo, CARD: couponInfo } });
        expect(await checkCoupon("SAVE10", "tok")).toMatchObject({
            ok: true,
            outcome: "applied",
            code: "SAVE10"
        });
    });

    it("says not_needed when a bigger discount already applies", async () => {
        const firstOrder = { ...couponInfo, source: "first_order", couponCode: null, label: "First order discount" };
        respond({ quotes: { COD: totals, CARD: totals }, discounts: { COD: firstOrder, CARD: firstOrder } });
        expect(await checkCoupon("SAVE10", "tok")).toMatchObject({ ok: true, outcome: "not_needed" });
    });

    it("returns the reason a code can't be used", async () => {
        const failed = {
            ...NO_DISCOUNT,
            couponError: { reason: "EXPIRED", message: "That coupon has expired." }
        };
        respond({ quotes: { COD: totals, CARD: totals }, discounts: { COD: failed, CARD: failed } });
        expect(await checkCoupon("OLD", "tok")).toEqual({ ok: false, error: "That coupon has expired." });
    });

    it("checks against the chosen payment method", async () => {
        const ok = couponInfo;
        const failed = { ...NO_DISCOUNT, couponError: { reason: "USER_LIMIT", message: "You've already used that coupon." } };
        respond({ quotes: { COD: totals, CARD: totals }, discounts: { COD: failed, CARD: ok } });
        expect(await checkCoupon("SAVE10", "tok", "Lagos", "CARD")).toMatchObject({ ok: true });
    });

    it("passes a failed request through", async () => {
        fetchMock.mockRejectedValueOnce(new Error("offline"));
        expect(await checkCoupon("SAVE10", "tok")).toMatchObject({ ok: false });
    });
});

describe("createOrder", () => {
    const input = {
        paymentMethod: "COD" as const,
        contact: { email: "a@b.co", phone: "+234 800 000 0000" },
        shippingAddress: {
            fullName: "Ada N",
            phone: "+234 800 000 0000",
            street: "1 Road",
            city: "Ikeja",
            state: "Lagos",
            lga: "Ikeja",
            country: "Nigeria"
        },
        couponCode: "SAVE10"
    };

    it("sends the coupon code in the body", async () => {
        respond({ order: { id: "o1" } }, 201);
        await createOrder(input, "tok");
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ couponCode: "SAVE10" });
    });

    it("passes the server's error code through, so a bad coupon can be told apart", async () => {
        respond({ error: "That coupon has expired.", code: "COUPON_INVALID", reason: "EXPIRED" }, 400);
        expect(await createOrder(input, "tok")).toEqual({
            ok: false,
            error: "That coupon has expired.",
            shortages: undefined,
            code: "COUPON_INVALID"
        });
    });
});