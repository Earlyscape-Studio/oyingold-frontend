import { formatNaira, formatOrderDate } from "@/lib/format";

// Types, form handling and wording for the admin coupon and first-order-discount screens.
// All plain functions, so the forms stay thin and the rules are easy to test.

export type DiscountType = "PERCENT" | "FIXED";
export type CouponStatus = "active" | "scheduled" | "expired" | "disabled" | "used_up";

// A coupon as GET /admin/coupons returns it.
export type AdminCoupon = {
    id: string;
    code: string;
    description: string | null;
    type: DiscountType;
    value: number;
    maxDiscount: number | null;
    minSubtotal: number | null;
    startsAt: string | null;
    expiresAt: string | null;
    usageLimit: number | null;
    perUserLimit: number | null;
    firstOrderOnly: boolean;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
    timesUsed: number;
    status: CouponStatus;
};

// What the create and edit calls send.
export type CouponPayload = {
    code: string;
    description: string | null;
    type: DiscountType;
    value: number;
    maxDiscount: number | null;
    minSubtotal: number | null;
    startsAt: string | null;
    expiresAt: string | null;
    usageLimit: number | null;
    perUserLimit: number | null;
    firstOrderOnly: boolean;
    isActive: boolean;
};

export type FirstOrderDiscountSettings = {
    enabled: boolean;
    type: DiscountType;
    value: number;
    maxDiscount: number | null;
    minSubtotal: number | null;
    updatedAt: string | null;
};

export type FirstOrderDiscountPayload = Omit<FirstOrderDiscountSettings, "updatedAt">;

export type Built<T> = { ok: true; payload: T } | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Dates. Admins type times in Lagos time (UTC+1, no daylight saving), the same time the rest
// of the app shows, so a coupon "expires 31 Dec 23:59" means the same moment wherever the
// admin's laptop is set to.
// ---------------------------------------------------------------------------

const LAGOS_OFFSET_MS = 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, "0");

/** An ISO time as the value of a <input type="datetime-local">, in Lagos time. */
export function toDatetimeLocal(iso: string | null): string {
    if (!iso) return "";
    const date = new Date(new Date(iso).getTime() + LAGOS_OFFSET_MS);
    if (Number.isNaN(date.getTime())) return "";
    return (
        `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}` +
        `T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`
    );
}

/** The reverse: a datetime-local value (Lagos time) as an ISO time. Blank gives null; nonsense gives "invalid". */
export function fromDatetimeLocal(value: string): string | null | "invalid" {
    const trimmed = value.trim();
    if (!trimmed) return null;
    // The browser sends "YYYY-MM-DDTHH:mm"; seconds are optional.
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    const time = new Date(`${withSeconds}Z`).getTime();
    if (Number.isNaN(time)) return "invalid";
    return new Date(time - LAGOS_OFFSET_MS).toISOString();
}

// ---------------------------------------------------------------------------
// Coupon form
// ---------------------------------------------------------------------------

// Everything is a string while it's being typed.
export type CouponFormState = {
    code: string;
    description: string;
    type: DiscountType;
    value: string;
    maxDiscount: string;
    minSubtotal: string;
    startsAt: string;
    expiresAt: string;
    usageLimit: string;
    perUserLimit: string;
    unlimitedPerUser: boolean;
    firstOrderOnly: boolean;
    isActive: boolean;
};

export const EMPTY_COUPON_FORM: CouponFormState = {
    code: "",
    description: "",
    type: "PERCENT",
    value: "",
    maxDiscount: "",
    minSubtotal: "",
    startsAt: "",
    expiresAt: "",
    usageLimit: "",
    perUserLimit: "1",
    unlimitedPerUser: false,
    firstOrderOnly: false,
    isActive: true
};

const numberText = (n: number | null) => (n == null ? "" : String(n));

