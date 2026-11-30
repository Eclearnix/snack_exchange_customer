# Snack Exchange — Customer Portal & Shared API

Demand-Based Beverage Market Platform built with the MERN stack (MongoDB Atlas, Express.js, React.js, Node.js), Tailwind CSS, Recharts, and Socket.IO.

## Multi-Repo Architecture

- **Shared Modular Monolithic Backend (`server/`)**: Express REST API & scheduled dynamic pricing engine serving all platform clients (`Customer`, `Shop Owner`, and `Admin`) via multi-origin CORS (`CLIENT_URL` comma-separated origins).
- **Customer Frontend (`client/`)**: Customer-only React + Vite application styled in a financial-market dark theme (`#10151F` / `#192333`), allowing customers to browse live beverage prices, view interactive price history charts, and purchase beverages (Phase 6+).
- Separate frontend repositories (`snack_exchange_owner`, `snack_exchange_admin`) connect to this shared backend API and Socket.IO server.

## Quick Start

1. Copy `.env.example` settings into `server/.env` and `client/.env`.
2. Install dependencies:
   ```bash
   cd server && npm install
   cd ../client && npm install
   ```
3. Seed initial data (first time only):
   ```bash
   cd server
   npm run seed:users
   npm run seed:products
   npm run seed:inventory
   npm run seed:pricing
   ```
4. Start the backend (`http://localhost:5000`) and Customer frontend (`http://localhost:5173`):
   ```bash
   cd server && npm run dev
   cd client && npm run dev
   ```
