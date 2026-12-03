# Step 1: Create the Amazon DynamoDB Table

**Important:** Create this table in the **same AWS Region** as your Amazon Cognito User Pool: **`eu-north-1` (Europe / Stockholm)** (from `config/amplify.ts`).

---

## 1. AWS Console Instructions (Click-by-Click)

1. Log in to the **AWS Management Console**.
2. In the top-right region selector, make sure **`Europe (Stockholm) eu-north-1`** is selected.
3. Search for **`DynamoDB`** in the top search bar and open it.
4. Click the orange **`Create table`** button.
5. Fill in the **Table details**:
   - **Table name:** `ExpenseTrackerTable`
   - **Partition key:** `userId` — Type: **`String`**
   - **Sort key:** `id` — Type: **`String`**
6. Under **Table settings**:
   - Select **`Customize settings`**
   - Under **Read/write capacity settings**, select **`On-demand`** (so you pay ₹0 when idle and never hit provisioned capacity errors).
   - Keep all other defaults (DynamoDB Standard, Encryption owned by Amazon DynamoDB).
7. Click **`Create table`** at the bottom.
8. Wait ~10–15 seconds until Status turns **`Active`**.

---

## 2. Optional: Same Setup via AWS CLI

If you ever want to create it from a terminal with AWS CLI configured:

```bash
aws dynamodb create-table \
  --region eu-north-1 \
  --cli-input-json file://backend/dynamodb/table-schema.json
```

---

## 3. Data Model (How Every Item Looks in DynamoDB)

DynamoDB is schema-less for non-key attributes, so only `userId` and `id` are defined during table creation. Our Lambda functions will store items matching `screens/HomeScreen/types.ts`:

```json
{
  "userId": "50d9a4c8-2041-70f2-abcd-1234567890ef",
  "id": "1733234567890",
  "title": "Coffee at Starbucks",
  "amount": "-₹250",
  "category": "coffee",
  "date": "Dec 03, 2026",
  "iconBgColor": "#352115",
  "createdAt": "2026-12-03T13:55:00.000Z"
}
```

### Why `userId` (Partition Key) + `id` (Sort Key)?
- **Fast fetching:** Fetching all expenses for one user only reads that user's `userId` partition (`Query`), never scanning other users' rows.
- **Built-in security:** Deleting an item requires `{ userId, id }`, and `userId` comes from the verified Cognito JWT token in Step 2/3—so no user can delete or read another user's expenses.
