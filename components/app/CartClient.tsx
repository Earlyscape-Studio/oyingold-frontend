"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Image01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CouponBox } from "@/components/app/CouponBox";
import {
    Table,
    TableHeader,
    TableBody,
    TableRow,
    TableHead,
    TableCell,
} from "@/components/ui/table";
import { formatNaira } from "@/lib/format";
import { getCartItemUnitPrice, getCartTotal, type CartItem } from "@/lib/api";
import { useCart } from "@/lib/cart-context";
import {useAuth} from "@/lib/auth-context";
import { checkCoupon, getCheckoutQuote, type DiscountInfo } from "@/lib/checkout-api";
import { BIGGER_DISCOUNT_NOTICE, discountRowLabel, useCoupon } from "@/lib/coupon";






export function CartClient() {
    const { cart, loading, isLoggedIn, error, updateItemQuantity, removeItem, refreshCart } = useCart();
    const {session, setAuthMenuOpen} = useAuth();
    const accessToken = session?.access_token;

    const [localQuantities, setLocalQuantities] = useState<Record<string, number>>({});
    const [updating, setUpdating] = useState(false);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const { code: couponCode, ready: couponReady, setCode: applyCode, clear: clearCoupon } = useCoupon();
    const [couponBusy, setCouponBusy] = useState(false);
    const [couponError, setCouponError] = useState<string | null>(null);
    const [couponNotice, setCouponNotice] = useState<string | null>(null);
    // What the server says the cart is worth off: the typed coupon or the automatic first-order discount.
    const [discount, setDiscount] = useState<DiscountInfo | null>(null);

    // useEffect(() => {
    //     if (!cart) return;
    //     setLocalQuantities((prev) => {
    //         const next = {...prev};
    //         for(const item of cart.items){
    //             if(!(item.id in next)){
    //                 next[item.id] = item.quantity;
    //             }
    //         }

    //         for (const id of Object.keys(next)){
    //             if(!cart.items.some((item) => item.id === id)){
    //                 delete next[id];
    //             }
    //         }

    //         return next;
    //     })
    // }, [cart]);


    const subtotal = useMemo(() => getCartTotal(cart), [cart])
    const hasItems = !!cart && cart.items.length > 0;

    // The discount is priced by the server, never worked out here. It is asked again whenever
    // the cart or the applied code changes. Shipping isn't known yet, so only the discount is used.
    useEffect(() => {
        if (!couponReady || !accessToken || !hasItems) {
            setDiscount(null);
            return;
        }

        let cancelled = false;

        getCheckoutQuote("", accessToken, couponCode ?? undefined).then((result) => {
            if (cancelled) return;
            if (!result.ok) {
                setDiscount(null);
                return;
            }

            const info = result.discounts.COD;

            // The saved code stopped working (expired, used up, ...): drop it and say why.
            if (couponCode && info.couponError) {
                toast.error(info.couponError.message);
                clearCoupon();
                return;
            }

            setDiscount(info);
        });

        return () => {
            cancelled = true;
        };
    }, [couponReady, accessToken, hasItems, cart, couponCode, clearCoupon]);

    const discountAmount = discount?.amount ?? 0;
    const biggerDiscountNotice =
        couponCode && discount && discount.source !== "coupon" ? BIGGER_DISCOUNT_NOTICE : null;


    async function handleRemove(itemId: string) {
        setRemovingId(itemId);

        const result = await removeItem(itemId);

        setRemovingId(null);

        if (!result.ok) {
            toast.error(result.error);
            return;
        }


        setLocalQuantities((prev) => {
            if (!(itemId in prev)) return prev;
            const next = { ...prev };
            delete next[itemId];
            return next;
        });
    }


    async function handleUpdateCart() {
        if (!cart) return;

        const changed = cart.items.filter(
            (item) => localQuantities[item.id] !== undefined && localQuantities[item.id] !== item.quantity
        );

        if (changed.length === 0) return;


        setUpdating(true);

        for (const item of changed) {
            const result = await updateItemQuantity(item.id, localQuantities[item.id]);

            if (!result.ok) {
                toast.error(result.error);
            }
        }
        setUpdating(false);
        toast.success("Cart Updated!")
    }


    async function handleApplyCoupon(input: string) {
        if (!accessToken) return;

        setCouponBusy(true);
        setCouponError(null);
        setCouponNotice(null);

        const result = await checkCoupon(input, accessToken);

        setCouponBusy(false);

        if (!result.ok) {
            setCouponError(result.error);
            return;
        }

        if (result.outcome === "not_needed") {
            setCouponNotice(BIGGER_DISCOUNT_NOTICE);
            return;
        }

        applyCode(result.code);
        toast.success("Coupon applied");
    }

    function handleRemoveCoupon() {
        clearCoupon();
        setCouponError(null);
        setCouponNotice(null);
    }

    if (loading) {
        //TODO: find a way to replace this with skeleton instead
        return <p className="py-16 text-center text-sm text-muted-foreground">Loading your cart…</p>;
    }


    if (!isLoggedIn) {
        return (
            <div className="rounded-lg border py-16 text-center">
                <p className="text-sm text-muted-foreground">
                    Please log in to view your cart.
                </p>
                <Button asChild className="mt-4" onClick={() => setAuthMenuOpen(true)}>
                    <Link href="/login">Log in</Link>
                </Button>
            </div>
        )
    }



    if (error) {
        return (
            <div className="rounded-lg border py-16 text-center">
                <p className="text-sm text-destructive">{error}</p>
                <Button variant="outline" className="mt-4" onClick={() => refreshCart()}>
                    Try again
                </Button>
            </div>
        )
    }


    if (!cart || cart.items.length === 0) {
        return (
            <div className="rounded-lg border py-16 text-center">
                <p className="text-sm text-muted-foreground">Your cart is empty.</p>
                <Button asChild className="mt-4">
                    <Link href="/products">Return To Shop</Link>
                </Button>
            </div>
        )
    }

    return (
        <div>
            <div className="rounded-lg border">
                <Table className="min-w-[640px]">
                    <TableHeader>
                        <TableRow>
                            <TableHead className="px-4 py-4 font-semibold text-blue-950">Product</TableHead>
                            <TableHead className="px-4 py-4 font-semibold text-blue-950">Price</TableHead>
                            <TableHead className="px-4 py-4 font-semibold text-blue-950">Quantity</TableHead>
                            <TableHead className="px-4 py-4 font-semibold text-blue-950">Subtotal</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {cart.items.map((item) => (
                            <CartRow
                                key={item.id}
                                item={item}
                                quantity={localQuantities[item.id] ?? item.quantity}
                                removing={removingId === item.id}
                                onQuantityChange={(qty) =>
                                    setLocalQuantities((prev) => ({ ...prev, [item.id]: qty }))
                                }
                                onRemove={() => handleRemove(item.id)}
                            />
                        ))}
                    </TableBody>
                </Table>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <Button asChild variant="outline">
                    <Link href="/products">Return To Shop</Link>
                </Button>
                <Button onClick={handleUpdateCart} disabled={updating}>
                    {updating ? "Updating…" : "Update Cart"}
                </Button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
                <CouponBox
                    appliedCode={couponCode}
                    busy={couponBusy}
                    error={couponError}
                    notice={biggerDiscountNotice ?? couponNotice}
                    onApply={handleApplyCoupon}
                    onRemove={handleRemoveCoupon}
                />

                <div className="rounded-lg border p-6">
                    <h2 className="text-lg font-bold text-blue-950">Cart Total</h2>
                    <div className="mt-4 space-y-3 text-sm">
                        <div className="flex items-center justify-between border-b pb-3">
                            <span>Subtotal:</span>
                            <span>{formatNaira(subtotal)}</span>
                        </div>
                        {discountAmount > 0 && (
                            <div className="flex items-center justify-between border-b pb-3 text-green-700">
                                <span>{discountRowLabel(discount)}:</span>
                                <span>-{formatNaira(discountAmount)}</span>
                            </div>
                        )}
                        <div className="flex items-center justify-between border-b pb-3">
                            <span>Shipping:</span>
                            <span className="text-muted-foreground">Calculated at checkout</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span>Estimated total:</span>
                            <span className="font-semibold">{formatNaira(Math.max(0, subtotal - discountAmount))}</span>
                        </div>
                    </div>
                    <Button
                        asChild
                        className="mt-6 w-full bg-red-600 text-white hover:bg-red-700"
                    >
                        <Link href="/checkout">Proceed to checkout</Link>
                    </Button>
                </div>
            </div>
        </div>
    );
}



