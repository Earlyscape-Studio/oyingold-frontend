"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-client";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getFirstOrderDiscount, saveFirstOrderDiscount } from "@/lib/admin-discounts-api";
import {
    buildFirstOrderPayload,
    describeFirstOrderDiscount,
    settingsToFormState,
    type FirstOrderFormState
} from "@/lib/admin-discounts";
import { formatOrderDate } from "@/lib/format";
import { CheckboxField, Field, NumberInput, TypeSelect } from "./DiscountFields";

async function getToken(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
}

export function FirstOrderDiscountForm() {
    const [form, setForm] = useState<FirstOrderFormState | null>(null);
    const [updatedAt, setUpdatedAt] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            const token = await getToken();
            if (!token) {
                if (!cancelled) setLoadError("Session expired.");
                return;
            }

            const result = await getFirstOrderDiscount(token);
            if (cancelled) return;

            if (!result.ok) {
                setLoadError(result.error);
                return;
            }

            setForm(settingsToFormState(result.data));
            setUpdatedAt(result.data.updatedAt);
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    function set<K extends keyof FirstOrderFormState>(key: K, value: FirstOrderFormState[K]) {
        setSaved(false);
        setForm((f) => (f ? { ...f, [key]: value } : f));
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!form) return;

        const built = buildFirstOrderPayload(form);
        if (!built.ok) {
            setSaved(false);
            setError(built.error);
            return;
        }

        setError(null);
        setSaved(false);
        setSaving(true);

        const token = await getToken();
        if (!token) {
            setError("Session expired.");
            setSaving(false);
            return;
        }

        const result = await saveFirstOrderDiscount(built.payload, token);

        setSaving(false);

        if (!result.ok) {
            setError(result.error);
            return;
        }

        setForm(settingsToFormState(result.data));
        setUpdatedAt(result.data.updatedAt);
        setSaved(true);
    }

    const built = form ? buildFirstOrderPayload(form) : null;
    const percent = form?.type === "PERCENT";

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold">First-order discount</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    An automatic discount for customers placing their first order. They don&apos;t need to type
                    anything. Customers get this or a{" "}
                    <Link href="/admin/coupons" className="underline underline-offset-2">
                        coupon
                    </Link>
                    , whichever saves them more, never both.
                </p>
            </div>

            {loadError && (
                <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{loadError}</p>
            )}

            {!form && !loadError && (
                <div className="space-y-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-2/3" />
                </div>
            )}

            {form && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Settings</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                            <CheckboxField
                                id="first-order-enabled"
                                label="Give new customers a discount on their first order"
                                hint="Changes apply to orders placed from now on."
                                checked={form.enabled}
                                onChange={(v) => set("enabled", v)}
                            />

                            <div className="grid gap-4 sm:grid-cols-3">
                                <Field id="first-order-type" label="Type">
                                    <TypeSelect
                                        id="first-order-type"
                                        value={form.type}
                                        onChange={(v) => set("type", v)}
                                    />
                                </Field>
                                <Field
                                    id="first-order-value"
                                    label={percent ? "Percent off" : "Amount off (₦)"}
                                >
                                    <NumberInput
                                        id="first-order-value"
                                        value={form.value}
                                        onChange={(e) => set("value", e.target.value)}
                                    />
                                </Field>
                                {percent && (
                                    <Field id="first-order-max" label="Most it can take off (₦)" hint="Optional">
                                        <NumberInput
                                            id="first-order-max"
                                            value={form.maxDiscount}
                                            onChange={(e) => set("maxDiscount", e.target.value)}
                                            placeholder="No limit"
                                        />
                                    </Field>
                                )}
                            </div>

                            <Field
                                id="first-order-min"
                                label="Minimum spend (₦)"
                                hint="Optional. Counted before shipping."
                                className="sm:max-w-xs"
                            >
                                <NumberInput
                                    id="first-order-min"
                                    value={form.minSubtotal}
                                    onChange={(e) => set("minSubtotal", e.target.value)}
                                    placeholder="No minimum"
                                />
                            </Field>

                            {built?.ok && (
                                <p className="rounded-md bg-muted px-3 py-2 text-sm" data-testid="first-order-preview">
                                    {describeFirstOrderDiscount(built.payload)}
                                </p>
                            )}

                            {error && (
                                <p
                                    role="alert"
                                    className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
                                >
                                    {error}
                                </p>
                            )}
                            {saved && (
                                <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
                                    Saved. New orders use these settings.
                                </p>
                            )}

                            <div className="flex items-center gap-4">
                                <Button type="submit" disabled={saving}>
                                    {saving ? "Saving…" : "Save settings"}
                                </Button>
                                {updatedAt && (
                                    <span className="text-xs text-muted-foreground">
                                        Last saved {formatOrderDate(updatedAt)}
                                    </span>
                                )}
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}