export function couponToFormState(c: AdminCoupon): CouponFormState {
    return {
        code: c.code,
        description: c.description ?? "",
        type: c.type,
        value: String(c.value),
        maxDiscount: numberText(c.maxDiscount),
        minSubtotal: numberText(c.minSubtotal),
        startsAt: toDatetimeLocal(c.startsAt),
        expiresAt: toDatetimeLocal(c.expiresAt),
        usageLimit: numberText(c.usageLimit),
        perUserLimit: c.perUserLimit == null ? "1" : String(c.perUserLimit),
        unlimitedPerUser: c.perUserLimit == null,
        firstOrderOnly: c.firstOrderOnly,
        isActive: c.isActive
    };
}

// A blank box is "no value"; anything else must be a number.
function optionalNumber(text: string, name: string): { value: number | null } | { error: string } {
    const trimmed = text.trim();
    if (!trimmed) return { value: null };
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return { error: `${name} must be a number.` };
    return { value: n };
}

/**
 * Turns the form into what the server expects. The server checks everything again; this
 * catches the common slips first so the admin gets an instant message.
 */
export function buildCouponPayload(form: CouponFormState): Built<CouponPayload> {
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code)) {
        return { ok: false, error: "The code must be 3 to 32 characters: letters, numbers, dashes or underscores." };
    }

    const value = optionalNumber(form.value, "The discount");
    if ("error" in value) return { ok: false, error: value.error };
    if (value.value == null || value.value <= 0) {
        return { ok: false, error: "Enter how much the coupon takes off." };
    }
    if (form.type === "PERCENT" && value.value > 100) {
        return { ok: false, error: "A percentage can't be more than 100." };
    }

    const max = optionalNumber(form.maxDiscount, "The maximum discount");
    if ("error" in max) return { ok: false, error: max.error };
    if (max.value != null && max.value <= 0) {
        return { ok: false, error: "The maximum discount must be more than 0." };
    }

    const min = optionalNumber(form.minSubtotal, "The minimum spend");
    if ("error" in min) return { ok: false, error: min.error };
    if (min.value != null && min.value < 0) {
        return { ok: false, error: "The minimum spend can't be negative." };
    }

    const startsAt = fromDatetimeLocal(form.startsAt);
    if (startsAt === "invalid") return { ok: false, error: "The start time isn't a valid date." };
    const expiresAt = fromDatetimeLocal(form.expiresAt);
    if (expiresAt === "invalid") return { ok: false, error: "The expiry time isn't a valid date." };
    if (startsAt && expiresAt && new Date(expiresAt) <= new Date(startsAt)) {
        return { ok: false, error: "The expiry must be after the start." };
    }

    const usage = optionalNumber(form.usageLimit, "The total usage limit");
    if ("error" in usage) return { ok: false, error: usage.error };
    if (usage.value != null && (!Number.isInteger(usage.value) || usage.value < 1)) {
        return { ok: false, error: "The total usage limit must be a whole number, 1 or more." };
    }

    let perUserLimit: number | null = null;
    if (!form.unlimitedPerUser) {
        const perUser = optionalNumber(form.perUserLimit, "The limit per customer");
        if ("error" in perUser) return { ok: false, error: perUser.error };
        if (perUser.value == null || !Number.isInteger(perUser.value) || perUser.value < 1) {
            return { ok: false, error: "The limit per customer must be a whole number, 1 or more." };
        }
        perUserLimit = perUser.value;
    }

    return {
        ok: true,
        payload: {
            code,
            description: form.description.trim() || null,
            type: form.type,
            value: value.value,
            maxDiscount: form.type === "PERCENT" ? max.value : null,
            minSubtotal: min.value,
            startsAt,
            expiresAt,
            usageLimit: usage.value,
            perUserLimit,
            firstOrderOnly: form.firstOrderOnly,
            isActive: form.isActive
        }
    };
}

// ---------------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------------

// "10% off, up to ₦5,000" or "₦2,000 off"
export function describeDiscount(rule: {
    type: DiscountType;
    value: number;
    maxDiscount: number | null;
}): string {
    if (rule.type === "FIXED") return `${formatNaira(rule.value)} off`;
    const base = `${rule.value}% off`;
    return rule.maxDiscount ? `${base}, up to ${formatNaira(rule.maxDiscount)}` : base;
}

