# Step 2: Create & Test the AWS Lambda Function

**Region:** Make sure you stay in **`Europe (Stockholm) eu-north-1`** (same region as your DynamoDB table and Cognito User Pool).

Because AWS Lambda's **Node.js 20.x / 22.x** runtime already includes AWS SDK v3 (`@aws-sdk/client-dynamodb` and `@aws-sdk/lib-dynamodb`), you do **not** need `npm install` or `.zip` uploads. You can paste `backend/lambda/index.mjs` straight into the AWS Console!

---

## 1. Create the Lambda Function

1. In the AWS Management Console (top-right region = **`eu-north-1`**), search for **`Lambda`** and open it.
2. Click **`Create function`**.
3. Choose **`Author from scratch`**.
4. Configure:
   - **Function name:** `ExpenseTrackerAPI`
   - **Runtime:** **`Node.js 22.x`** (or `Node.js 20.x`)
   - **Architecture:** `x86_64` (default)
5. Click **`Create function`**.

---

## 2. Paste the Lambda Code

1. Inside `ExpenseTrackerAPI`, go to the **`Code`** tab.
2. Open `index.mjs` in the inline editor.
3. Delete the default boilerplate code and paste the entire contents of [`backend/lambda/index.mjs`](index.mjs).
4. Click **`Deploy`** (important — Lambda does not save live changes until you click Deploy!).

---

## 3. Add Environment Variable

1. Go to the **`Configuration`** tab &rarr; **`Environment variables`** &rarr; **`Edit`**.
2. Click **`Add environment variable`**:
   - **Key:** `TABLE_NAME`
   - **Value:** `ExpenseTrackerTable`
3. Click **`Save`**.

---

## 4. Give Lambda Permission to Read/Write DynamoDB

By default, a new Lambda can only write logs, not touch DynamoDB. Let's grant it DynamoDB access:

1. Stay in **`Configuration`** tab &rarr; click **`Permissions`** on the left menu.
2. Under **Execution role**, click the blue **Role name** link (opens AWS IAM in a new tab).
3. In IAM, click **`Add permissions`** &rarr; **`Attach policies`**.
4. Search for **`AmazonDynamoDBFullAccess`** (or create a custom inline policy scoped only to `ExpenseTrackerTable`), check the box, and click **`Add permissions`**.
   - *(Tip for production/later: you can restrict the IAM policy strictly to `arn:aws:dynamodb:eu-north-1:*:table/ExpenseTrackerTable` with actions `dynamodb:Query`, `dynamodb:PutItem`, `dynamodb:DeleteItem`.)*

---

## 5. Test Lambda Directly Against DynamoDB

Back in the **`ExpenseTrackerAPI`** Lambda page, go to the **`Test`** tab:

1. **Test Create (`POST`):**
   - Select **Create new event** &rarr; Event name: `TestCreate`
   - Paste `testCreateExpense` from [`backend/lambda/test-events.json`](test-events.json).
   - Click **`Test`**. You should see `"statusCode": 201`!
2. **Test Read (`GET`):**
   - Create another test event `TestGet` using `testGetExpenses` from `test-events.json`.
   - Click **`Test`**. You should see `"statusCode": 200` with `"Morning Chai"` inside `items`!
   - Open **DynamoDB &rarr; Tables &rarr; `ExpenseTrackerTable` &rarr; Explore table items** — you will see `"Morning Chai"` stored in your cloud database!
3. **Test Delete (`DELETE`):**
   - Run `testDeleteExpense` — `"statusCode": 200` with `{"deletedId": "1733234567890"}`.
