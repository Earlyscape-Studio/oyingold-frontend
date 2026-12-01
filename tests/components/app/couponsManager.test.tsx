import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";

vi.mock("next/link", () => ({
    default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>
}));
vi.mock("@/lib/supabase-client", () => ({
    supabase: {
        auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "tok" } } })) }
    }
}));
vi.mock("@/lib/admin-discounts-api", () => ({
    listCoupons: vi.fn(),
    createCoupon: vi.fn(),
    updateCoupon: vi.fn(),
    deleteCoupon: vi.fn()
}));

import { CouponsManager } from "@/components/app/admin/CouponsManager";
import { createCoupon, deleteCoupon, listCoupons, updateCoupon } from "@/lib/admin-discounts-api";
import { supabase } from "@/lib/supabase-client";
import type { AdminCoupon } from "@/lib/admin-discounts";

function coupon(overrides: Partial<AdminCoupon> = {}): AdminCoupon {
    return {
        id: "c1",
        code: "SAVE10",
        description: "Launch offer",
        type: "PERCENT",
        value: 10,
        maxDiscount: 5000,
        minSubtotal: 10000,
        startsAt: null,
        expiresAt: null,
        usageLimit: 50,
        perUserLimit: 1,
        firstOrderOnly: false,
        isActive: true,
        createdAt: "2026-11-01T10:00:00.000Z",
        updatedAt: "2026-11-01T10:00:00.000Z",
        timesUsed: 3,
        status: "active",
        ...overrides
    };
}

const FIXED = coupon({
    id: "c2",
    code: "TWOK",
    description: null,
    type: "FIXED",
    value: 2000,
    maxDiscount: null,
    minSubtotal: null,
    usageLimit: null,
    isActive: false,
    status: "disabled",
    timesUsed: 0
});

function listReturns(list: AdminCoupon[]) {
    vi.mocked(listCoupons).mockResolvedValue({ ok: true, data: list });
}

async function renderLoaded(list: AdminCoupon[] = [coupon(), FIXED]) {
    listReturns(list);
    render(<CouponsManager />);
    await waitFor(() => expect(screen.queryByText("Coupons")).toBeTruthy());
    await waitFor(() => expect(listCoupons).toHaveBeenCalled());
}

function rowFor(code: string) {
    return screen.getByText(code).closest("tr") as HTMLElement;
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: "tok" } }
    } as never);
});

describe("CouponsManager: the list", () => {
    it("shows each coupon's discount, rules, usage and status", async () => {
        await renderLoaded();

        await waitFor(() => expect(screen.getByText("SAVE10")).toBeTruthy());
        const row = within(rowFor("SAVE10"));
        expect(row.getByText("Launch offer")).toBeTruthy();
        expect(row.getByText("10% off, up to ₦5,000")).toBeTruthy();
        expect(row.getByText("Min. spend ₦10,000")).toBeTruthy();
        expect(row.getByText("3 / 50")).toBeTruthy();
        expect(row.getByText("Active")).toBeTruthy();

        const fixed = within(rowFor("TWOK"));
        expect(fixed.getByText("₦2,000 off")).toBeTruthy();
        expect(fixed.getByText("Switched off")).toBeTruthy();
        expect(fixed.getByRole("button", { name: "Switch on" })).toBeTruthy();
    });

    it("says so when there are no coupons", async () => {
        await renderLoaded([]);
        await waitFor(() => expect(screen.getByText("No coupons yet.")).toBeTruthy());
    });

    it("shows why the list couldn't load", async () => {
        vi.mocked(listCoupons).mockResolvedValue({ ok: false, error: "Couldn't load coupons." });
        render(<CouponsManager />);
        await waitFor(() => expect(screen.getByText("Couldn't load coupons.")).toBeTruthy());
    });

    it("links to the first-order discount settings", async () => {
        await renderLoaded();
        expect(screen.getByRole("link", { name: "first-order discount" }).getAttribute("href")).toBe(
            "/admin/first-order-discount"
        );
    });
});

