# 🚀 PaymentHub — Fullstack Mamo Pay Payment Gateway Integration Hub

A complete, production-grade **Next.js 16 (App Router) + PostgreSQL + Prisma ORM + Tailwind CSS** project built specifically to master **Mamo Pay Payment Gateway integration**, checkout architectures, idempotent webhooks, automated VAT invoicing, and administrative ledger reconciliation.

---

## 📑 Table of Contents
1. [Core Features & Overview](#-core-features--overview)
2. [Mamo Pay Technical & Business Research](#-mamo-pay-technical--business-research)
3. [End-to-End Payment Flow & Architecture](#-end-to-end-payment-flow--architecture)
4. [Enterprise Project Structure](#-enterprise-project-structure)
5. [PostgreSQL Database Schema & Prisma Models](#-postgresql-database-schema--prisma-models)
6. [Getting Started & Local Setup](#-getting-started--local-setup)
7. [Default Demo Credentials](#-default-demo-credentials)
8. [Connecting Real Mamo Pay Sandbox Keys](#-connecting-real-mamo-pay-sandbox-keys)
9. [Payment Gateway Business Logic & Best Practices](#-payment-gateway-business-logic--best-practices)

---

## 🌟 Core Features & Overview

- **PostgreSQL & Prisma ORM Foundation**: High-performance relational database architecture with type-safe queries, connection pooling, and automated schema migrations.
- **Minimum Screens Checkout Flow**: Zero friction. Users click *"Buy Now with Mamo Pay"*, and a sleek 1-click modal opens. If guest, an inline login/register form authenticates in-place without redirecting across 4 different pages.
- **Mamo Pay Gateway Integration**:
  - Hosted Payment Links API (`POST /links`).
  - Native UAE Dirham (`AED`) processing with Visa, Mastercard, Apple Pay, and Google Pay.
  - Webhook listener with HMAC SHA-256 signature verification.
  - Built-in Sandbox Simulator mode: Test end-to-end payment flows immediately even before creating a Mamo Pay account!
- **Customer Tax Receipts & Invoices**:
  - Official UAE 5% VAT breakdown (Subtotal, VAT, Grand Total).
  - Print-ready and PDF-exportable layout (`@media print` optimized).
  - Customer purchase history in `/my-orders`.
- **Targeted Customer Profile**:
  - Streamlined profile (`/profile`) allowing users to update their **Username and Password only** without clutter.
- **Administrative Studio**:
  - **Overview Analytics**: Total settled revenue in AED, total orders, gateway success rate, active users.
  - **Orders Ledger**: Real-time Mamo Pay charge ID tracking, payment status badges (`paid`, `pending`, `failed`), and direct links to official tax receipts.
  - **Product Management**: Full CRUD modal interface (add new product, edit, delete, toggle in-stock status).
  - **Users List (View Only)**: Dedicated table showing registered accounts, email, role, joined date, and total order count.

---

## 🔍 Mamo Pay Technical & Business Research

### What is Mamo Pay?
**Mamo Pay (Mamo Business)** is a premier financial technology platform and payment gateway based in the United Arab Emirates (Dubai), regulated by the **DFSA (Dubai Financial Services Authority)**. It empowers businesses in the UAE and GCC to accept digital payments seamlessly.

### Supported Payment Methods
- **Credit & Debit Cards**: Visa, Mastercard.
- **Digital Wallets**: Apple Pay, Google Pay.
- **GCC Local Debit Cards**: Regional UAE & GCC bank cards.

### Mamo Pay API Environments & Endpoints

| Environment | Base URL |
| :--- | :--- |
| **Sandbox (Testing)** | `https://sandbox.mamopay.com/manage_api/v1` |
| **Production (Live)** | `https://api.mamopay.com/manage_api/v1` |

#### Key API Request: Create Payment Link (`POST /links`)
```bash
POST /manage_api/v1/links
Authorization: Bearer <YOUR_MAMO_API_KEY>
Content-Type: application/json

{
  "title": "Order INV-2025-48291 - ApexKey Studio Keyboard",
  "description": "PaymentHub Purchase: ApexKey Studio Keyboard",
  "amount": 499.00,
  "amount_currency": "AED",
  "email": "customer@example.com",
  "first_name": "Sahil",
  "last_name": "Developer",
  "return_url": "https://yourdomain.com/orders/callback?orderId=cmwuk...",
  "webhook_url": "https://yourdomain.com/api/webhooks/mamopay",
  "send_customer_receipt": true,
  "custom_data": {
    "orderId": "cmwuk...",
    "userId": "cmwuk...",
    "invoiceNumber": "INV-2025-48291"
  }
}
```

#### API Response:
```json
{
  "id": "link_abc12345",
  "payment_url": "https://sandbox.mamopay.com/pay/link_abc12345",
  "status": "active"
}
```

---

## 🔄 End-to-End Payment Flow & Architecture

```
[Customer on Landing Page]
           │
           ▼
[Clicks "Buy Now with Mamo Pay"]
           │
           ▼
[QuickBuy Modal] ──(If guest)──> Inline Sign In / Register (Zero page jumps)
           │
           ▼
[POST /api/checkout/create-session]
  ├── 1. Validates product & stock in PostgreSQL via Prisma
  ├── 2. Calculates 5% UAE VAT breakdown
  ├── 3. Creates Order in PostgreSQL with status: 'pending'
  └── 4. Calls Mamo Pay API (POST /links) to generate secure checkout link
           │
           ▼
[Redirect Customer to Mamo Pay Checkout] (or Built-in Sandbox Simulator)
  ├── Customer inputs Card details / Apple Pay
  └── Mamo Pay captures payment
           │
    ┌──────┴─────────────────────────────────┐
    ▼                                        ▼
[Browser Redirect]                   [Asynchronous Server Webhook]
GET /orders/callback?orderId=...     POST /api/webhooks/mamopay
    │                                        │
    │ (Immediate visual feedback)            ├── 1. Cryptographic HMAC validation
    ▼                                        ├── 2. Idempotency guard (prevents double-credit)
[Official Customer Tax Receipt]              ├── 3. Updates Order status to 'paid' in PostgreSQL
(/orders/[id]/receipt)                       ├── 4. Attaches Charge ID & Card Metadata
                                             └── 5. Locks Official Tax Receipt (REC-INV-...)
```

---

## 🏗 Enterprise Project Structure

```
payment-hub/
├── prisma/
│   └── schema.prisma                        # PostgreSQL schema definition & indexes
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx               # 1-Click demo credential login
│   │   │   └── register/page.tsx            # Clean user registration
│   │   ├── admin/
│   │   │   ├── layout.tsx                   # Admin protection & sidebar
│   │   │   ├── page.tsx                     # Revenue & business analytics
│   │   │   ├── orders/page.tsx              # Orders & Mamo Charge ledger
│   │   │   ├── products/page.tsx            # Product CRUD management
│   │   │   └── users/page.tsx               # View-only user directory
│   │   ├── api/
│   │   │   ├── admin/
│   │   │   │   ├── orders/route.ts          # Admin fetch all orders
│   │   │   │   ├── stats/route.ts           # Revenue & KPI aggregations
│   │   │   │   └── users/route.ts           # View-only users list
│   │   │   ├── auth/
│   │   │   │   ├── login/route.ts           # Cookie-based JWT auth
│   │   │   │   ├── logout/route.ts          # Session revocation
│   │   │   │   ├── me/route.ts              # Current user status
│   │   │   │   └── register/route.ts        # Account creation
│   │   │   ├── checkout/
│   │   │   │   └── create-session/route.ts  # Prepares Order & Mamo Pay Link
│   │   │   ├── orders/
│   │   │   │   ├── [id]/receipt/route.ts    # Secure receipt fetcher
│   │   │   │   └── my-orders/route.ts       # Customer purchase history
│   │   │   ├── products/
│   │   │   │   ├── route.ts                 # Product list & Admin create
│   │   │   │   └── [id]/route.ts            # Product update & delete
│   │   │   ├── profile/
│   │   │   │   └── route.ts                 # Change username & password only
│   │   │   ├── seed/route.ts                # Auto-seeder endpoint
│   │   │   └── webhooks/
│   │   │       └── mamopay/route.ts         # Secure webhook handler
│   │   ├── my-orders/page.tsx               # Customer order history
│   │   ├── orders/
│   │   │   ├── [id]/receipt/page.tsx        # Customer printable tax receipt
│   │   │   └── callback/page.tsx            # Mamo Pay return callback listener
│   │   ├── profile/page.tsx                 # Username & password change screen
│   │   ├── globals.css                      # Tailwind styling & dark surface theme
│   │   ├── layout.tsx                       # Root layout with Glassmorphism Navbar & Footer
│   │   └── page.tsx                         # Landing page + Product showcase + QuickBuy
│   ├── components/
│   │   ├── AdminSidebar.tsx                 # Admin navigation bar
│   │   ├── Badge.tsx                        # Status badges (Paid, Pending, Failed, Admin)
│   │   ├── Footer.tsx                       # Trust badges, VAT info, regulatory markers
│   │   ├── Navbar.tsx                       # Dynamic navigation with role badges
│   │   ├── ProductCard.tsx                  # Interactive product card with Buy Now
│   │   ├── QuickBuyModal.tsx                # Minimum-screen 1-click checkout modal
│   │   └── ReceiptView.tsx                  # Print & PDF tax receipt component
│   ├── lib/
│   │   ├── auth.ts                          # JWT signing, verify & cookie helpers
│   │   ├── mamopay.ts                       # Mamo Pay SDK Service & Sandbox simulator
│   │   ├── prisma.ts                        # Singleton Prisma Client with _id compatibility
│   │   ├── seed.ts                          # Initial products & accounts seeder
│   │   └── utils.ts                         # Currency (AED), date & invoice formatters
│   └── models/
│       ├── Order.ts                         # Order, VAT, Mamo Pay charge & receipt types
│       ├── PaymentWebhookLog.ts             # Webhook audit log types
│       ├── Product.ts                       # Product catalog types
│       └── User.ts                          # User authentication & role types
├── .env.example
├── .env.local
├── package.json
└── README.md
```

---

## 🗄 PostgreSQL Database Schema & Prisma Models

Defined in `prisma/schema.prisma`:

### 1. `Order` Model (`orders` table)
- `id`: CUID primary key.
- `invoiceNumber`: Unique string (e.g. `INV-2025-48291`).
- `userId`: Foreign key relation to `User`.
- `user`: JSON snapshot `{ userId, name, email }`.
- `productId`: Foreign key relation to `Product`.
- `product`: JSON snapshot `{ productId, title, price, badge }`.
- `amount`: Float in AED.
- `currency`: Default `"AED"`.
- `status`: `"pending"` | `"processing"` | `"paid"` | `"failed"` | `"cancelled"`.
- `paymentGateway`: Default `"mamopay"`.
- `mamopayLinkId`: Mamo payment link identifier.
- `mamopayLinkUrl`: Mamo hosted checkout URL.
- `mamopayChargeId`: Unique Mamo captured charge transaction ID.
- `paymentDetails`: JSON `{ paidAt, paymentMethod, cardBrand, cardLast4, rawPayload }`.
- `receipt`: JSON `{ receiptNumber, issuedAt, subtotal, vatAmount, totalAmount, currency }`.
- Indexes: `[userId]`, `[productId]`, `[status]`.

### 2. `Product` Model (`products` table)
- `id`: CUID primary key.
- `title`: String.
- `slug`: Unique string.
- `description`: Text.
- `features`: `String[]` (PostgreSQL native array).
- `price`: Float.
- `currency`: Default `"AED"`.
- `badge`: String.
- `category`: String (default `"Hardware"`).
- `imageUrl`: String.
- `inStock`: Boolean (default `true`).

### 3. `User` Model (`users` table)
- `id`: CUID primary key.
- `name`: String.
- `email`: Unique string.
- `password`: String (bcrypt hashed).
- `role`: `"user"` | `"admin"` (default `"user"`).
- `orders`: Relation `Order[]`.

### 4. `PaymentWebhookLog` Model (`payment_webhook_logs` table)
- `id`: CUID primary key.
- `event`: Webhook event name (e.g. `"charge.succeeded"`).
- `orderId`: Optional indexed order ID.
- `chargeId`: Optional indexed Mamo charge ID.
- `payload`: JSON payload from Mamo Pay.
- `headers`: JSON HTTP request headers.
- `status`: Process status (`"processed"` | `"ignored"` | `"failed"`).

---

## 🚀 Getting Started & Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Set your PostgreSQL connection string:
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/paymenthub?schema=public"
```

### 3. Push Database Schema (Prisma)
```bash
npx prisma db push
```

### 4. Run the Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 🔑 Default Demo Credentials

The database automatically seeds demo accounts with 1-click convenience buttons on the Login page:

| Role | Email | Password | Access Rights |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin@apexvault.com` | `admin123` | Admin Studio, Revenue Analytics, Product CRUD, Orders Ledger, Users List |
| **Customer** | `user@apexvault.com` | `user123` | Storefront, 1-Click Fast Checkout, Profile (change user/pwd), My Receipts |

---

## 💳 Connecting Real Mamo Pay Sandbox Keys

PaymentHub includes an **intelligent interactive sandbox simulator** out-of-the-box so you can test complete payment flows immediately.

When you obtain your credentials from [Mamo Business](https://sandbox.mamopay.com):
1. Open `.env.local`
2. Replace:
   ```env
   MAMOPAY_API_KEY=your_sandbox_api_key_from_mamo_dashboard
   MAMOPAY_WEBHOOK_SECRET=your_webhook_secret_from_mamo_dashboard
   MAMOPAY_ENVIRONMENT=sandbox
   ```
3. Restart the server (`npm run dev`). PaymentHub will now seamlessly generate live Mamo Pay checkout pages!

---

## 🧠 Payment Gateway Business Logic & Best Practices

### 1. Why NEVER trust frontend redirects alone
When a user completes payment on Mamo Pay, they are redirected to `return_url?charge_status=succeeded`.
- **Vulnerability**: A malicious user could manually navigate to `return_url?charge_status=succeeded` without paying! Or the user's phone might lose battery before redirecting.
- **Solution**: The redirect URL is solely for immediate user UX. The **Webhook** (`POST /api/webhooks/mamopay`) signed with Mamo Pay's secret key is the **authoritative source of truth** that marks orders as paid.

### 2. Idempotency Guarding
Webhooks can be retried multiple times by payment gateways if network latency occurs.
- If a webhook fires twice for the same order, your backend checks `if (order.status === 'paid') return 200 OK;` to prevent duplicate product fulfillment, double inventory deductions, or duplicated accounting entries.

### 3. UAE 5% VAT Calculation Logic
In the UAE, standard VAT is 5%. When retail prices include VAT:
$$\text{Subtotal} = \frac{\text{Total Amount}}{1.05}$$
$$\text{VAT Amount} = \text{Total Amount} - \text{Subtotal}$$
PaymentHub calculates this down to two decimal places and locks it into the official tax receipt record upon order creation.

---

Built with ❤️ for fullstack engineering excellence.
