
import { describe, it, expect, vi, beforeEach } from "vitest";

// Card payments are off unless the environment turns them on; these tests are about the "on" case.
vi.hoisted(() => {
    process.env.NEXT_PUBLIC_CARD_PAYMENTS_ENABLED = "true";
});

import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = vi.fn();
const refreshCart = vi.fn(async () => {});

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push, replace: vi.fn() })
}));

vi.mock("sonner", () => ({
    toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() }
}));

vi.mock("@/lib/auth-context", () => ({
    useAuth: () => ({
        session: { access_token: "tok" },
        user: {
            fullName: "Ada Nwosu",
            email: "ada@example.com",
            phone: "+234 812 3456 789"
        },
        loading: false,
        isLoggedIn: true,
        setAuthMenuOpen: vi.fn()
    })
}));

// Held still between renders, like the real cart context.
const cartFixture = vi.hoisted(() => ({
    id: "c1",
    items: [
        {
            id: "ci1",
            quantity: 1,
            pricingType: "carton",
            productVariant: {
                cartonPrice: "21000",
                piecePrice: "2000",
                product: {
                    name: "Indomie Instant Noodles",
                    images: [] as string[]
                }
            }
        }
    ]
}));

vi.mock("@/lib/cart-context", () => ({
    useCart: () => ({
        cart: cartFixture,
        loading: false,
        error: null,
        refreshCart
    })
}));

vi.mock("@/lib/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/api")>()),
    getMyAddresses: vi.fn(async () => [
        {
            id: "a1",
            fullName: "Ada Nwosu",
            phone: "+234 812 3456 789",
            street: "25 City Drive",
            city: "Victoria Island",
            state: "Lagos",
            lga: "Eti-Osa",
            country: "Nigeria",
            isDefault: true,
            isLastUsed: true
        }
    ])
}));

vi.mock("@/lib/checkout-api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/checkout-api")>()),
    getCheckoutQuote: vi.fn(),
    createOrder: vi.fn()
}));

vi.mock("@/lib/payment-flow", () => ({
    startCardPayment: vi.fn()
}));

import { CheckoutClient } from "@/components/app/checkout/CheckoutClient";
import { getMyAddresses } from "@/lib/api";
import { createOrder, getCheckoutQuote } from "@/lib/checkout-api";
import { startCardPayment } from "@/lib/payment-flow";
import { toast } from "sonner";

const totals = (overrides = {}) => ({
    subtotal: 21000,
    shippingFee: 1500,
    paymentFee: 0,
    discount: 0,
    total: 22500,
    ...overrides
});

const placedOrder = {
    id: "o1",
    reference: "OG-000042"
};

const noDiscount = {
    source: null,
    couponCode: null,
    label: null,
    amount: 0,
    couponError: null
} as const;

function mockQuotes() {
    vi.mocked(getCheckoutQuote).mockResolvedValue({
        ok: true,
        quotes: {
            COD: totals(),
            CARD: totals({ paymentFee: 450, total: 22950 })
        },
        discounts: {
            COD: noDiscount,
            CARD: noDiscount
        }
    });
}

async function renderReadyForm() {
    mockQuotes();

    render(<CheckoutClient />);

    // The form starts empty. Use saved details to fill it.
    await waitFor(() => {
        fireEvent.click(
            screen.getByRole("button", { name: /use my saved details/i })
        );
        expect(screen.getByDisplayValue("25 City Drive")).toBeTruthy();
    });

    // Wait for the totals to load.
    await waitFor(() =>
        expect(
            (screen.getByRole("button", {
                name: /place order/i
            }) as HTMLButtonElement).disabled
        ).toBe(false)
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
});

// --------------------------------------------------
// Starting state
// --------------------------------------------------

describe("CheckoutClient: starting state", () => {
    it("starts with empty fields, even for a customer with saved details", async () => {
        mockQuotes();
        render(<CheckoutClient />);

        await waitFor(() => expect(getMyAddresses).toHaveBeenCalled());

        expect(
            (screen.getByPlaceholderText("First name") as HTMLInputElement).value
        ).toBe("");

        expect(screen.queryByDisplayValue("25 City Drive")).toBeNull();
        expect(screen.queryByDisplayValue("ada@example.com")).toBeNull();
    });

    it("prices no shipping until the delivery state and local government are chosen", async () => {
        mockQuotes();
        render(<CheckoutClient />);

        await waitFor(() => expect(getMyAddresses).toHaveBeenCalled());

        expect(getCheckoutQuote).not.toHaveBeenCalled();

        expect(
            screen.getByText(
                /Shipping is calculated once you choose your state and local government/i
            )
        ).toBeTruthy();

        expect(screen.queryByText("Total")).toBeNull();

        expect(
            (screen.getByRole("button", {
                name: /place order/i
            }) as HTMLButtonElement).disabled
        ).toBe(true);
    });

    it("fills the form on request, and only then asks for a shipping quote", async () => {
        await renderReadyForm();

        expect(
            (screen.getByPlaceholderText("First name") as HTMLInputElement).value
        ).toBe("Ada");

        expect(screen.getByDisplayValue("ada@example.com")).toBeTruthy();

        expect(getCheckoutQuote).toHaveBeenCalledWith(
            "Lagos",
            "tok",
            undefined
        );

        expect(screen.getByText("Shipping")).toBeTruthy();

        expect(
            screen.queryByText(/calculated once you choose/i)
        ).toBeNull();
    });
});

