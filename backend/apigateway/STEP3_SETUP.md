# Step 3: Create API Gateway (HTTP API) + Cognito JWT Authorizer

**Region:** Make sure you stay in **`Europe (Stockholm) eu-north-1`**.

We use **HTTP API (v2)** because it is faster, cheaper, and has a native Cognito JWT Authorizer built in. [`backend/lambda/index.mjs`](../lambda/index.mjs) is already written to handle HTTP API v2 payloads and JWT claims (`sub`).

---

## 1. Create the HTTP API & Connect Lambda

1. In the AWS Management Console (`eu-north-1`), search for **`API Gateway`** and open it.
2. Click **`Create API`**.
3. Under **HTTP API**, click **`Build`**.
4. **Step 1 — Integrations:**
   - Click **`Add integration`** &rarr; choose **`Lambda`**.
   - **Lambda function:** Select **`ExpenseTrackerAPI`**.
   - **API name:** `ExpenseTrackerHTTPAPI`
   - Click **`Next`**.
5. **Step 2 — Configure routes:**
   Add these **3 routes**, all targeting **`ExpenseTrackerAPI`**:
   - **Method:** `GET` | **Resource path:** `/expenses` | **Integration target:** `ExpenseTrackerAPI`
   - **Method:** `POST` | **Resource path:** `/expenses` | **Integration target:** `ExpenseTrackerAPI`
   - **Method:** `DELETE` | **Resource path:** `/expenses/{id}` | **Integration target:** `ExpenseTrackerAPI`
   - Click **`Next`**.
6. **Step 3 — Configure stages:**
   - Keep `$default` with **Auto-deploy** turned ON &rarr; click **`Next`**.
7. **Step 4 — Review and create:**
   - Click **`Create`**.
8. Copy and save your **Invoke URL** shown at the top (looks like `https://abc123xyz.execute-api.eu-north-1.amazonaws.com`).

---

## 2. Attach Your Cognito Authorizer (Required for `userId` & Security)

Without this step, API Gateway won't verify the logged-in user and Lambda will return `401 Unauthorized`.

1. In the left sidebar of `ExpenseTrackerHTTPAPI`, click **`Authorization`**.
2. Go to the **`Manage authorizers`** tab &rarr; click **`Create`**:
   - **Authorizer type:** `JWT`
   - **Name:** `CognitoAuthorizer`
   - **Identity source:** `$request.header.Authorization` (default)
   - **Issuer URL:** `https://cognito-idp.eu-north-1.amazonaws.com/eu-north-1_zTmVfNrge`
   - **Audience:** Click **`Add audience`** and paste `22f6gmtbdtkfe8jtpefsp0e6s6`
   - Click **`Create`**.
3. Switch to the **`Attach authorizers to routes`** tab:
   - Attach **`CognitoAuthorizer`** to all 3 routes:
     - `GET /expenses`
     - `POST /expenses`
     - `DELETE /expenses/{id}`

---

## 3. Configure CORS

1. In the left sidebar, click **`CORS`** &rarr; click **`Configure`**.
2. Add:
   - **Access-Control-Allow-Origin:** `*`
   - **Access-Control-Allow-Headers:** `authorization`, `content-type`
   - **Access-Control-Allow-Methods:** `GET`, `POST`, `DELETE`, `OPTIONS`
3. Click **`Save`**.

---

## Next Step

Copy your **Invoke URL** (from step 1.8) and share it here so we can wire up **Step 4: React Native App (`services/expenseSyncService.ts`)**!
