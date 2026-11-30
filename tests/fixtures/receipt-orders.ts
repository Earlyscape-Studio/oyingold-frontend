import type { CustomerOrderDetail, Order } from "@/lib/api";

export function customerOrder(overrides: Partial<CustomerOrderDetail> = {}): CustomerOrderDetail {
    return {
        id: "o1",
        reference: "OG-000042",
        status: "UNFULFILLED",
        step: 2,
        paymentMethod: "CARD",
        total: 22950,
        trackingNumber: null,
        shippingAddress: {
            fullName: "Ada Nwosu",
            phone: "+234 812 3456 789",
            street: "25 City Drive",
            city: "Victoria Island",
            state: "Lagos",
            lga: "Eti-Osa",
            country: "Nigeria"
        },
        createdAt: "2026-11-20T09:00:00.000Z",
        items: [
            {
                id: "i1",
                productId: "p1",
                name: "Indomie Instant Noodles",
                unitLabel: "40 pack",
                image: null,
                pricingType: "carton",
                unitPrice: 21000,
                quantity: 1
            }
        ],
        subtotal: 21000,
        shippingFee: 1500,
        paymentFee: 450,
        discount: 0,
        contact: { email: "ada@example.com", phone: "+234 812 3456 789", companyName: null },
        notes: null,
        ...overrides
    };
}

export function adminOrder(overrides: Partial<Order> = {}): Order {
    return {
        id: "11111111-2222-3333-4444-555555555555",
        orderNumber: 42,
        status: "UNFULFILLED",
        totalAmount: "22500",
        trackingNumber: null,
        createdAt: "2026-11-20T09:00:00.000Z",
        updatedAt: "2026-11-20T09:00:00.000Z",
        needsAttention: false,
        needsAttentionReason: null,
        paymentMethod: "COD",
        subtotal: "21000",
        shippingFee: "1500",
        paymentFee: "0",
        discount: "0",
        contactEmail: "ada@example.com",
        contactPhone: "+234 812 3456 789",
        companyName: null,
        notes: "Call before arriving",
        shippingAddress: {
            fullName: "Ada Nwosu",
            phone: "+234 812 3456 789",
            street: "25 City Drive",
            city: "Victoria Island",
            state: "Lagos",
            lga: "Eti-Osa",
            country: "Nigeria"
        },
        user: { id: "u1", email: "ada@example.com" },
        items: [
            {
                id: "i1",
                quantity: 2,
                unitPrice: 10500,
                pricingType: "carton",
                productVariant: {
                    unitLabel: "40 pack",
                    product: { id: "p1", name: "Indomie Instant Noodles" }
                }
            }
        ],
        payments: [],
        ...overrides
    } as Order;
}