// --------------------------------------------------
// Card payments
// --------------------------------------------------

describe("CheckoutClient: card payments", () => {
    it("defaults to card when card payments are on, and shows the card fee in the total", async () => {
        await renderReadyForm();

        const card = screen.getByRole("radio", {
            name: /debit\/credit card/i
        }) as HTMLInputElement;

        expect(card.checked).toBe(true);
        expect(screen.getByText("Card processing fee")).toBeTruthy();
        expect(screen.getByText("₦22,950")).toBeTruthy();
    });

    it("creates the order as an inline card order, then hands over to payment, leaving the cart alone", async () => {
        await renderReadyForm();

        vi.mocked(createOrder).mockResolvedValueOnce({
            ok: true,
            order: placedOrder as never,
            payment: {
                reference: "OG42-ABC",
                amount: 22950,
                checkoutMode: "INLINE"
            }
        });

        vi.mocked(startCardPayment).mockResolvedValueOnce({ ok: true });

        fireEvent.click(
            screen.getByRole("button", { name: /place order/i })
        );

        await waitFor(() => expect(startCardPayment).toHaveBeenCalled());

        const [payload, token] = vi.mocked(createOrder).mock.calls[0];

        expect(token).toBe("tok");

        expect(payload).toMatchObject({
            paymentMethod: "CARD",
            checkoutMode: "INLINE",
            contact: { email: "ada@example.com" },
            shippingAddress: {
                state: "Lagos",
                lga: "Eti-Osa",
                street: "25 City Drive",
                country: "Nigeria"
            }
        });

        const args = vi.mocked(startCardPayment).mock.calls[0][0];

        expect(args).toMatchObject({
            reference: "OG42-ABC",
            orderId: "o1",
            accessToken: "tok"
        });

        // The cart stays until payment is confirmed.
        expect(push).not.toHaveBeenCalled();
        expect(refreshCart).not.toHaveBeenCalled();

        args.onFinished("OG42-ABC");

        expect(push).toHaveBeenCalledWith(
            "/checkout/complete?reference=OG42-ABC"
        );
    });

    it("sends the customer to the result page to retry when the payment can't be started", async () => {
        await renderReadyForm();

        vi.mocked(createOrder).mockResolvedValueOnce({
            ok: true,
            order: placedOrder as never,
            payment: {
                reference: "OG42-ABC",
                amount: 22950,
                checkoutMode: "INLINE"
            }
        });

        vi.mocked(startCardPayment).mockResolvedValueOnce({
            ok: false,
            error: "We couldn't start your payment. Please try again."
        });

        fireEvent.click(
            screen.getByRole("button", { name: /place order/i })
        );

        await waitFor(() =>
            expect(push).toHaveBeenCalledWith(
                "/checkout/complete?reference=OG42-ABC"
            )
        );
    });

    it("keeps the customer on the page when the order itself is refused", async () => {
        await renderReadyForm();

        vi.mocked(createOrder).mockResolvedValueOnce({
            ok: false,
            error: "Some items don't have enough stock",
            shortages: [
                { name: "Indomie", requested: 12, available: 5 }
            ]
        });

        fireEvent.click(
            screen.getByRole("button", { name: /place order/i })
        );

        await waitFor(() => expect(refreshCart).toHaveBeenCalled());

        expect(startCardPayment).not.toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
    });
});

// --------------------------------------------------
// Cash on delivery
// --------------------------------------------------

describe("CheckoutClient: cash on delivery", () => {
    it("places a COD order without involving the payment popup", async () => {
        await renderReadyForm();

        vi.mocked(createOrder).mockResolvedValueOnce({
            ok: true,
            order: placedOrder as never
        });

        fireEvent.click(
            screen.getByRole("radio", { name: /cash on delivery/i })
        );

        fireEvent.click(
            screen.getByRole("button", { name: /place order/i })
        );

        await waitFor(() =>
            expect(push).toHaveBeenCalledWith(
                "/checkout/complete?order=o1"
            )
        );

        expect(
            vi.mocked(createOrder).mock.calls[0][0]
        ).toMatchObject({ paymentMethod: "COD" });

        expect(
            vi.mocked(createOrder).mock.calls[0][0]
        ).not.toHaveProperty("checkoutMode");

        expect(startCardPayment).not.toHaveBeenCalled();
    });
});

// --------------------------------------------------
// Discounts and coupons
// --------------------------------------------------

