# Expensio (Asset Manager)

A personal investment, asset and expense tracker. Sign up, record your FDs, mutual funds, shares and other assets, and see what needs attention at a glance. Each account only ever sees its own data.

Built with React 19 + TypeScript + Vite (frontend) and Express 5 + MongoDB Atlas (backend).

## Features

- **Accounts**: register, log in and log out. Passwords are hashed with bcrypt and sessions use 7-day JWTs. Every record belongs to one account and the API filters by it.
- **Profile picture**: upload a photo (cropped to a square in the browser) or fall back to your initial. It is saved to your account.
- **Home dashboard**: FDs that have matured, SIPs that are due, recent transactions and a chart of your holdings.
- **Expenses / new records**: add an FD (with maturity date), a mutual fund (with next-SIP date), shares or other items.
- **Investments**: list, edit and delete holdings. Shares track quantity, average price and ticker, with live prices and ticker search.
- **Assets**: add, edit and delete assets such as property or gold.
- **FD and SIP handling**: confirm and delete a matured FD. Paying a SIP moves its next date forward one month. Everything is logged in Recent Transactions.
- **Edit records**: change names, dates, amounts, quantities and tickers from a modal.
- **Validation and feedback**: inline field errors, toast messages for success and failure, loading states, and a "session expired" logout on a 401.
- **Responsive layout**: on screens under 768px the sidebar becomes a slide-in menu and pages scroll normally.
- **AI analysis**: an "Analyse my portfolio" button sends a summary of your data to your own AI provider (Anthropic, OpenAI, OpenRouter, Groq or a local Ollama) and shows a plain-language report. Your key stays in your browser. See [AI analysis](#ai-analysis-bring-your-own-key).

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer and a free MongoDB Atlas account (steps below).

```bash
git clone <this-repo-url>
cd <repo-folder>

npm install      # installs the frontend and the backend
npm run setup    # asks for your MongoDB username and password, then saves them
npm start        # starts the backend and the app
```

Open http://localhost:5173.

## Create your database (one time, about 5 minutes)

1. Sign up at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas/register) and create a **free (M0) cluster**.
2. **Database Access** > Add New Database User. Choose a username and password. This is what you will give to `npm run setup`. It is not your Atlas login.
3. **Network Access** > Add IP Address > *Add Current IP Address* (or `0.0.0.0/0` to allow any address while testing).
4. **Connect** > **Drivers**. Copy the cluster address from the connection string. It looks like `cluster0.abc12.mongodb.net`.

Then run `npm run setup` and enter the username, password and cluster address. The setup checks the connection before it saves anything, and tells you what to fix if it can't connect.

You do not need to create the database or tables yourself. They are created automatically the first time the backend starts.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Installs everything (frontend and backend) |
| `npm run setup` | Asks for your MongoDB details, tests them and writes `backend/.env` |
| `npm start` | Runs the backend (port 3001) and the frontend (port 5173) together |
| `npm run build` | Type-checks and builds the frontend into `dist/` |
| `npm run lint` | Runs ESLint |
| `npm run test:e2e` | End-to-end API tests: FD / SIP flow, accounts, data isolation, avatars, editing (see below) |
| `npm run claim-data -- <email>` | Assigns records created before accounts existed (no owner) to the account with that email |

`npm run setup` can also run without prompts:
`npm run setup -- --username me --password secret --cluster cluster0.abc12.mongodb.net --db asset_manager`

## AI analysis (bring your own key)

The **Analyse my portfolio** button on the Home page gives a short, plain-language report on your spending and savings: where your money goes, ways to save, your investment mix and what is coming up. Expensio has no AI of its own. Each user connects their own provider in **Settings > AI assistant**, so there is no shared AI and no AI bill for whoever runs the app.

### Setting it up

1. Open **Settings** and pick a provider.
2. Fill in the model and, for cloud providers, your API key. Press **Test connection**, then **Save**.
3. Go to **Home** and press **Analyse my portfolio**.

