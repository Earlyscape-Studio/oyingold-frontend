import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/link", () => ({
    default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>
}));

vi.mock("@/lib/auth-context", () => ({
    useAuth: () => ({ session: { access_token: "tok" }, setAuthMenuOpen: vi.fn() })
}));

// Held still between renders, like the real cart context.
const cartFixture = vi.hoisted(() => ({
    id: "c1",
    items: [
        {
            id: "ci1",
            cartId: "c1",
            productVariantId: "v1",
            quantity: 1,
            pricingType: "carton",
            productVariant: {
                unitLabel: "Carton",
                cartonPrice: "21000",
                piecePrice: "2000",
                product: { id: "p1", name: "Indomie Instant Noodles", images: [] as string[] }
            }
        }
    ]
}));

vi.mock("@/lib/cart-context", () => ({
    useCart: () => ({
        cart: cartFixture,
        loading: false,
        isLoggedIn: true,
        error: null,
        updateItemQuantity: vi.fn(),
        removeItem: vi.fn(),
        refreshCart: vi.fn()
    })
}));

vi.mock("@/lib/checkout-api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/checkout-api")>()),
    getCheckoutQuote: vi.fn(),
    checkCoupon: vi.fn()
}));

import { CartClient } from "@/components/app/CartClient";
import { checkCoupon, getCheckoutQuote, NO_DISCOUNT } from "@/lib/checkout-api";
import { toast } from "sonner";

const totals = { subtotal: 21000, shippingFee: 0, paymentFee: 0, discount: 0, total: 21000 };

const couponInfo = {
    source: "coupon",
    couponCode: "SAVE10",
    label: "SAVE10",
    amount: 2100,
    couponError: null
} as const;

function quoteReturns(info: unknown) {
    vi.mocked(getCheckoutQuote).mockResolvedValue({
        ok: true,
        quotes: { COD: totals, CARD: totals },
        discounts: { COD: info, CARD: info } as never
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    quoteReturns(NO_DISCOUNT);
});

describe("CartClient: discounts", () => {
    it("shows no discount line when nothing applies, and the total is the subtotal", async () => {
        render(<CartClient />);
        await waitFor(() => expect(getCheckoutQuote).toHaveBeenCalled());

        expect(screen.queryByText(/^Discount/)).toBeNull();
        expect(screen.getByText("Estimated total:").nextSibling?.textContent).toContain("21,000");
    });

    it("shows the automatic first-order discount and takes it off the estimated total", async () => {
        quoteReturns({
            source: "first_order",
            couponCode: null,
            label: "First order discount",
            amount: 2100,
            couponError: null
        });

        render(<CartClient />);

        await waitFor(() => expect(screen.getByText("First order discount:")).toBeTruthy());
        expect(screen.getByText("Estimated total:").nextSibling?.textContent).toContain("18,900");
    });

    it("asks for the quote without a state, since shipping isn't known in the cart", async () => {
        render(<CartClient />);
        await waitFor(() => expect(getCheckoutQuote).toHaveBeenCalledWith("", "tok", undefined));
    });
});

describe("CartClient: applying a coupon", () => {
    function typeAndApply(code: string) {
        fireEvent.change(screen.getByLabelText("Coupon code"), { target: { value: code } });
        fireEvent.click(screen.getByRole("button", { name: /apply coupon/i }));
    }

    it("keeps a coupon that takes money off, shows it by code, and remembers it for checkout", async () => {
        vi.mocked(checkCoupon).mockResolvedValueOnce({
            ok: true,
            outcome: "applied",
            code: "save10",
            discount: couponInfo
        });
        quoteReturns(couponInfo);

        render(<CartClient />);
        typeAndApply("save10");

        await waitFor(() => expect(screen.getByText("Discount (SAVE10):")).toBeTruthy());
        expect(window.sessionStorage.getItem("oyingold:coupon")).toBe("SAVE10");
        expect(toast.success).toHaveBeenCalledWith("Coupon applied");
        expect(screen.getByText("Estimated total:").nextSibling?.textContent).toContain("18,900");
        // the next quote includes the applied code
        await waitFor(() => expect(getCheckoutQuote).toHaveBeenLastCalledWith("", "tok", "SAVE10"));
    });

    it("shows the reason and keeps nothing when the code can't be used", async () => {
        vi.mocked(checkCoupon).mockResolvedValueOnce({ ok: false, error: "That coupon has expired." });

        render(<CartClient />);
        typeAndApply("OLD10");

        await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("That coupon has expired."));
        expect(window.sessionStorage.getItem("oyingold:coupon")).toBeNull();
    });

    it("does not keep a code that a bigger discount makes pointless", async () => {
        vi.mocked(checkCoupon).mockResolvedValueOnce({
            ok: true,
            outcome: "not_needed",
            code: "SAVE5",
            discount: NO_DISCOUNT
        });

        render(<CartClient />);
        typeAndApply("SAVE5");

        await waitFor(() => expect(screen.getByText(/bigger discount is already applied/i)).toBeTruthy());
        expect(window.sessionStorage.getItem("oyingold:coupon")).toBeNull();
    });

    it("lets the customer remove an applied coupon", async () => {
        window.sessionStorage.setItem("oyingold:coupon", "SAVE10");
        quoteReturns(couponInfo);

        render(<CartClient />);
        await waitFor(() => expect(screen.getByText("Discount (SAVE10):")).toBeTruthy());

        quoteReturns(NO_DISCOUNT);
        // the cart rows have their own "Remove item" buttons, so match the coupon's exactly
        fireEvent.click(screen.getByRole("button", { name: /^remove$/i }));

        await waitFor(() => expect(screen.queryByText("Discount (SAVE10):")).toBeNull());
        expect(window.sessionStorage.getItem("oyingold:coupon")).toBeNull();
    });

    it("drops a saved coupon that has stopped working and says why", async () => {
        window.sessionStorage.setItem("oyingold:coupon", "OLD10");
        quoteReturns({
            ...NO_DISCOUNT,
            couponError: { reason: "EXPIRED", message: "That coupon has expired." }
        });

        render(<CartClient />);

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith("That coupon has expired."));
        expect(window.sessionStorage.getItem("oyingold:coupon")).toBeNull();
    });
});