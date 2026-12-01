"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DiscountType } from "@/lib/admin-discounts";

// Small form pieces shared by the coupon form and the first-order discount form.

export function Field({
    id,
    label,
    hint,
    children,
    className
}: {
    id: string;
    label: string;
    hint?: string;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={`space-y-1.5 ${className ?? ""}`}>
            <Label htmlFor={id} className="text-xs text-muted-foreground">
                {label}
            </Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

export function CheckboxField({
    id,
    label,
    hint,
    checked,
    disabled,
    onChange
}: {
    id: string;
    label: string;
    hint?: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <div className="flex items-start gap-2.5">
            <input
                id={id}
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-brand-red"
            />
            <div className="space-y-0.5">
                <Label htmlFor={id} className="text-sm leading-snug">
                    {label}
                </Label>
                {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            </div>
        </div>
    );
}

// A plain <select>: two options don't need a popover, and it works well on a phone.
export function TypeSelect({
    id,
    value,
    onChange
}: {
    id: string;
    value: DiscountType;
    onChange: (value: DiscountType) => void;
}) {
    return (
        <select
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value as DiscountType)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
            <option value="PERCENT">Percentage (%)</option>
            <option value="FIXED">Fixed amount (₦)</option>
        </select>
    );
}

export function NumberInput(props: React.ComponentProps<typeof Input>) {
    return <Input type="number" inputMode="decimal" min={0} step="any" {...props} />;
}