| Provider | Service address | Where to get a key |
|---|---|---|
| Anthropic (Claude) | `https://api.anthropic.com` | console.anthropic.com > API keys |
| OpenAI | `https://api.openai.com/v1` | platform.openai.com > API keys |
| OpenRouter | `https://openrouter.ai/api/v1` | openrouter.ai > Keys |
| Groq | `https://api.groq.com/openai/v1` | console.groq.com > API Keys |
| Ollama (on your computer) | `http://localhost:11434/v1` | No key needed |
| Other | Any OpenAI-compatible `/chat/completions` service, e.g. LM Studio | Depends on the service |

**Ollama** keeps everything on your own computer. Install it, pull a model (for example `ollama pull llama3.2`), and start it with the site's address allowed so the browser may call it:

```bash
# Windows (PowerShell): $env:OLLAMA_ORIGINS="http://localhost:5173"; ollama serve
OLLAMA_ORIGINS=http://localhost:5173 ollama serve
```

Use your hosted site's address instead of `http://localhost:5173` once the app is deployed.

### What is shared, and where the key is kept

- **Your key stays in your browser.** It is never sent to the Expensio server. By default it is kept for the current session only and forgotten when you close the tab or log out. Tick **Remember on this device** to keep it; only do that on your own device.
- **What the AI receives** (cloud providers only): a summary built by the backend (`GET /api/insights/summary`): totals, your investment mix and holdings, assets, your top expenses from the last 90 days with monthly totals, and FD maturities and SIP dates due in the next 60 days. Names and amounts are included; your email, password and account id are not.
- **With Ollama nothing leaves your computer.**
- The browser calls the provider directly with your key. Your Expensio login token is never sent to the provider.
- Each analysis is one request billed to your own provider account. It only runs when you press the button.

### Changing the prompt

The instructions sent with every analysis are in `frontend/src/ai/prompt.ts`. They tell the AI to use only the numbers given, to focus on spending and saving, and never to recommend buying or selling specific investments. A model can still slip, so the page also shows a caution note when a reply mentions buying or selling investments, and every report carries a "not investment advice" disclaimer.

### If it doesn't work

| Message | Fix |
|---|---|
| "rejected the API key" | Check the key in Settings; make sure it belongs to the chosen provider. |
| "Model not found" | Copy the exact model name from your provider's model list. |
| "Rate or usage limit reached" / "out of credit" | Wait a minute, or add credit to your provider account. |
| "Could not reach ..." | Check the service address. For Ollama, make sure it is running with `OLLAMA_ORIGINS` set. Some providers block requests sent straight from a browser; try another provider. |

If you host the frontend with a Content-Security-Policy, allow your users' AI providers in `connect-src`.

## Configuration

`npm run setup` writes `backend/.env`. You can also copy `backend/.env.example` and edit it by hand.

| Variable | Meaning |
|---|---|
| `MONGO_USERNAME`, `MONGO_PASSWORD` | The Atlas Database User |
| `MONGO_CLUSTER` | Cluster address, e.g. `cluster0.abc12.mongodb.net` |
| `DB_NAME` | Database name (default `asset_manager`) |
| `PORT` | Backend port (default `3001`) |
| `JWT_SECRET` | Long random string used to sign login tokens. If unset, a random one is used and everyone is logged out on each restart. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `CORS_ORIGIN` | Browser origins allowed to call the API, comma separated (default `http://localhost:5173,http://127.0.0.1:5173`). Set it to your site's address when you host the frontend |
| `TRUST_PROXY` | Number of reverse proxies in front of the backend when deployed (usually `1` on Render or Railway), so the login limit sees real client IPs. Leave unset locally |
| `AUTH_MAX_ATTEMPTS`, `AUTH_MAX_SIGNUPS` | Failed logins per 15 minutes and sign-ups per hour, per IP address (defaults 10 and 20) |
| `MONGO_URI` | Optional. A full connection string that replaces the three `MONGO_*` values above |
| `MONGO_CERT_PATH` | Optional. Client certificate, if you use certificate authentication |

If you run the backend somewhere other than `http://localhost:3001`, set `VITE_API_URL` for the frontend (for example in `frontend/.env`).

`backend/.env` holds your password. It is git-ignored, so it never gets committed. Do not share it.

## API

Everything under `/api` except `/api/auth/register` and `/api/auth/login` needs an `Authorization: Bearer <token>` header.

