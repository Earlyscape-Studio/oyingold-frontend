import type { jsPDF } from "jspdf";
import {
    deliverySlipFileName,
    receiptFileName,
    type DeliverySlipData,
    type ReceiptData
} from "@/lib/receipt";

// Builds the PDFs in the browser. jsPDF is loaded only when a download is clicked, so it
// never weighs on the pages themselves.
//
// The built-in PDF fonts have no naira sign, so amounts are written as "NGN 22,950.00".

const STORE_NAME = "Oyingold Retail";

const NAVY: [number, number, number] = [23, 37, 84];
const GREY: [number, number, number] = [107, 114, 128];
const LIGHT: [number, number, number] = [229, 231, 235];
const GREEN: [number, number, number] = [21, 128, 61];
const RED: [number, number, number] = [185, 28, 28];
const BLACK: [number, number, number] = [17, 24, 39];

function money(value: number): string {
    return `NGN ${value.toLocaleString("en-NG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function dateTime(iso: string): string {
    return new Date(iso).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Lagos"
    });
}

async function newDoc(format: "a4" | "a5"): Promise<jsPDF> {
    const { jsPDF } = await import("jspdf");
    return new jsPDF({ unit: "mm", format, orientation: "portrait" });
}

function text(
    doc: jsPDF,
    value: string,
    x: number,
    y: number,
    options: {
        size?: number;
        bold?: boolean;
        color?: [number, number, number];
        align?: "left" | "right" | "center";
    } = {}
) {
    doc.setFont("helvetica", options.bold ? "bold" : "normal");
    doc.setFontSize(options.size ?? 10);
    doc.setTextColor(...(options.color ?? BLACK));
    doc.text(value, x, y, { align: options.align ?? "left" });
}

function wrapped(doc: jsPDF, value: string, width: number, size: number, bold = false): string[] {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    return doc.splitTextToSize(value, width) as string[];
}

function rule(doc: jsPDF, y: number, x1: number, x2: number) {
    doc.setDrawColor(...LIGHT);
    doc.setLineWidth(0.3);
    doc.line(x1, y, x2, y);
}

// ---------------- Customer receipt ----------------

const STATUS_STAMP: Record<ReceiptData["status"], { label: string; color: [number, number, number] }> = {
    PAID: { label: "PAID", color: GREEN },
    FAILED: { label: "NOT PAID", color: RED },
    PAY_ON_DELIVERY: { label: "PAY ON DELIVERY", color: NAVY }
};

const STATUS_FOOTER: Record<ReceiptData["status"], (data: ReceiptData) => string> = {
    PAID: () => "Thank you for shopping with us.",
    FAILED: () =>
        "This payment did not go through and no payment was taken for this order. This is not proof of payment.",
    PAY_ON_DELIVERY: (data) =>
        `Payment is due on delivery. Please have ${money(data.total)} ready for our rider.`
};

export async function buildReceiptPdf(data: ReceiptData): Promise<jsPDF> {
    const doc = await newDoc("a4");
    const left = 18;
    const right = 192;
    const pageBottom = 275;
    let y = 22;

    // Header
    text(doc, STORE_NAME, left, y, { size: 20, bold: true, color: NAVY });
    const stamp = STATUS_STAMP[data.status];
    doc.setDrawColor(...stamp.color);
    doc.setLineWidth(0.6);
    const stampWidth = Math.max(28, stamp.label.length * 3.4 + 8);
    doc.roundedRect(right - stampWidth, y - 7, stampWidth, 10, 2, 2, "S");
    text(doc, stamp.label, right - stampWidth / 2, y - 0.6, {
        size: 10,
        bold: true,
        color: stamp.color,
        align: "center"
    });

    y += 8;
    text(doc, data.title.toUpperCase(), left, y, { size: 10, bold: true, color: GREY });
    y += 5;
    rule(doc, y, left, right);
    y += 9;

    // Details: order facts on the left, who it's for on the right.
    const leftRows: [string, string][] = [
        ["Order", data.orderReference],
        ["Order date", dateTime(data.orderDate)],
        ["Payment method", data.paymentMethod]
    ];
    if (data.paymentReference) leftRows.push(["Payment reference", data.paymentReference]);
    if (data.paidAt) leftRows.push(["Paid on", dateTime(data.paidAt)]);

    let leftY = y;
    for (const [label, value] of leftRows) {
        text(doc, label, left, leftY, { size: 8, color: GREY });
        text(doc, value, left, leftY + 4.5, { size: 10, bold: true });
        leftY += 11;
    }

    let rightY = y;
    const rightX = 112;
    const blockWidth = right - rightX;
    const customerLines = [data.customer.name, data.customer.email, data.customer.phone].filter(
        (line): line is string => !!line
    );
    if (customerLines.length > 0) {
        text(doc, "Billed to", rightX, rightY, { size: 8, color: GREY });
        rightY += 4.5;
        for (const line of customerLines) {
            for (const part of wrapped(doc, line, blockWidth, 10)) {
                text(doc, part, rightX, rightY, { size: 10 });
                rightY += 4.6;
            }
        }
        rightY += 3;
    }
    if (data.deliveryLines.length > 0) {
        text(doc, "Deliver to", rightX, rightY, { size: 8, color: GREY });
        rightY += 4.5;
        for (const line of data.deliveryLines) {
            for (const part of wrapped(doc, line, blockWidth, 10)) {
                text(doc, part, rightX, rightY, { size: 10 });
                rightY += 4.6;
            }
        }
    }

    y = Math.max(leftY, rightY) + 4;

    // Items
    const qtyX = 128;
    const unitX = 160;
    const totalX = right;
    const nameWidth = qtyX - left - 14;

    function itemsHeader() {
        rule(doc, y, left, right);
        y += 6;
        text(doc, "Item", left, y, { size: 8, bold: true, color: GREY });
        text(doc, "Qty", qtyX, y, { size: 8, bold: true, color: GREY, align: "right" });
        text(doc, "Unit price", unitX, y, { size: 8, bold: true, color: GREY, align: "right" });
        text(doc, "Total", totalX, y, { size: 8, bold: true, color: GREY, align: "right" });
        y += 3;
        rule(doc, y, left, right);
        y += 6;
    }
    itemsHeader();

    for (const item of data.items) {
        const nameLines = wrapped(doc, item.name, nameWidth, 10, true);
        const rowHeight = nameLines.length * 4.6 + 4.5 + 3;

        if (y + rowHeight > pageBottom) {
            doc.addPage();
            y = 22;
            itemsHeader();
        }

        let lineY = y;
        for (const part of nameLines) {
            text(doc, part, left, lineY, { size: 10, bold: true });
            lineY += 4.6;
        }
        text(doc, item.detail, left, lineY, { size: 8, color: GREY });

        text(doc, String(item.quantity), qtyX, y, { size: 10, align: "right" });
        text(doc, money(item.unitPrice), unitX, y, { size: 10, align: "right" });
        text(doc, money(item.lineTotal), totalX, y, { size: 10, align: "right" });

        y += rowHeight;
    }

    rule(doc, y - 2, left, right);
    y += 4;

    // Totals
    if (y + 40 > pageBottom) {
        doc.addPage();
        y = 22;
    }
    const labelX = 135;
    function totalsRow(label: string, value: string, bold = false) {
        text(doc, label, labelX, y, { size: bold ? 11 : 10, bold, color: bold ? BLACK : GREY });
        text(doc, value, totalX, y, { size: bold ? 11 : 10, bold, align: "right" });
        y += bold ? 7 : 5.8;
    }
    totalsRow("Sub-total", money(data.subtotal));
    totalsRow("Shipping", money(data.shippingFee));
    if (data.paymentFee > 0) totalsRow("Card processing fee", money(data.paymentFee));
    if (data.discount > 0) {
        // A long coupon code won't fit beside the amount, so the code goes on a small line below.
        totalsRow(data.couponCode ? "Discount" : data.discountLabel, `-${money(data.discount)}`);
        if (data.couponCode) {
            text(doc, `Coupon ${data.couponCode}`, labelX, y - 1.8, { size: 8, color: GREY });
            y += 3.5;
        }
    }
    rule(doc, y - 3, labelX, right);
    y += 1;
    totalsRow(data.status === "PAID" ? "Total paid" : "Total", money(data.total), true);

    // Notes and closing line
    if (data.notes) {
        y += 4;
        if (y + 16 > pageBottom) {
            doc.addPage();
            y = 22;
        }
        text(doc, "Order notes", left, y, { size: 8, color: GREY });
        y += 4.5;
        for (const part of wrapped(doc, data.notes, right - left, 10)) {
            text(doc, part, left, y, { size: 10 });
            y += 4.6;
        }
    }

    y += 8;
    if (y + 16 > pageBottom + 10) {
        doc.addPage();
        y = 22;
    }
    for (const part of wrapped(doc, STATUS_FOOTER[data.status](data), right - left, 10, true)) {
        text(doc, part, left, y, {
            size: 10,
            bold: true,
            color: data.status === "FAILED" ? RED : NAVY
        });
        y += 5;
    }
    text(doc, "This is a computer-generated document and needs no signature.", left, y + 2, {
        size: 8,
        color: GREY
    });

    return doc;
}

export async function downloadReceiptPdf(data: ReceiptData): Promise<void> {
    const doc = await buildReceiptPdf(data);
    doc.save(receiptFileName(data));
}

// ---------------- Delivery slip (admin) ----------------

export async function buildDeliverySlipPdf(data: DeliverySlipData): Promise<jsPDF> {
    const doc = await newDoc("a5");
    const left = 12;
    const right = 136;
    const pageBottom = 196;
    let y = 16;

    text(doc, "DELIVER TO", left, y, { size: 8, bold: true, color: GREY });
    text(doc, data.orderReference, right, y, { size: 8, bold: true, color: GREY, align: "right" });
    y += 8;

    // Recipient
    for (const part of wrapped(doc, data.recipientName || "No recipient name", right - left, 18, true)) {
        text(doc, part, left, y, { size: 18, bold: true });
        y += 8;
    }
    if (data.recipientPhone) {
        text(doc, data.recipientPhone, left, y, { size: 15, bold: true, color: NAVY });
        y += 8;
    }
    y += 1;

    if (data.hasAddress) {
        for (const line of data.addressLines) {
            for (const part of wrapped(doc, line, right - left, 12)) {
                text(doc, part, left, y, { size: 12 });
                y += 5.6;
            }
        }
    } else {
        text(doc, "No delivery address on this order.", left, y, { size: 11, color: RED });
        y += 6;
    }

    y += 3;
    rule(doc, y, left, right);
    y += 8;

    // Payment instruction for the rider
    const payment = data.payment;
    const box =
        payment.kind === "COLLECT"
            ? { color: RED, heading: "CASH ON DELIVERY", line: `Collect ${money(payment.amount)}` }
            : payment.kind === "PAID"
              ? { color: GREEN, heading: "PAID ONLINE", line: "No payment to collect" }
              : { color: RED, heading: "NOT PAID", line: "Do not dispatch until payment is confirmed" };

    doc.setDrawColor(...box.color);
    doc.setLineWidth(0.8);
    doc.roundedRect(left, y - 4, right - left, 20, 2, 2, "S");
    text(doc, box.heading, left + 4, y + 2, { size: 9, bold: true, color: box.color });
    const boxLines = wrapped(doc, box.line, right - left - 8, 13, true);
    text(doc, boxLines[0] ?? "", left + 4, y + 10, { size: 13, bold: true, color: box.color });
    y += 24;

    // Contents
    text(doc, "CONTENTS", left, y, { size: 8, bold: true, color: GREY });
    y += 5;

    function itemsContinued() {
        doc.addPage();
        y = 16;
        text(doc, `${data.orderReference} (continued)`, left, y, { size: 8, bold: true, color: GREY });
        y += 8;
    }

    for (const item of data.items) {
        const nameLines = wrapped(doc, item.name, right - left - 16, 10, true);
        const rowHeight = nameLines.length * 4.4 + 4 + 2.5;
        if (y + rowHeight > pageBottom) itemsContinued();

        text(doc, `${item.quantity} x`, left, y, { size: 10, bold: true });
        let lineY = y;
        for (const part of nameLines) {
            text(doc, part, left + 14, lineY, { size: 10, bold: true });
            lineY += 4.4;
        }
        text(doc, item.detail, left + 14, lineY, { size: 8, color: GREY });
        y += rowHeight;
    }

    if (data.notes) {
        y += 3;
        if (y + 14 > pageBottom) itemsContinued();
        rule(doc, y - 2, left, right);
        y += 3;
        text(doc, "CUSTOMER NOTE", left, y, { size: 8, bold: true, color: GREY });
        y += 5;
        for (const part of wrapped(doc, data.notes, right - left, 10)) {
            if (y > pageBottom) itemsContinued();
            text(doc, part, left, y, { size: 10 });
            y += 4.6;
        }
    }

    if (data.trackingNumber) {
        y += 3;
        if (y + 10 > pageBottom) itemsContinued();
        text(doc, `Tracking: ${data.trackingNumber}`, left, y, { size: 9, color: GREY });
    }

    // Footer on every page
    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
        doc.setPage(page);
        text(doc, `From ${STORE_NAME}`, left, 204, { size: 8, color: GREY });
        text(doc, `Placed ${dateTime(data.orderDate)}`, right, 204, {
            size: 8,
            color: GREY,
            align: "right"
        });
    }

    return doc;
}

export async function downloadDeliverySlipPdf(data: DeliverySlipData): Promise<void> {
    const doc = await buildDeliverySlipPdf(data);
    doc.save(deliverySlipFileName(data));
}