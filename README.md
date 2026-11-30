# Snack Exchange

Demand-Based Beverage Market Platform built with the MERN stack (MongoDB Atlas, Express.js, React.js, Node.js), Tailwind CSS, Recharts, and Socket.IO.

## Architecture

- **Modular Monolithic Backend (`server/`)**: Express REST API organized by module (`config`, `controllers`, `routes`, `middleware`, `models`, `services`, `sockets`, `jobs`, `utils`) with Mongoose ODM.
- **React + Vite Frontend (`client/`)**: Single-page application styled with Tailwind CSS in a financial-market-inspired dark theme (`#10151F` / `#192333`), communicating with the backend via Axios (`VITE_API_URL`).

## Current Phase

- **Phase 1 — Project Initialization**: Monorepo folder structure, Express server with security/logging/rate-limit middleware, MongoDB Atlas connection handler, `/api/health` endpoint, React + Vite + Tailwind CSS client, and live API connectivity verification.

## Quick Start

1. Copy `.env.example` settings into `server/.env` and `client/.env`.
2. Install dependencies:
   ```bash
   cd server && npm install
   cd ../client && npm install
   ```
3. Start the backend (`http://localhost:5000`):
   ```bash
   cd server && npm run dev
   ```
4. Start the frontend (`http://localhost:5173`):
   ```bash
   cd client && npm run dev
   ```
