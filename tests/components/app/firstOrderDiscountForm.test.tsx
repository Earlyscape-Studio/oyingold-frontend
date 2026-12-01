import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("next/link", () => ({
    default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>
}));
vi.mock("@/lib/supabase-client", () => ({
    supabase: {
        auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "tok" } } })) }
    }
}));
vi.mock("@/lib/admin-discounts-api", () => ({
    getFirstOrderDiscount: vi.fn(),
    saveFirstOrderDiscount: vi.fn()
}));

import { FirstOrderDiscountForm } from "@/components/app/admin/FirstOrderDiscountForm";
import { getFirstOrderDiscount, saveFirstOrderDiscount } from "@/lib/admin-discounts-api";

const saved = {
    enabled: true,
    type: "PERCENT" as const,
    value: 10,
    maxDiscount: 3000,
    minSubtotal: null,
    updatedAt: "2026-12-01T12:00:00.000Z"
};

async function renderLoaded(settings = saved) {
    vi.mocked(getFirstOrderDiscount).mockResolvedValue({ ok: true, data: settings });
    render(<FirstOrderDiscountForm />);
    await screen.findByLabelText("Percent off");
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe("FirstOrderDiscountForm", () => {
    it("loads what is saved and says when it was last saved", async () => {
        await renderLoaded();

        expect((screen.getByLabelText("Percent off") as HTMLInputElement).value).toBe("10");
        expect((screen.getByLabelText(/Most it can take off/) as HTMLInputElement).value).toBe("3000");
        expect((screen.getByLabelText(/Give new customers a discount/) as HTMLInputElement).checked).toBe(true);
        expect(screen.getByText("Last saved 1 Dec 2026")).toBeTruthy();
    });

    it("explains in a sentence what new customers would get, and updates as the admin types", async () => {
        await renderLoaded();
        expect(screen.getByTestId("first-order-preview").textContent).toBe(
            "New customers get 10% off, up to ₦3,000 their first order."
        );

        fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "15" } });
        fireEvent.change(screen.getByLabelText("Minimum spend (₦)"), { target: { value: "10000" } });

        expect(screen.getByTestId("first-order-preview").textContent).toBe(
            "New customers get 15% off, up to ₦3,000 their first order on orders of ₦10,000 or more."
        );
    });

    it("saves the whole setting so the client can raise or lower it later", async () => {
        await renderLoaded();
        vi.mocked(saveFirstOrderDiscount).mockResolvedValueOnce({
            ok: true,
            data: { ...saved, value: 15, updatedAt: "2026-12-02T12:00:00.000Z" }
        });

        fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "15" } });
        fireEvent.click(screen.getByRole("button", { name: "Save settings" }));

        await waitFor(() =>
            expect(saveFirstOrderDiscount).toHaveBeenCalledWith(
                { enabled: true, type: "PERCENT", value: 15, maxDiscount: 3000, minSubtotal: null },
                "tok"
            )
        );
        expect((await screen.findByRole("status")).textContent).toMatch(/Saved/);
        expect(screen.getByText("Last saved 2 Dec 2026")).toBeTruthy();
    });

    it("can switch the discount off and keeps the amount for later", async () => {
        await renderLoaded();
        vi.mocked(saveFirstOrderDiscount).mockResolvedValueOnce({ ok: true, data: { ...saved, enabled: false } });

        fireEvent.click(screen.getByLabelText(/Give new customers a discount/));
        expect(screen.getByTestId("first-order-preview").textContent).toMatch(/^Switched off/);
        fireEvent.click(screen.getByRole("button", { name: "Save settings" }));

        await waitFor(() =>
            expect(saveFirstOrderDiscount).toHaveBeenCalledWith(
                expect.objectContaining({ enabled: false, value: 10 }),
                "tok"
            )
        );
    });

    it("switches to a fixed amount and sends no cap", async () => {
        await renderLoaded();
        vi.mocked(saveFirstOrderDiscount).mockResolvedValueOnce({
            ok: true,
            data: { ...saved, type: "FIXED", value: 1500, maxDiscount: null }
        });

        fireEvent.change(screen.getByLabelText("Type"), { target: { value: "FIXED" } });
        expect(screen.queryByLabelText(/Most it can take off/)).toBeNull();
        fireEvent.change(screen.getByLabelText("Amount off (₦)"), { target: { value: "1500" } });
        fireEvent.click(screen.getByRole("button", { name: "Save settings" }));

        await waitFor(() =>
            expect(saveFirstOrderDiscount).toHaveBeenCalledWith(
                { enabled: true, type: "FIXED", value: 1500, maxDiscount: null, minSubtotal: null },
                "tok"
            )
        );
    });

    it("refuses an impossible percentage without asking the server", async () => {
        await renderLoaded();

        fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "150" } });
        fireEvent.click(screen.getByRole("button", { name: "Save settings" }));

        expect((await screen.findByRole("alert")).textContent).toMatch(/more than 100/);
        expect(saveFirstOrderDiscount).not.toHaveBeenCalled();
        expect(screen.queryByTestId("first-order-preview")).toBeNull();
    });

    it("shows the server's message when saving fails", async () => {
        await renderLoaded();
        vi.mocked(saveFirstOrderDiscount).mockResolvedValueOnce({ ok: false, error: "Couldn't save the first-order discount." });

        fireEvent.click(screen.getByRole("button", { name: "Save settings" }));

        expect((await screen.findByRole("alert")).textContent).toBe("Couldn't save the first-order discount.");
        expect(screen.queryByRole("status")).toBeNull();
    });

    it("shows why the settings couldn't load, instead of an empty form", async () => {
        vi.mocked(getFirstOrderDiscount).mockResolvedValue({ ok: false, error: "Couldn't load the first-order discount." });
        render(<FirstOrderDiscountForm />);

        expect(await screen.findByText("Couldn't load the first-order discount.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Save settings" })).toBeNull();
    });
});