function CartRow({
    item,
    quantity,
    removing,
    onQuantityChange,
    onRemove
}: {
    item: CartItem;
    quantity: number;
    removing: boolean;
    onQuantityChange: (qty: number) => void;
    onRemove: () => void;
}) {
    const unitPrice = getCartItemUnitPrice(item);

    const image = item.productVariant.product.images[0];

    return (
        <TableRow>
            <TableCell className="px-4 py-4 whitespace-normal">
                <div className="flex items-center gap-3">
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md border bg-muted">
                        <button
                            type="button"
                            aria-label="Remove item"
                            onClick={onRemove}
                            disabled={removing}
                            className="absolute -left-1.5 -top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white disabled:opacity-50"
                        >
                            <HugeiconsIcon icon={Cancel01Icon} size={12} />
                        </button>
                        {image ? (
                            <Image
                                src={image}
                                alt={item.productVariant.product.name}
                                fill
                                className="object-contain p-1"
                                sizes="64px"
                            />
                        ) : (
                            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                                <HugeiconsIcon icon={Image01Icon} size={20} />
                            </div>
                        )}
                    </div>
                    <div>
                        <Link
                            href={`/products/${item.productVariant.product.id}`}
                            className="font-medium text-blue-950 hover:underline"
                        >
                            {item.productVariant.product.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                            {item.productVariant.unitLabel} · {item.pricingType}
                        </p>
                    </div>
                </div>
            </TableCell>
            <TableCell className="px-4 py-4">{formatNaira(unitPrice)}</TableCell>
            <TableCell className="px-4 py-4">
                <Input
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => onQuantityChange(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 rounded-md"
                />
            </TableCell>
            <TableCell className="px-4 py-4 font-medium">{formatNaira(unitPrice * quantity)}</TableCell>
        </TableRow>
    );
}