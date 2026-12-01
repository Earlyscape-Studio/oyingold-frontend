import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = vi.fn();
const replace = vi.fn();
const refreshCart = vi.fn(async () => {});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/auth-context", () => ({
    useAuth: () => ({
        session: { access_token: "tok" },
        loading: false,
        isLoggedIn: true,
        setAuthMenuOpen: vi.fn()
    })
}));
vi.mock("@/lib/cart-context", () => ({ useCart: () => ({ refreshCart }) }));
vi.mock("@/lib/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/api")>()),
    getMyOrder: vi.fn()
}));
vi.mock("@/lib/checkout-api", () => ({ verifyPayment: vi.fn(), createPaymentAttempt: vi.fn() }));
vi.mock("@/lib/payment-flow", () => ({ startCardPayment: vi.fn() }));
vi.mock("@/lib/receipt-pdf", () => ({
    downloadReceiptPdf: vi.fn(async () => {}),
    downloadDeliverySlipPdf: vi.fn(async () => {})
}));

import { DeliverySlipButton } from "@/components/app/admin/DeliverySlipButton";
import { OrderConfirmationClient } from "@/components/app/checkout/OrderConfirmationClient";
import { PaymentResultClient } from "@/components/app/checkout/PaymentResultClient";
import { ReceiptView } from "@/components/app/receipt/ReceiptView";
import { getMyOrder } from "@/lib/api";
import { verifyPayment } from "@/lib/checkout-api";
import { buildReceiptData } from "@/lib/receipt";
import { downloadDeliverySlipPdf, downloadReceiptPdf } from "@/lib/receipt-pdf";
import { adminOrder, customerOrder } from "../../fixtures/receipt-orders";

const payment = {
    reference: "OG42-ABC",
    amount: 22950,
    status: "PAID" as const,
    channel: "card",
    paidAt: "2026-11-20T10:15:00.000Z"
};

beforeEach(() => {
    vi.clearAllMocks();
});

describe("ReceiptView", () => {
    it("shows a paid receipt with the items, the breakdown and the payment reference", () => {
        render(<ReceiptView data={buildReceiptData(customerOrder(), { status: "PAID", payment })} />);

        expect(screen.getByText("Paid")).toBeTruthy();
        expect(screen.getByText("OG-000042")).toBeTruthy();
        expect(screen.getByText("OG42-ABC")).toBeTruthy();
        expect(screen.getByText("Indomie Instant Noodles")).toBeTruthy();
        expect(screen.getByText("Card processing fee")).toBeTruthy();
        expect(screen.getByText("Total paid")).toBeTruthy();
        expect(screen.getByText("₦22,950")).toBeTruthy();
        expect(screen.getByText("Victoria Island, Eti-Osa")).toBeTruthy();
    });

    it("names the coupon on the discount line", () => {
        const order = customerOrder({ discount: 2100, couponCode: "SAVE10", total: 20850 });
        render(<ReceiptView data={buildReceiptData(order, { status: "PAID", payment })} />);

        expect(screen.getByText("Discount (SAVE10)")).toBeTruthy();
        expect(screen.getByText("-₦2,100")).toBeTruthy();
    });

    it("names the automatic first-order discount", () => {
        const order = customerOrder({ discount: 2100, firstOrderDiscount: true, total: 20850 });
        render(<ReceiptView data={buildReceiptData(order, { status: "PAID", payment })} />);

        expect(screen.getByText("First order discount")).toBeTruthy();
    });

    it("shows no discount line when there is no discount", () => {
        render(<ReceiptView data={buildReceiptData(customerOrder(), { status: "PAID", payment })} />);

        expect(screen.queryByText(/discount/i)).toBeNull();
    });

    it("says plainly that a failed payment was not taken", () => {
        render(<ReceiptView data={buildReceiptData(customerOrder(), { status: "FAILED", payment })} />);

        expect(screen.getByText("Not paid")).toBeTruthy();
        expect(screen.queryByText("Total paid")).toBeNull();
        expect(screen.getByText(/no payment was taken/i)).toBeTruthy();
    });

    it("shows what is due on delivery for a cash on delivery order", () => {
        render(
            <ReceiptView
                data={buildReceiptData(customerOrder({ paymentMethod: "COD" }), {
                    status: "PAY_ON_DELIVERY"
                })}
            />
        );

        expect(screen.getByText("Pay on delivery")).toBeTruthy();
        expect(screen.getByText(/payment is due on delivery/i)).toBeTruthy();
    });

    it("downloads the PDF for the receipt on screen", async () => {
        const data = buildReceiptData(customerOrder(), { status: "PAID", payment });
        render(<ReceiptView data={data} />);

        fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));

        await waitFor(() => expect(downloadReceiptPdf).toHaveBeenCalledWith(data));
    });
});

