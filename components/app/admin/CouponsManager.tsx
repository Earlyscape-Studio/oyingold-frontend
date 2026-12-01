"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table";
import {
    createCoupon,
    deleteCoupon,
    listCoupons,
    updateCoupon
} from "@/lib/admin-discounts-api";
import {
    EMPTY_COUPON_FORM,
    STATUS_LABELS,
    STATUS_STYLES,
    couponToFormState,
    describeDiscount,
    describeRules,
    describeUsage,
    describeValidity,
    type AdminCoupon,
    type CouponPayload
} from "@/lib/admin-discounts";
import { CouponForm } from "./CouponForm";

async function getToken(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
}

type FormMode = null | { kind: "create" } | { kind: "edit"; coupon: AdminCoupon };

export function CouponsManager() {
    const [coupons, setCoupons] = useState<AdminCoupon[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [mode, setMode] = useState<FormMode>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [rowError, setRowError] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(async () => {
        const token = await getToken();
        if (!token) {
            setLoadError("Session expired.");
            return;
        }

        const result = await listCoupons(token);
        if (!result.ok) {
            setLoadError(result.error);
            return;
        }

        setLoadError(null);
        setCoupons(result.data);
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    function openForm(next: FormMode) {
        setFormError(null);
        setMode(next);
    }

    async function handleSubmit(payload: CouponPayload) {
        if (!mode) return;

        setSaving(true);
        setFormError(null);

        const token = await getToken();
        if (!token) {
            setFormError("Session expired.");
            setSaving(false);
            return;
        }

        const result =
            mode.kind === "create"
                ? await createCoupon(payload, token)
                : await updateCoupon(mode.coupon.id, payload, token);

        setSaving(false);

        if (!result.ok) {
            setFormError(result.error);
            return;
        }

        setMode(null);
        await load();
    }

    async function handleToggle(coupon: AdminCoupon) {
        setRowError(null);
        setBusyId(coupon.id);

        const token = await getToken();
        if (!token) {
            setRowError("Session expired.");
            setBusyId(null);
            return;
        }

        const result = await updateCoupon(coupon.id, { isActive: !coupon.isActive }, token);

        setBusyId(null);

        if (!result.ok) {
            setRowError(result.error);
            return;
        }

        await load();
    }

    async function handleDelete(coupon: AdminCoupon) {
        if (!window.confirm(`Delete coupon "${coupon.code}"?`)) return;

        setRowError(null);
        setBusyId(coupon.id);

        const token = await getToken();
        if (!token) {
            setRowError("Session expired.");
            setBusyId(null);
            return;
        }

        const result = await deleteCoupon(coupon.id, token);

        setBusyId(null);

        if (!result.ok) {
            setRowError(result.error);
            return;
        }

        await load();
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold">Coupons</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Codes customers type in the cart. A customer gets either a coupon or the{" "}
                        <Link href="/admin/first-order-discount" className="underline underline-offset-2">
                            first-order discount
                        </Link>
                        , whichever saves them more.
                    </p>
                </div>
                {!mode && <Button onClick={() => openForm({ kind: "create" })}>New coupon</Button>}
            </div>

            {mode && (
                <CouponForm
                    // A fresh form each time, so editing one coupon never shows another's values.
                    key={mode.kind === "edit" ? mode.coupon.id : "new"}
                    title={mode.kind === "create" ? "New coupon" : `Edit ${mode.coupon.code}`}
                    initial={mode.kind === "create" ? EMPTY_COUPON_FORM : couponToFormState(mode.coupon)}
                    submitLabel={mode.kind === "create" ? "Create coupon" : "Save changes"}
                    saving={saving}
                    serverError={formError}
                    onSubmit={handleSubmit}
                    onCancel={() => openForm(null)}
                />
            )}

            {loadError && (
                <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{loadError}</p>
            )}
            {rowError && (
                <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {rowError}
                </p>
            )}

            {coupons === null && !loadError ? (
                <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-12 w-full" />
                    ))}
                </div>
            ) : coupons && coupons.length === 0 ? (
                <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                    No coupons yet.
                </p>
            ) : (
                coupons && (
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Code</TableHead>
                                    <TableHead>Discount</TableHead>
                                    <TableHead>Rules</TableHead>
                                    <TableHead>Valid</TableHead>
                                    <TableHead>Used</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {coupons.map((coupon) => (
                                    <TableRow key={coupon.id}>
                                        <TableCell>
                                            <p className="font-mono font-semibold">{coupon.code}</p>
                                            {coupon.description && (
                                                <p className="text-xs text-muted-foreground">{coupon.description}</p>
                                            )}
                                        </TableCell>
                                        <TableCell>{describeDiscount(coupon)}</TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {describeRules(coupon).map((rule) => (
                                                <p key={rule}>{rule}</p>
                                            ))}
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {describeValidity(coupon)}
                                        </TableCell>
                                        <TableCell>{describeUsage(coupon)}</TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={STATUS_STYLES[coupon.status]}>
                                                {STATUS_LABELS[coupon.status]}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex justify-end gap-2">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => openForm({ kind: "edit", coupon })}
                                                >
                                                    Edit
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={busyId === coupon.id}
                                                    onClick={() => handleToggle(coupon)}
                                                >
                                                    {coupon.isActive ? "Switch off" : "Switch on"}
                                                </Button>
                                                <Button
                                                    variant="destructive"
                                                    size="sm"
                                                    disabled={busyId === coupon.id}
                                                    onClick={() => handleDelete(coupon)}
                                                >
                                                    Delete
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )
            )}
        </div>
    );
}