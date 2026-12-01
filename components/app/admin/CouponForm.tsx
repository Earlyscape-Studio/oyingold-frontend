"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle
} from "@/components/ui/card";
import {
    buildCouponPayload,
    type CouponFormState,
    type CouponPayload
} from "@/lib/admin-discounts";
import { CheckboxField, Field, NumberInput, TypeSelect } from "./DiscountFields";

/**
 * Create or edit one coupon. It checks the obvious slips itself, hands the cleaned-up values
 * to onSubmit, and shows whatever error the parent got back from the server.
 */
export function CouponForm({
    title,
    initial,
    submitLabel,
    saving,
    serverError,
    onSubmit,
    onCancel
}: {
    title: string;
    initial: CouponFormState;
    submitLabel: string;
    saving: boolean;
    serverError: string | null;
    onSubmit: (payload: CouponPayload) => void;
    onCancel: () => void;
}) {
    const [form, setForm] = useState<CouponFormState>(initial);
    const [formError, setFormError] = useState<string | null>(null);

    function set<K extends keyof CouponFormState>(key: K, value: CouponFormState[K]) {
        setForm((f) => ({ ...f, [key]: value }));
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        const result = buildCouponPayload(form);
        if (!result.ok) {
            setFormError(result.error);
            return;
        }
        setFormError(null);
        onSubmit(result.payload);
    }

    const error = formError ?? serverError;
    const percent = form.type === "PERCENT";

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">{title}</CardTitle>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field id="coupon-code" label="Code" hint="What customers type, e.g. WELCOME10. Not case sensitive.">
                            <Input
                                id="coupon-code"
                                value={form.code}
                                onChange={(e) => set("code", e.target.value.toUpperCase())}
                                placeholder="WELCOME10"
                                autoComplete="off"
                                maxLength={32}
                            />
                        </Field>
                        <Field id="coupon-description" label="Note (only you see this)">
                            <Input
                                id="coupon-description"
                                value={form.description}
                                onChange={(e) => set("description", e.target.value)}
                                placeholder="Black Friday 2026"
                                maxLength={200}
                            />
                        </Field>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                        <Field id="coupon-type" label="Type">
                            <TypeSelect id="coupon-type" value={form.type} onChange={(v) => set("type", v)} />
                        </Field>
                        <Field id="coupon-value" label={percent ? "Percent off" : "Amount off (₦)"}>
                            <NumberInput
                                id="coupon-value"
                                value={form.value}
                                onChange={(e) => set("value", e.target.value)}
                                placeholder={percent ? "10" : "2000"}
                            />
                        </Field>
                        {percent && (
                            <Field id="coupon-max" label="Most it can take off (₦)" hint="Optional">
                                <NumberInput
                                    id="coupon-max"
                                    value={form.maxDiscount}
                                    onChange={(e) => set("maxDiscount", e.target.value)}
                                    placeholder="No limit"
                                />
                            </Field>
                        )}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                        <Field id="coupon-min" label="Minimum spend (₦)" hint="Optional. Counted before shipping.">
                            <NumberInput
                                id="coupon-min"
                                value={form.minSubtotal}
                                onChange={(e) => set("minSubtotal", e.target.value)}
                                placeholder="No minimum"
                            />
                        </Field>
                        <Field id="coupon-starts" label="Starts (Lagos time)" hint="Optional. Blank = now.">
                            <Input
                                id="coupon-starts"
                                type="datetime-local"
                                value={form.startsAt}
                                onChange={(e) => set("startsAt", e.target.value)}
                            />
                        </Field>
                        <Field id="coupon-expires" label="Expires (Lagos time)" hint="Optional. Blank = never.">
                            <Input
                                id="coupon-expires"
                                type="datetime-local"
                                value={form.expiresAt}
                                onChange={(e) => set("expiresAt", e.target.value)}
                            />
                        </Field>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                        <Field id="coupon-usage" label="Total uses allowed" hint="Optional. Blank = unlimited.">
                            <NumberInput
                                id="coupon-usage"
                                step={1}
                                value={form.usageLimit}
                                onChange={(e) => set("usageLimit", e.target.value)}
                                placeholder="Unlimited"
                            />
                        </Field>
                        <Field id="coupon-per-user" label="Uses per customer">
                            <NumberInput
                                id="coupon-per-user"
                                step={1}
                                value={form.perUserLimit}
                                disabled={form.unlimitedPerUser}
                                onChange={(e) => set("perUserLimit", e.target.value)}
                            />
                        </Field>
                        <div className="flex items-end pb-1.5">
                            <CheckboxField
                                id="coupon-unlimited-per-user"
                                label="Unlimited per customer"
                                checked={form.unlimitedPerUser}
                                onChange={(v) => set("unlimitedPerUser", v)}
                            />
                        </div>
                    </div>

                    <div className="space-y-3">
                        <CheckboxField
                            id="coupon-first-order"
                            label="First order only"
                            hint="Only customers who haven't ordered before can use it."
                            checked={form.firstOrderOnly}
                            onChange={(v) => set("firstOrderOnly", v)}
                        />
                        <CheckboxField
                            id="coupon-active"
                            label="Switched on"
                            hint="Turn this off to stop the coupon working without deleting it."
                            checked={form.isActive}
                            onChange={(v) => set("isActive", v)}
                        />
                    </div>

                    {error && (
                        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                            {error}
                        </p>
                    )}

                    <div className="flex gap-3">
                        <Button type="submit" disabled={saving}>
                            {saving ? "Saving…" : submitLabel}
                        </Button>
                        <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
                            Cancel
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    );
}