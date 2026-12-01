"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * The coupon field used in the cart and at checkout. It only shows state and reports what the
 * customer did; the parent decides what a code is worth. At checkout it sits inside the order
 * form, so Enter applies the code instead of placing the order, and its buttons never submit.
 */
export function CouponBox({
    appliedCode,
    busy,
    error,
    notice,
    onApply,
    onRemove,
    className
}: {
    // The code currently applied to the cart, or null.
    appliedCode: string | null;
    busy: boolean;
    // Why the last typed code didn't work.
    error: string | null;
    // A gentler message, e.g. the code is fine but a bigger discount already applies.
    notice?: string | null;
    onApply: (code: string) => void;
    onRemove: () => void;
    className?: string;
}) {
    const [input, setInput] = useState("");

    function apply() {
        const code = input.trim();
        if (!code || busy) return;
        onApply(code);
    }

    if (appliedCode) {
        return (
            <div className={className}>
                <div className="flex items-center justify-between gap-3 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm">
                    <span className="text-green-900">
                        Coupon <span className="font-semibold">{appliedCode}</span> applied
                    </span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-auto px-2 py-1 text-xs text-red-600 hover:text-red-700"
                        onClick={onRemove}
                    >
                        Remove
                    </Button>
                </div>
                {notice && <p className="mt-2 text-xs text-muted-foreground">{notice}</p>}
            </div>
        );
    }

    return (
        <div className={className}>
            <div className="flex gap-3">
                <Input
                    placeholder="Coupon Code"
                    value={input}
                    disabled={busy}
                    autoCapitalize="characters"
                    autoComplete="off"
                    aria-label="Coupon code"
                    aria-invalid={!!error}
                    aria-describedby={error ? "coupon-error" : undefined}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            apply();
                        }
                    }}
                    className="max-w-xs rounded-md"
                />
                <Button
                    type="button"
                    variant="destructive"
                    className="bg-red-600 text-white hover:bg-red-700"
                    disabled={busy || !input.trim()}
                    onClick={apply}
                >
                    {busy ? "Checking…" : "Apply Coupon"}
                </Button>
            </div>
            {error && (
                <p id="coupon-error" role="alert" className="mt-2 text-sm text-destructive">
                    {error}
                </p>
            )}
            {notice && !error && <p className="mt-2 text-xs text-muted-foreground">{notice}</p>}
        </div>
    );
}