| Method and path | Purpose |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | Create an account or log in, returns a token and the user |
| `GET /api/auth/me` | Current user |
| `PUT /api/auth/avatar`, `DELETE /api/auth/avatar` | Set or remove the profile picture |
| `POST /api/expenses`, `GET /api/expenses/recent` | Add a record, list recent ones |
| `GET /api/getamount` | Totals per category |
| `GET /api/pending-actions` | Matured FDs and due SIPs |
| `DELETE /api/expenses/:id`, `POST /api/expenses/:id/sip-paid` | Remove a matured FD, mark a SIP paid |
| `GET /api/investments`, `PUT` / `DELETE /api/investments/:id` | List, edit, delete holdings |
| `GET /api/investments/prices`, `GET /api/stocks/search` | Live share prices, ticker search |
| `GET /api/assets`, `POST /api/assets`, `PUT` / `DELETE /api/assets/:id` | Manage assets |
| `GET /api/activity/recent`, `GET /api/activity/all` | Transaction log |
| `GET /api/insights/summary` | Summary of the user's data for the AI analysis (computed totals, holdings, top expenses, upcoming dates) |

## Troubleshooting

| Message | Fix |
|---|---|
| `Authentication failed` | Use the Database User from Atlas > Database Access, not your Atlas login. Re-run `npm run setup` to re-enter it. |
| `Cluster address not found` | Copy the address again from Atlas > Connect > Drivers. |
| `Could not reach the cluster` | Add your current IP in Atlas > Network Access. Your IP changes on a new network. |
| `Port 3001 / 5173 already in use` | Close the other app using it, or set `PORT` in `backend/.env`. |
| The page shows "Could not load data from the server" | The backend is not running. Use `npm start`, which runs both. |

## Tests

`npm run test:e2e` runs against the real backend and database. It registers throwaway users and creates temporary records (named `__test_...`), simulates dates passing, and deletes everything afterwards. It checks FD maturity, SIP payment, the Recent Transactions log, totals, guards against repeated actions, per-account data isolation, profile pictures, record editing, and every number in the AI analysis summary.

Add `SCREENSHOTS=1` to also save screenshots of the home screen to `tests/e2e/screenshots/` (needs the app running and Microsoft Edge).

### Browser tests

`npm run test:ui` drives the real app in Microsoft Edge with a throwaway account (login, add / edit / delete records, validation, profile photo, mobile menu, that Log out is always visible at many window sizes, and the AI analysis flow). The AI check uses a small fake AI server, so it needs no real key and costs nothing. Start the app first with `npm start`. Set `EDGE_PATH` if Edge is installed somewhere else. The account and its data are deleted afterwards.

### Demo video

`npm run demo` records a captioned walkthrough of the app to `tests/demo/expensio-demo.mp4`. It needs the app running and one extra package that is not saved in `package.json` (it downloads a large binary): `npm install --no-save ffmpeg-static`.

## Project layout

```
frontend/          React + Vite app (its own package.json)
  src/
    pages/         One folder per screen: HomeScreen, Expenses, Assets, Investments, Settings, Login
    components/    Shared UI (Modal, Toast, FormErrors) and layout/ (Sidebar, menu, profile, page switcher)
    api/           Calls to the backend, one file per area (auth, transactions, assets, investments)
    ai/            AI analysis: the fixed prompt, provider settings, and one adapter per provider type
    utils/         Form validation, activity labels
  public/          Icons and images
backend/           Express + MongoDB API (its own package.json and .env)
  src/
    index.ts       Connects to the database and starts the server
    app.ts         Builds the Express app: middleware in order, then the routes
    routes/        One file per URL group (auth, expenses, assets, investments, activity, insights)
    services/      Business logic and database queries (FD / SIP rules, share prices, AI summary, ...)
    models/        Mongoose schemas: User, Transaction, Activity, Asset
    middleware/    requireAuth (JWT check), security (helmet, CORS, rate limits)
    config/        Database connection settings
scripts/           Setup and claim-data scripts
tests/e2e/         API end-to-end tests
tests/ui/          Browser tests (Edge)
tests/demo/        Demo video and the script that records it
test-screenshots/  Screenshots from manual and browser testing
package.json       Root scripts that install and run both apps together
```