describe("CheckoutClient: discounts and coupons", () => {
    const couponInfo = {
        source: "coupon",
        couponCode: "SAVE10",
        label: "SAVE10",
        amount: 2100,
        couponError: null
    } as const;

    function mockQuotesWith(discounts: Record<string, unknown>) {
        const discounted = totals({
            discount: 2100,
            total: 20400
        });

        vi.mocked(getCheckoutQuote).mockResolvedValue({
            ok: true,
            quotes: {
                COD: discounted,
                CARD: {
                    ...discounted,
                    paymentFee: 408,
                    total: 20808
                }
            },
            discounts: {
                COD: discounts,
                CARD: discounts
            } as never
        });
    }

    async function renderWithQuotes() {
        render(<CheckoutClient />);

        await waitFor(() => {
            fireEvent.click(
                screen.getByRole("button", {
                    name: /use my saved details/i
                })
            );

            expect(screen.getByDisplayValue("25 City Drive")).toBeTruthy();
        });

        await waitFor(() =>
            expect(
                (screen.getByRole("button", {
                    name: /place order/i
                }) as HTMLButtonElement).disabled
            ).toBe(false)
        );
    }

    it("asks for the quote with the saved coupon and names it on the discount line", async () => {
        window.sessionStorage.setItem("oyingold:coupon", "SAVE10");

        mockQuotesWith(couponInfo);

        await renderWithQuotes();

        expect(getCheckoutQuote).toHaveBeenCalledWith(
            "Lagos",
            "tok",
            "SAVE10"
        );

        expect(screen.getByText("Discount (SAVE10)")).toBeTruthy();
        expect(screen.getByText(/-₦2,100/)).toBeTruthy();

        expect(screen.getByText(/Coupon/).textContent).toContain("SAVE10");
    });

    it("names the automatic first-order discount without a coupon", async () => {
        mockQuotesWith({
            source: "first_order",
            couponCode: null,
            label: "First order discount",
            amount: 2100,
            couponError: null
        });

        await renderWithQuotes();

        expect(screen.getByText("First order discount")).toBeTruthy();
    });

    it("sends the applied coupon with the order and forgets it once the order is placed", async () => {
        window.sessionStorage.setItem("oyingold:coupon", "SAVE10");

        mockQuotesWith(couponInfo);

        await renderWithQuotes();

        vi.mocked(createOrder).mockResolvedValueOnce({
            ok: true,
            order: placedOrder as never
        });

        fireEvent.click(
            screen.getByRole("radio", { name: /cash on delivery/i })
        );

        fireEvent.click(
            screen.getByRole("button", { name: /place order/i })
        );

        await waitFor(() =>
            expect(push).toHaveBeenCalledWith(
                "/checkout/complete?order=o1"
            )
        );

        expect(
            vi.mocked(createOrder).mock.calls[0][0]
        ).toMatchObject({ couponCode: "SAVE10" });

        expect(window.sessionStorage.getItem("oyingold:coupon")).toBeNull();
    });

    it("sends no couponCode when none is applied", async () => {
        await renderReadyForm();

        vi.mocked(createOrder).mockResolvedValueOnce({
            ok: true,
            order: placedOrder as never
        });

        fireEvent.click(
            screen.getByRole("radio", { name: /cash on delivery/i })
        );

        fireEvent.click(
            screen.getByRole("button", { name: /place order/i })
        );

        await waitFor(() => expect(createOrder).toHaveBeenCalled());

        expect(
            vi.mocked(createOrder).mock.calls[0][0]
        ).not.toHaveProperty("couponCode");
    });

    it("drops the coupon and explains when the server refuses the order because of it", async () => {
        window.sessionStorage.setItem("oyingold:coupon", "SAVE10");

        mockQuotesWith(couponInfo);

        await renderWithQuotes();

        vi.mocked(createOrder).mockResolvedValueOnce({
            ok: false,
            error: "That coupon has expired.",
            code: "COUPON_INVALID"
        });

        fireEvent.click(
            screen.getByRole("radio", { name: /cash on delivery/i })
        );

        fireEvent.click(
            screen.getByRole("button", { name: /place order/i })
        );

        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith(
                "That coupon has expired."
            )
        );

        expect(window.sessionStorage.getItem("oyingold:coupon")).toBeNull();
        expect(push).not.toHaveBeenCalled();

        // The form is usable again, and totals are requested again without the coupon.
        await waitFor(() =>
            expect(
                (screen.getByRole("button", {
                    name: /place order/i
                }) as HTMLButtonElement).disabled
            ).toBe(false)
        );
    });

    it("drops a saved coupon that the quote says no longer works", async () => {
        window.sessionStorage.setItem("oyingold:coupon", "OLD10");

        mockQuotesWith({
            ...noDiscount,
            couponError: {
                reason: "EXPIRED",
                message: "That coupon has expired."
            }
        });

        await renderWithQuotes();

        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith(
                "That coupon has expired."
            )
        );

        expect(window.sessionStorage.getItem("oyingold:coupon")).toBeNull();
    });
});
