# PIZZA NOVA – Full-Stack Pizza Delivery Application

**OASIS INFOBYTE AICTE SIP**  
**Web Development – Level 3**  
**Repository:** `OIBSIP/WebDev-L3-PizzaDelivery`

![PIZZA NOVA Artisan Wood-Fired Pizza](src/assets/images/hero_artisan_pizza_1796892872890.jpg)

## Project Overview

**PIZZA NOVA** is a full-stack MERN pizza ordering, customization, checkout, and kitchen inventory management web application. Customers can browse signature wood-fired pizzas ranked by verified unit sales, build custom pizzas across four ingredient categories with live stock checks, manage saved delivery addresses, pay through Razorpay Test Mode, and track kitchen orders in real time over Socket.IO. Administrators manage menu items, ingredient stock levels, low-stock SMTP alerts, order fulfillment statuses, and sales analytics through a role-isolated portal at `/admin/login`.

## Actual Implemented Features

### Customer Portal & Ordering
- **Top Selling & Signature Menu:** Database-backed pizza catalog dynamically sorted by verified paid units sold (`GET /api/pizzas/top-selling`), with category filters (`Classic`, `Signature`, `Gourmet`, `Spicy`), live search, and interactive detail modals.
- **4-Step Custom Pizza Builder:** Real-time selection across **5 pizza bases**, **5 sauces**, **4 cheeses**, and **7 vegetables**, checked against live kitchen stock.
- **Authentication & Persistent Sessions:** Customer registration with SMTP verification (`SHA-256` hashed expiring tokens), Google Sign-In, forgot/reset password flow, profile password setup (`POST /api/auth/set-password`), persistent browser sessions, and saved delivery address auto-fill.
- **Shopping Cart & Server-Verified Checkout:** Persistent cart drawer, 5% GST and delivery fee rules (free delivery on orders ₹599+), server-side pricing validation (`POST /api/orders/quote`), Razorpay Test Mode order creation (`POST /api/payment/create-order`), HMAC-SHA256 signature verification (`POST /api/payment/verify`), and failed/cancelled attempt logging (`POST /api/payment/record-failure`).
- **Live Order Tracking:** Real-time order timeline (`Order Received → In Kitchen → Sent to Delivery → Delivered`) via Socket.IO and itemized payment history.

### Admin Dashboard & Inventory Management (`/admin/login`)
- **Role-Isolated Security:** Separate administrator authentication and JWT role enforcement (`HTTP 403` on customer tokens).
- **Pizza Sales Analytics:** Aggregated revenue, GST, units sold, order counts, best-selling rankings, and date-range filters calculated strictly from verified paid orders.
- **Order Queue Management:** Live order list with status transitions (`Order Received`, `In Kitchen`, `Sent to Delivery`, `Delivered`, `Cancelled`).
- **Inventory & Low-Stock Alerts:** Full CRUD for kitchen ingredients, atomic stock deduction on verified payment, and scheduled `node-cron` low-stock SMTP alert checks.

### External Service Requirements (Live Mode)
The application includes all code for MongoDB Atlas, Razorpay Test Mode, and Nodemailer SMTP; live operation of those three external integrations requires valid environment credentials:
- **MongoDB Atlas:** Requires `MONGODB_URI` and server IP access (`0.0.0.0/0`) in Atlas Network Access (otherwise falls back to `server/data/store.json`).
- **Razorpay Test Mode:** Requires valid `rzp_test_...` `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (checkout refuses unverified/unconfigured gateways with HTTP `503` and never simulates fake payments).
- **Gmail SMTP:** Requires `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and a 16-character Google App Password in `SMTP_PASS` with 2-Step Verification enabled for live verification and low-stock emails.