describe("payment result page", () => {
    it("shows the receipt under a confirmed payment", async () => {
        vi.mocked(verifyPayment).mockResolvedValue({
            ok: true,
            result: {
                paymentStatus: "PAID",
                order: { id: "o1", reference: "OG-000042", status: "UNFULFILLED" },
                payment
            }
        });
        vi.mocked(getMyOrder).mockResolvedValue(customerOrder());

        render(<PaymentResultClient reference="OG42-ABC" />);

        await waitFor(() => expect(screen.getByText("Payment received. Thank you!")).toBeTruthy());
        await waitFor(() => expect(screen.getByLabelText("Payment receipt")).toBeTruthy());
        expect(getMyOrder).toHaveBeenCalledWith("o1", "tok");
        expect(screen.getByText("OG42-ABC")).toBeTruthy();
    });

    it("shows a failed attempt as a receipt too, keeping the retry option", async () => {
        vi.mocked(verifyPayment).mockResolvedValue({
            ok: true,
            result: {
                paymentStatus: "FAILED",
                order: { id: "o1", reference: "OG-000042", status: "PENDING_PAYMENT" },
                payment: { ...payment, status: "FAILED", paidAt: null }
            }
        });
        vi.mocked(getMyOrder).mockResolvedValue(customerOrder({ status: "PENDING_PAYMENT" }));

        render(<PaymentResultClient reference="OG42-ABC" />);

        await waitFor(() => expect(screen.getByLabelText("Payment attempt")).toBeTruthy());
        expect(screen.getByText("Not paid")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    });

    it("still confirms the payment when the receipt can't be loaded", async () => {
        vi.mocked(verifyPayment).mockResolvedValue({
            ok: true,
            result: {
                paymentStatus: "PAID",
                order: { id: "o1", reference: "OG-000042", status: "UNFULFILLED" },
                payment
            }
        });
        vi.mocked(getMyOrder).mockRejectedValue(new Error("down"));

        render(<PaymentResultClient reference="OG42-ABC" />);

        await waitFor(() => expect(screen.getByText("Payment received. Thank you!")).toBeTruthy());
        await waitFor(() => expect(getMyOrder).toHaveBeenCalled());
        expect(screen.queryByLabelText("Payment receipt")).toBeNull();
        expect(screen.queryByText(/loading your receipt/i)).toBeNull();
    });
});

describe("order confirmation (cash on delivery)", () => {
    it("thanks the customer and shows what is due on delivery", async () => {
        vi.mocked(getMyOrder).mockResolvedValue(customerOrder({ paymentMethod: "COD", total: 22500 }));

        render(<OrderConfirmationClient orderId="o1" />);

        expect(screen.getByText("Order placed. Thank you!")).toBeTruthy();
        await waitFor(() => expect(screen.getByLabelText("Order confirmation")).toBeTruthy());
        expect(screen.getByText("Pay on delivery")).toBeTruthy();
        expect(getMyOrder).toHaveBeenCalledWith("o1", "tok");
    });

    it("handles a link with no order", () => {
        render(<OrderConfirmationClient orderId={null} />);
        expect(screen.getByText(/couldn't find that order/i)).toBeTruthy();
        expect(getMyOrder).not.toHaveBeenCalled();
    });
});

describe("DeliverySlipButton", () => {
    it("creates the slip for the order, using the number customers see", async () => {
        render(<DeliverySlipButton order={adminOrder()} />);

        fireEvent.click(screen.getByRole("button", { name: "Download delivery slip" }));

        await waitFor(() => expect(downloadDeliverySlipPdf).toHaveBeenCalled());
        expect(downloadDeliverySlipPdf).toHaveBeenCalledWith(
            expect.objectContaining({
                orderReference: "OG-000042",
                recipientName: "Ada Nwosu",
                payment: { kind: "COLLECT", amount: 22500 }
            })
        );
    });
});