// The conditions on a coupon, one short phrase each.
export function describeRules(c: Pick<AdminCoupon, "minSubtotal" | "firstOrderOnly" | "perUserLimit">): string[] {
    const rules: string[] = [];
    if (c.minSubtotal) rules.push(`Min. spend ${formatNaira(c.minSubtotal)}`);
    if (c.firstOrderOnly) rules.push("First order only");
    rules.push(c.perUserLimit == null ? "Unlimited per customer" : `${c.perUserLimit} per customer`);
    return rules;
}

export function describeValidity(c: Pick<AdminCoupon, "startsAt" | "expiresAt">): string {
    if (c.startsAt && c.expiresAt) return `${formatOrderDate(c.startsAt)} to ${formatOrderDate(c.expiresAt)}`;
    if (c.startsAt) return `From ${formatOrderDate(c.startsAt)}`;
    if (c.expiresAt) return `Until ${formatOrderDate(c.expiresAt)}`;
    return "No expiry";
}

export const STATUS_LABELS: Record<CouponStatus, string> = {
    active: "Active",
    scheduled: "Scheduled",
    expired: "Expired",
    disabled: "Switched off",
    used_up: "Used up"
};

export const STATUS_STYLES: Record<CouponStatus, string> = {
    active: "bg-green-100 text-green-800",
    scheduled: "bg-blue-100 text-blue-800",
    expired: "bg-muted text-muted-foreground",
    disabled: "bg-muted text-muted-foreground",
    used_up: "bg-amber-100 text-amber-800"
};

// "3 / 50" when there's a limit, "3" when there isn't.
export function describeUsage(c: Pick<AdminCoupon, "timesUsed" | "usageLimit">): string {
    return c.usageLimit == null ? String(c.timesUsed) : `${c.timesUsed} / ${c.usageLimit}`;
}

// ---------------------------------------------------------------------------
// First-order discount form
// ---------------------------------------------------------------------------

export type FirstOrderFormState = {
    enabled: boolean;
    type: DiscountType;
    value: string;
    maxDiscount: string;
    minSubtotal: string;
};

export function settingsToFormState(s: FirstOrderDiscountSettings): FirstOrderFormState {
    return {
        enabled: s.enabled,
        type: s.type,
        value: String(s.value),
        maxDiscount: numberText(s.maxDiscount),
        minSubtotal: numberText(s.minSubtotal)
    };
}

export function buildFirstOrderPayload(form: FirstOrderFormState): Built<FirstOrderDiscountPayload> {
    const value = optionalNumber(form.value, "The discount");
    if ("error" in value) return { ok: false, error: value.error };
    if (value.value == null || value.value <= 0) {
        return { ok: false, error: "Enter how much the discount takes off." };
    }
    if (form.type === "PERCENT" && value.value > 100) {
        return { ok: false, error: "A percentage can't be more than 100." };
    }

    const max = optionalNumber(form.maxDiscount, "The maximum discount");
    if ("error" in max) return { ok: false, error: max.error };
    if (max.value != null && max.value <= 0) {
        return { ok: false, error: "The maximum discount must be more than 0." };
    }

    const min = optionalNumber(form.minSubtotal, "The minimum spend");
    if ("error" in min) return { ok: false, error: min.error };
    if (min.value != null && min.value < 0) {
        return { ok: false, error: "The minimum spend can't be negative." };
    }

    return {
        ok: true,
        payload: {
            enabled: form.enabled,
            type: form.type,
            value: value.value,
            maxDiscount: form.type === "PERCENT" ? max.value : null,
            minSubtotal: min.value
        }
    };
}

/** What new customers would get, in a sentence, for the preview under the form. */
export function describeFirstOrderDiscount(p: FirstOrderDiscountPayload): string {
    const what = describeDiscount(p);
    const min = p.minSubtotal ? ` on orders of ${formatNaira(p.minSubtotal)} or more` : "";
    return p.enabled
        ? `New customers get ${what} their first order${min}.`
        : `Switched off. New customers get no automatic discount (it would be ${what}${min}).`;
}