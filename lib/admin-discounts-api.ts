import type { AdminCoupon, CouponPayload, FirstOrderDiscountPayload, FirstOrderDiscountSettings } from "@/lib/admin-discounts";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function call<T>(
    path: string,
    accessToken: string,
    fallbackError: string,
    init: { method?: string; body?: unknown } = {}
): Promise<ApiResult<T>> {
    let res: Response;
    try {
        res = await fetch(`${API_URL}${path}`, {
            method: init.method ?? "GET",
            headers: {
                Authorization: `Bearer ${accessToken}`,
                ...(init.body !== undefined ? { "Content-Type": "application/json" } : {})
            },
            ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
            cache: "no-store"
        });
    } catch {
        return { ok: false, error: "Couldn't reach the server. Check your connection and try again." };
    }

    const data = await res.json().catch(() => null);

    if (!res.ok) return { ok: false, error: data?.error ?? fallbackError };

    return { ok: true, data: data as T };
}

export const listCoupons = (token: string) =>
    call<AdminCoupon[]>("/admin/coupons", token, "Couldn't load coupons.");

export const createCoupon = (input: CouponPayload, token: string) =>
    call<AdminCoupon>("/admin/coupons", token, "Couldn't create the coupon.", {
        method: "POST",
        body: input
    });

export const updateCoupon = (id: string, input: Partial<CouponPayload>, token: string) =>
    call<AdminCoupon>(`/admin/coupons/${encodeURIComponent(id)}`, token, "Couldn't update the coupon.", {
        method: "PATCH",
        body: input
    });

export const deleteCoupon = (id: string, token: string) =>
    call<{ success: true }>(`/admin/coupons/${encodeURIComponent(id)}`, token, "Couldn't delete the coupon.", {
        method: "DELETE"
    });

export const getFirstOrderDiscount = (token: string) =>
    call<FirstOrderDiscountSettings>(
        "/admin/settings/first-order-discount",
        token,
        "Couldn't load the first-order discount."
    );

export const saveFirstOrderDiscount = (input: FirstOrderDiscountPayload, token: string) =>
    call<FirstOrderDiscountSettings>(
        "/admin/settings/first-order-discount",
        token,
        "Couldn't save the first-order discount.",
        { method: "PUT", body: input }
    );