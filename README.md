# Jumia Marketplace SKU Ranking Engine

A highly modular, production-ready backend engine designed to pull Google Analytics 4 (GA4) traffic metrics and MongoDB sales data, combine them, calculate weighted rankings for product SKUs, and push visibility updates to the Jumia Seller Center API.

## 🏗 Stack Architecture
- **Environment:** Node.js (v18+)
- **Database:** MongoDB / Mongoose
- **Scheduler:** `node-cron`
- **Integrations:** GA4 Data API v1, Jumia XML-RPC / REST API

---

## 🚀 Quick Setup

1. **Ensure Redis is Running**
   The V2 refactoring uses BullMQ for event queues and ioredis for caching. You must have Redis running locally or managed.
   ```bash
   docker run -p 6379:6379 -d redis
   ```

2. **Clone the repo / Navigate to dir**
```bash
cd backend
npm install
```

3. **Setup Environment Variables**
Copy the example file and fill in your details:
```bash
cp .env.example .env
```
*(The system will not boot until both MongoDB and REDIS variables are set correctly!)*

4. **Run the Project**
```bash
# Development mode (auto-reload)
npm run dev

# Production
npm start
```

---

## 📈 Guide: Obtaining GA4 Service Account JSON Key

To allow this backend service to automatically query Google Analytics 4 without a human logging in, you need to create a "Service Account" in Google Cloud and grant it read access to your GA4 property.

### Step 1: Create the Project in Google Cloud
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (e.g., "Jumia Ranking Engine").
3. Make sure the new project is selected in the top dropdown.

### Step 2: Enable the GA4 Data API
1. In Google Cloud, navigate to **APIs & Services > Library**.
2. Search for **Google Analytics Data API** (make sure it's the "Data API", not the old "Analytics Reporting API").
3. Click "Enable".

### Step 3: Create the Service Account
1. Navigate to **IAM & Admin > Service Accounts**.
2. Click **+ CREATE SERVICE ACCOUNT** at the top.
3. Give it a name like `ga4-ranking-bot` and click "Create and Continue".
4. For roles, you can leave it blank (it just needs read access *within* Google Analytics, not GCP). Click "Done".
5. Find the newly created service account in the list and copy its **Email address** (e.g., `ga4-ranking-bot@your-project.iam.gserviceaccount.com`). *You will need this below.*

### Step 4: Generate the JSON Key File
1. Click on the email address of the service account you just created.
2. Go to the **KEYS** tab at the top.
3. Click **ADD KEY > Create new key**.
4. Select **JSON** and click Create.
5. The file will download to your computer.
6. **Move this file securely into the project folder** (e.g., to `backend/secrets/gcp-service-account.json`).
7. Update your `.env` file to point to this path:
   `GOOGLE_APPLICATION_CREDENTIALS=./secrets/gcp-service-account.json`

### Step 5: Grant the Account Access to GA4
1. Go to [Google Analytics](https://analytics.google.com/).
2. Navigate to **Admin** (gear icon bottom left).
3. Under the **Property** column, click **Property Access Management**.
4. Click the blue `+` button in the top right -> **Add users**.
5. Paste the Service Account **Email address** you copied in Step 3.5.
6. Give it **Viewer** permissions.
7. Click Add.

**Done!** Your Node.js app can now query GA4 automatically.

---

## 🚦 API Reference

All `/api/` endpoints require an HTTP `Authorization` header containing your `API_SECRET_KEY` from `.env`.
Example: `Authorization: Bearer <your_key_here>`

| Method | Endpoint | Description |
|---|---|---|
| **GET** | `/health` | Basic DB connectively status |
| **POST** | `/api/ranking/trigger` | Manually run the pipeline now |
| **GET** | `/api/ranking/latest` | Get current SKUs ordered by score |
| **GET** | `/api/ranking/history` | Get past run stats / logs |

---

## 💡 Ranking Logic Explanation

The core logic resides in `src/services/`. The engine does the following:

1. **Extraction**: Pulls internal sales and stock metrics from MongoDB, and merges them with traffic metrics (views, additive-carts) fetched from GA4.
2. **Normalization**: Min-Max scales every metric dimension to a score between `[0, 1]`. High return rates are inverted so a high return rate yields a script closer to 0.
3. **Scoring**: Applies weighted multiples configured in `.env` to calculate base score.
4. **Boosts/Rules**: 
   - New arrivals (< 14 days old) get +0.05.
   - Sky-high return rates gets -0.10.
   - Out-of-stock items get multiplying by zero (banned from visibility).
5. **Tiering**: Sorts SKUs descending and buckets them into top 20% (TIER 1), next 30% (TIER 2), etc.
6. **Jumia Action**: Pushes corresponding "campaign" or "boosting" tag data to the Seller Center.

---

## 🔌 Integrating Jumia Seller Center (When you have credentials)

Currently, the Jumia sync logic in `src/services/jumiaService.js` is stubbed out via an adapter pattern. It runs successfully as far as the local database is concerned but skips external network calls unless `JUMIA_API_KEY` is present.

When you obtain your credentials:
1. Contact Jumia Seller Support for XML-RPC / REST API credentials for your specific market (e.g., Nigeria `sellercenter.jumia.com.ng`).
2. Add the URL, Username, and API Key to the `.env` file.
3. If Jumia expects XML payloads instead of JSON, you will need to update the payload formatter inside `src/services/jumiaService.js` using a library like `xml2js`. The architecture supports this cleanly without modifying the core pipeline.
