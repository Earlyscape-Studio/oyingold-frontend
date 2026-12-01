"use client";

import { DownloadPdfButton } from "@/components/app/DownloadPdfButton";
import { formatNairaExact } from "@/lib/format";
import { formatReceiptDate, type ReceiptData, type ReceiptStatus } from "@/lib/receipt";

const BADGE: Record<ReceiptStatus, { label: string; className: string }> = {
    PAID: { label: "Paid", className: "bg-green-100 text-green-800" },
    FAILED: { label: "Not paid", className: "bg-red-100 text-red-800" },
    PAY_ON_DELIVERY: { label: "Pay on delivery", className: "bg-blue-100 text-blue-900" }
};

function Meta({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium text-blue-950 break-words">{value}</dd>
        </div>
    );
}

function Line({
    label,
    value,
    strong
}: {
    label: string;
    value: string;
    strong?: boolean;
}) {
    return (
        <div className="flex items-center justify-between text-sm">
            <span className={strong ? "font-medium text-blue-950" : "text-muted-foreground"}>{label}</span>
            <span className={strong ? "text-base font-semibold text-blue-950" : "text-blue-950"}>{value}</span>
        </div>
    );
}

// The receipt as shown on screen. The PDF is drawn from the same data (lib/receipt-pdf.ts).
export function ReceiptView({ data }: { data: ReceiptData }) {
    const badge = BADGE[data.status];

    return (
        <article className="mx-auto w-full max-w-lg rounded-lg border p-6 text-left" aria-label={data.title}>
            <header className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-lg font-semibold text-blue-950">Oyingold Retail</p>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{data.title}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
                    {badge.label}
                </span>
            </header>

            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-5">
                <Meta label="Order" value={data.orderReference} />
                <Meta label="Order date" value={formatReceiptDate(data.orderDate)} />
                <Meta label="Payment method" value={data.paymentMethod} />
                {data.paymentReference && <Meta label="Payment reference" value={data.paymentReference} />}
                {data.paidAt && <Meta label="Paid on" value={formatReceiptDate(data.paidAt)} />}
            </dl>

            {(data.customer.name || data.deliveryLines.length > 0) && (
                <div className="mt-5 border-t pt-5 text-sm">
                    <p className="text-xs text-muted-foreground">Deliver to</p>
                    {data.customer.name && <p className="font-medium text-blue-950">{data.customer.name}</p>}
                    {data.customer.phone && <p className="text-blue-950">{data.customer.phone}</p>}
                    {data.deliveryLines.map((line) => (
                        <p key={line} className="text-blue-950">
                            {line}
                        </p>
                    ))}
                </div>
            )}

            <ul className="mt-5 divide-y border-y">
                {data.items.map((item, index) => (
                    <li key={`${item.name}-${index}`} className="flex items-start justify-between gap-3 py-3 text-sm">
                        <div className="min-w-0">
                            <p className="font-medium text-blue-950">{item.name}</p>
                            <p className="text-xs text-muted-foreground">
                                {item.quantity} x {formatNairaExact(item.unitPrice)} · {item.detail}
                            </p>
                        </div>
                        <span className="shrink-0 text-blue-950">{formatNairaExact(item.lineTotal)}</span>
                    </li>
                ))}
            </ul>

            <div className="mt-4 space-y-2">
                <Line label="Sub-total" value={formatNairaExact(data.subtotal)} />
                <Line label="Shipping" value={formatNairaExact(data.shippingFee)} />
                {data.paymentFee > 0 && (
                    <Line label="Card processing fee" value={formatNairaExact(data.paymentFee)} />
                )}
                {data.discount > 0 && <Line label={data.discountLabel} value={`-${formatNairaExact(data.discount)}`} />}
                <div className="border-t pt-3">
                    <Line
                        label={data.status === "PAID" ? "Total paid" : "Total"}
                        value={formatNairaExact(data.total)}
                        strong
                    />
                </div>
            </div>

            {data.status === "FAILED" && (
                <p className="mt-4 text-xs text-muted-foreground">
                    This payment did not go through. No payment was taken for this order.
                </p>
            )}
            {data.status === "PAY_ON_DELIVERY" && (
                <p className="mt-4 text-xs text-muted-foreground">
                    Payment is due on delivery. Please have {formatNairaExact(data.total)} ready.
                </p>
            )}

            <div className="mt-6 flex justify-end">
                <DownloadPdfButton
                    label="Download PDF"
                    onDownload={async () => {
                        const { downloadReceiptPdf } = await import("@/lib/receipt-pdf");
                        await downloadReceiptPdf(data);
                    }}
                />
            </div>
        </article>
    );
}