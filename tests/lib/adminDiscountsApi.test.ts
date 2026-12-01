import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    createCoupon,
    deleteCoupon,
    getFirstOrderDiscount,
    listCoupons,
    saveFirstOrderDiscount,
    updateCoupon
} from "@/lib/admin-discounts-api";

const fetchMock = vi.fn();

function respond(body: unknown, status = 200) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const payload = {
    code: "SAVE10",
    description: null,
    type: "PERCENT" as const,
    value: 10,
    maxDiscount: null,
    minSubtotal: null,
    startsAt: null,
    expiresAt: null,
    usageLimit: null,
    perUserLimit: 1,
    firstOrderOnly: false,
    isActive: true
};

describe("coupon calls", () => {
    it("lists coupons with the admin's token", async () => {
        respond([{ id: "c1" }]);

        const result = await listCoupons("tok");

        const [url, init] = fetchMock.mock.calls[0];
        expect(new URL(url).pathname).toBe("/admin/coupons");
        expect(init.method).toBe("GET");
        expect(init.headers.Authorization).toBe("Bearer tok");
        expect(result).toEqual({ ok: true, data: [{ id: "c1" }] });
    });

    it("creates a coupon with a JSON body", async () => {
        respond({ id: "c1" }, 201);

        await createCoupon(payload, "tok");

        const [url, init] = fetchMock.mock.calls[0];
        expect(new URL(url).pathname).toBe("/admin/coupons");
        expect(init.method).toBe("POST");
        expect(init.headers["Content-Type"]).toBe("application/json");
        expect(JSON.parse(init.body)).toEqual(payload);
    });

    it("edits and deletes a coupon by id", async () => {
        respond({ id: "c1" });
        await updateCoupon("c 1", { isActive: false }, "tok");
        const [editUrl, editInit] = fetchMock.mock.calls[0];
        expect(new URL(editUrl).pathname).toBe("/admin/coupons/c%201");
        expect(editInit.method).toBe("PATCH");
        expect(JSON.parse(editInit.body)).toEqual({ isActive: false });

        respond({ success: true });
        await deleteCoupon("c1", "tok");
        const [deleteUrl, deleteInit] = fetchMock.mock.calls[1];
        expect(new URL(deleteUrl).pathname).toBe("/admin/coupons/c1");
        expect(deleteInit.method).toBe("DELETE");
        expect(deleteInit.body).toBeUndefined();
    });

    it("passes the server's message through, so the admin sees why", async () => {
        respond({ error: "A coupon with this code already exists" }, 409);
        expect(await createCoupon(payload, "tok")).toEqual({
            ok: false,
            error: "A coupon with this code already exists"
        });
    });

    it("falls back to a plain message when the server says nothing useful", async () => {
        fetchMock.mockResolvedValueOnce(new Response("oops", { status: 500 }));
        expect(await listCoupons("tok")).toEqual({ ok: false, error: "Couldn't load coupons." });
    });

    it("reports a network failure instead of throwing", async () => {
        fetchMock.mockRejectedValueOnce(new Error("offline"));
        const result = await listCoupons("tok");
        expect(result.ok).toBe(false);
        expect((result as { error: string }).error).toMatch(/couldn't reach the server/i);
    });
});

describe("first-order discount calls", () => {
    it("reads the setting", async () => {
        respond({ enabled: false, type: "PERCENT", value: 10, maxDiscount: null, minSubtotal: null, updatedAt: null });

        const result = await getFirstOrderDiscount("tok");

        expect(new URL(fetchMock.mock.calls[0][0]).pathname).toBe("/admin/settings/first-order-discount");
        expect(result).toMatchObject({ ok: true, data: { enabled: false, value: 10 } });
    });

    it("saves the whole setting with PUT", async () => {
        const body = { enabled: true, type: "PERCENT" as const, value: 15, maxDiscount: 3000, minSubtotal: null };
        respond({ ...body, updatedAt: "2026-12-01T10:00:00.000Z" });

        await saveFirstOrderDiscount(body, "tok");

        const [, init] = fetchMock.mock.calls[0];
        expect(init.method).toBe("PUT");
        expect(JSON.parse(init.body)).toEqual(body);
    });
});