describe("CouponsManager: creating", () => {
    async function openCreateForm() {
        await renderLoaded([]);
        fireEvent.click(screen.getByRole("button", { name: "New coupon" }));
    }

    it("sends the new coupon, then closes the form and reloads the list", async () => {
        await openCreateForm();
        vi.mocked(createCoupon).mockResolvedValueOnce({ ok: true, data: coupon() });

        fireEvent.change(screen.getByLabelText("Code"), { target: { value: "welcome10" } });
        fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "10" } });
        fireEvent.click(screen.getByRole("button", { name: "Create coupon" }));

        await waitFor(() => expect(createCoupon).toHaveBeenCalled());
        expect(vi.mocked(createCoupon).mock.calls[0]).toEqual([
            expect.objectContaining({
                code: "WELCOME10",
                type: "PERCENT",
                value: 10,
                perUserLimit: 1,
                isActive: true,
                firstOrderOnly: false
            }),
            "tok"
        ]);
        await waitFor(() => expect(screen.queryByRole("button", { name: "Create coupon" })).toBeNull());
        expect(listCoupons).toHaveBeenCalledTimes(2);
    });

    it("catches an obvious slip before asking the server", async () => {
        await openCreateForm();

        fireEvent.change(screen.getByLabelText("Code"), { target: { value: "AB" } });
        fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "10" } });
        fireEvent.click(screen.getByRole("button", { name: "Create coupon" }));

        expect((await screen.findByRole("alert")).textContent).toMatch(/3 to 32 characters/);
        expect(createCoupon).not.toHaveBeenCalled();
    });

    it("shows the server's reason and keeps the form open, e.g. for a code that already exists", async () => {
        await openCreateForm();
        vi.mocked(createCoupon).mockResolvedValueOnce({
            ok: false,
            error: "A coupon with this code already exists"
        });

        fireEvent.change(screen.getByLabelText("Code"), { target: { value: "SAVE10" } });
        fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "10" } });
        fireEvent.click(screen.getByRole("button", { name: "Create coupon" }));

        expect((await screen.findByRole("alert")).textContent).toBe("A coupon with this code already exists");
        expect(screen.getByLabelText("Code")).toBeTruthy();
    });

    it("only offers a cap on the discount for a percentage", async () => {
        await openCreateForm();
        expect(screen.getByLabelText(/Most it can take off/)).toBeTruthy();

        fireEvent.change(screen.getByLabelText("Type"), { target: { value: "FIXED" } });

        expect(screen.queryByLabelText(/Most it can take off/)).toBeNull();
        expect(screen.getByLabelText("Amount off (₦)")).toBeTruthy();
    });

    it("sends null for unlimited uses per customer", async () => {
        await openCreateForm();
        vi.mocked(createCoupon).mockResolvedValueOnce({ ok: true, data: coupon() });

        fireEvent.change(screen.getByLabelText("Code"), { target: { value: "FREEFORALL" } });
        fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "5" } });
        fireEvent.click(screen.getByLabelText("Unlimited per customer"));
        fireEvent.click(screen.getByRole("button", { name: "Create coupon" }));

        await waitFor(() => expect(createCoupon).toHaveBeenCalled());
        expect(vi.mocked(createCoupon).mock.calls[0][0]).toMatchObject({ perUserLimit: null });
    });

    it("closes the form without saving on Cancel", async () => {
        await openCreateForm();
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(screen.queryByLabelText("Code")).toBeNull();
        expect(createCoupon).not.toHaveBeenCalled();
    });
});

