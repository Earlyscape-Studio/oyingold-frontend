import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CouponBox } from "@/components/app/CouponBox";

function setup(props: Partial<React.ComponentProps<typeof CouponBox>> = {}) {
    const onApply = vi.fn();
    const onRemove = vi.fn();
    render(
        <CouponBox
            appliedCode={null}
            busy={false}
            error={null}
            onApply={onApply}
            onRemove={onRemove}
            {...props}
        />
    );
    return { onApply, onRemove };
}

describe("CouponBox: entering a code", () => {
    it("applies what was typed when the button is pressed", () => {
        const { onApply } = setup();

        fireEvent.change(screen.getByLabelText("Coupon code"), { target: { value: " save10 " } });
        fireEvent.click(screen.getByRole("button", { name: /apply coupon/i }));

        expect(onApply).toHaveBeenCalledWith("save10");
    });

    it("keeps the button off until something is typed", () => {
        setup();
        expect((screen.getByRole("button", { name: /apply coupon/i }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("applies on Enter without submitting the surrounding order form", () => {
        const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
        const onApply = vi.fn();
        render(
            <form onSubmit={onSubmit}>
                <CouponBox appliedCode={null} busy={false} error={null} onApply={onApply} onRemove={vi.fn()} />
                <button type="submit">Place order</button>
            </form>
        );

        const input = screen.getByLabelText("Coupon code");
        fireEvent.change(input, { target: { value: "SAVE10" } });
        fireEvent.keyDown(input, { key: "Enter" });

        expect(onApply).toHaveBeenCalledWith("SAVE10");
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("does not submit the surrounding form when the apply button is pressed", () => {
        const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
        render(
            <form onSubmit={onSubmit}>
                <CouponBox appliedCode={null} busy={false} error={null} onApply={vi.fn()} onRemove={vi.fn()} />
            </form>
        );

        fireEvent.change(screen.getByLabelText("Coupon code"), { target: { value: "SAVE10" } });
        fireEvent.click(screen.getByRole("button", { name: /apply coupon/i }));

        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("shows why a code didn't work", () => {
        setup({ error: "That coupon has expired." });
        expect(screen.getByRole("alert").textContent).toBe("That coupon has expired.");
    });

    it("locks the field while a code is being checked", () => {
        setup({ busy: true });
        expect((screen.getByLabelText("Coupon code") as HTMLInputElement).disabled).toBe(true);
        expect(screen.getByRole("button", { name: /checking/i })).toBeTruthy();
    });

    it("shows a gentle notice when the code is fine but not needed", () => {
        setup({ notice: "A bigger discount is already applied." });
        expect(screen.getByText("A bigger discount is already applied.")).toBeTruthy();
    });
});

describe("CouponBox: with a code applied", () => {
    it("shows the code and lets the customer remove it", () => {
        const { onRemove } = setup({ appliedCode: "SAVE10" });

        expect(screen.getByText("SAVE10")).toBeTruthy();
        expect(screen.queryByLabelText("Coupon code")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: /remove/i }));
        expect(onRemove).toHaveBeenCalled();
    });

    it("explains when a bigger discount already applies", () => {
        setup({ appliedCode: "SAVE10", notice: "A bigger discount is already applied." });
        expect(screen.getByText("A bigger discount is already applied.")).toBeTruthy();
    });
});