## Technologies Used

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, Socket.IO Client
- **Backend:** Node.js, Express.js, TypeScript (`tsx`), Mongoose (MongoDB), JWT (`jsonwebtoken`), `bcryptjs`, `node-cron`, Socket.IO
- **Integrations:** Razorpay Node SDK (`razorpay` Test Mode + HMAC-SHA256 verification), Nodemailer (SMTP), Firebase Auth (Google Sign-In ID token verification)
- **Testing & Type Safety:** Node.js built-in test runner (`node:test` via `tsx --test`), TypeScript (`tsc --noEmit`)

## Project Structure

```text
WebDev-L3-PizzaDelivery/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── server.ts                          # Express + Socket.IO + Vite/static server entry point
├── .env.example                       # Environment variable template (no secret values)
├── .gitignore
├── screenshots/                       # Directory for captured application UI screenshots
├── server/
│   ├── config/                        # MongoDB connector & environment loader
│   ├── controllers/                   # Auth, admin, pizza, inventory, order & payment handlers
│   ├── middleware/                    # JWT auth, RBAC guards, rate limiting & error handling
│   ├── models/                        # Mongoose schemas (Admin, User, Pizza, Order, Inventory, EmailLog, NotificationSettings)
│   ├── routes/                        # Express API routers
│   └── services/                      # Data store, Razorpay SDK, SMTP, Socket.IO, cron & seeders
├── src/
│   ├── main.tsx
│   ├── index.css
│   ├── App.tsx
│   ├── types/
│   ├── context/                       # AuthContext & CartContext
│   ├── services/                      # Typed API client, Google Sign-In & image resolver
│   ├── assets/images/                 # Real pizza & hero product photography
│   └── components/                    # Customer portal, Builder, CartDrawer, Auth & Admin console
└── tests/
    └── api.test.ts                    # Full-stack API, RBAC, payment & sales analytics tests
```

## Real Project Screenshots

Place captured UI screenshots from the running application inside `screenshots/` using the paths below:

| Screen | Screenshot Path |
|---|---|
| Homepage Hero & Navigation | `screenshots/01-homepage.png` |
| Top Selling & Pizza Menu | `screenshots/02-top-selling-and-menu.png` |
| 4-Step Custom Pizza Builder | `screenshots/03-custom-pizza-builder.png` |
| Customer Registration & Login | `screenshots/04-auth-login-register.png` |
| Shopping Bag Drawer | `screenshots/05-shopping-cart.png` |
| Checkout & Razorpay Test Mode | `screenshots/06-checkout-and-razorpay.png` |
| Customer Dashboard & Saved Address | `screenshots/07-customer-dashboard.png` |
| Live Order Tracking Timeline | `screenshots/08-order-tracking.png` |
| Admin Login (`/admin/login`) | `screenshots/09-admin-login.png` |
| Admin Dashboard & Order Queue | `screenshots/10-admin-dashboard.png` |
| Inventory & Low-Stock Alerts | `screenshots/11-inventory-management.png` |
| Pizza Sales Statistics & Rankings | `screenshots/12-sales-statistics.png` |

## Setup and Installation Instructions

1. **Clone the repository**
   ```bash
   git clone https://github.com/<your-username>/OIBSIP.git
   cd OIBSIP/WebDev-L3-PizzaDelivery
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Fill in your credentials inside `.env` (never commit `.env` to Git):
   - `APP_URL`, `PORT`
   - `MONGODB_URI` (whitelist your server IP or `0.0.0.0/0` in MongoDB Atlas Network Access)
   - `JWT_SECRET`
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`
   - `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
   - `LOW_STOCK_THRESHOLD`

4. **Run in development mode (Backend API + Vite Frontend on port 3000)**
   ```bash
   npm run dev
   ```

5. **Build and run in production mode**
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

6. **Run verification checks and tests**
   ```bash
   npm run lint
   npm test
   npm run build
   ```

## Transparency & Acknowledgments

Developed for the **OASIS INFOBYTE AICTE SIP (Web Development – Level 3)** internship. AI coding and debugging assistance was used during development alongside manual inspection, security auditing, integration testing, and live endpoint verification.