describe("CouponsManager: editing", () => {
    it("opens the form filled in with that coupon and saves changes by id", async () => {
        await renderLoaded();
        await waitFor(() => expect(screen.getByText("SAVE10")).toBeTruthy());
        vi.mocked(updateCoupon).mockResolvedValueOnce({ ok: true, data: coupon({ value: 15 }) });

        fireEvent.click(within(rowFor("SAVE10")).getByRole("button", { name: "Edit" }));

        expect((screen.getByLabelText("Code") as HTMLInputElement).value).toBe("SAVE10");
        expect((screen.getByLabelText("Percent off") as HTMLInputElement).value).toBe("10");
        expect((screen.getByLabelText(/Most it can take off/) as HTMLInputElement).value).toBe("5000");

        fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "15" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

        await waitFor(() => expect(updateCoupon).toHaveBeenCalled());
        expect(vi.mocked(updateCoupon).mock.calls[0]).toEqual([
            "c1",
            expect.objectContaining({ code: "SAVE10", value: 15, maxDiscount: 5000, usageLimit: 50 }),
            "tok"
        ]);
    });

    it("never shows one coupon's values when switching to edit another", async () => {
        await renderLoaded();
        await waitFor(() => expect(screen.getByText("SAVE10")).toBeTruthy());

        fireEvent.click(within(rowFor("SAVE10")).getByRole("button", { name: "Edit" }));
        expect((screen.getByLabelText("Code") as HTMLInputElement).value).toBe("SAVE10");

        fireEvent.click(within(rowFor("TWOK")).getByRole("button", { name: "Edit" }));
        expect((screen.getByLabelText("Code") as HTMLInputElement).value).toBe("TWOK");
        expect((screen.getByLabelText("Amount off (₦)") as HTMLInputElement).value).toBe("2000");
    });
});

describe("CouponsManager: switching off and deleting", () => {
    it("switches a coupon off and on without deleting it", async () => {
        await renderLoaded();
        await waitFor(() => expect(screen.getByText("SAVE10")).toBeTruthy());
        vi.mocked(updateCoupon).mockResolvedValue({ ok: true, data: coupon() });

        fireEvent.click(within(rowFor("SAVE10")).getByRole("button", { name: "Switch off" }));
        await waitFor(() => expect(updateCoupon).toHaveBeenCalledWith("c1", { isActive: false }, "tok"));

        fireEvent.click(within(rowFor("TWOK")).getByRole("button", { name: "Switch on" }));
        await waitFor(() => expect(updateCoupon).toHaveBeenCalledWith("c2", { isActive: true }, "tok"));
    });

    it("deletes only after the admin confirms", async () => {
        await renderLoaded();
        await waitFor(() => expect(screen.getByText("TWOK")).toBeTruthy());
        vi.mocked(deleteCoupon).mockResolvedValue({ ok: true, data: { success: true } });
        const confirm = vi.spyOn(window, "confirm");

        confirm.mockReturnValueOnce(false);
        fireEvent.click(within(rowFor("TWOK")).getByRole("button", { name: "Delete" }));
        expect(deleteCoupon).not.toHaveBeenCalled();

        confirm.mockReturnValueOnce(true);
        fireEvent.click(within(rowFor("TWOK")).getByRole("button", { name: "Delete" }));
        await waitFor(() => expect(deleteCoupon).toHaveBeenCalledWith("c2", "tok"));
        await waitFor(() => expect(listCoupons).toHaveBeenCalledTimes(2));
    });

    it("explains why a used coupon can't be deleted", async () => {
        await renderLoaded();
        await waitFor(() => expect(screen.getByText("SAVE10")).toBeTruthy());
        vi.spyOn(window, "confirm").mockReturnValue(true);
        vi.mocked(deleteCoupon).mockResolvedValue({
            ok: false,
            error: "This coupon has been used on orders. Switch it off instead of deleting it."
        });

        fireEvent.click(within(rowFor("SAVE10")).getByRole("button", { name: "Delete" }));

        expect((await screen.findByRole("alert")).textContent).toMatch(/Switch it off instead of deleting it/);
        // the coupon is still listed
        expect(screen.getByText("SAVE10")).toBeTruthy();
    });
});