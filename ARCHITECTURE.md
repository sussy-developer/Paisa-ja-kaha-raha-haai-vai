# Architecture & System Design Guide

> **Target Audience:** Junior Developers & New Team Contributors  
> **Project:** Paisa Ja Kaha Raha Hai Vai? (React Native Expense Tracker)  
> **Backend Ecosystem:** AWS Serverless (Cognito + AppSync + DynamoDB)  

---

## 1. High-Level Overview

This application is an **offline-first, cloud-synchronized personal finance tracker** built with **React Native (Expo)** and powered by **AWS Serverless infrastructure**.

### The Core Problem Solved
1. **Speed & Offline Experience:** Users want their expenses to save instantly without waiting for a spinning network loader or failing when in poor network coverage.
2. **Cross-Device & Reinstall Data Persistence:** If a user uninstalls the app, changes phones, or clears app cache, local device storage (`AsyncStorage`) is wiped. By backing up to **AWS DynamoDB** via **AWS AppSync** tied to **Amazon Cognito**, their data is restored the moment they log back in.

---

## 2. End-to-End System Architecture

The following diagram illustrates how the components communicate:

```mermaid
flowchart TD
    subgraph Client["Mobile Client (React Native + Expo)"]
        UI["UI Layer\n(Screens & Components)"]
        SyncService["Expense Sync Service\n(services/expenseSyncService.ts)"]
        LocalDB[("AsyncStorage\nDevice Cache")]
        AmplifyClient["Amplify Client\n(aws-amplify v6)"]
    end

    subgraph AWSCloud["AWS Serverless Cloud"]
        Cognito["Amazon Cognito\nUser Pool (eu-north-1)"]
        AppSync["AWS AppSync\nGraphQL API"]
        DynamoDB[("Amazon DynamoDB\nExpenses Table")]
    end

    UI -->|"1. User enters expense"| SyncService
    SyncService -->|"2. Fast Write (0ms)"| LocalDB
    SyncService -->|"3. Async Sync Call"| AmplifyClient

    AmplifyClient -->|"Authenticate / Token"| Cognito
    AmplifyClient -->|"4. GraphQL Mutation (with JWT)"| AppSync
    AppSync -->|"5. Resolver PutItem"| DynamoDB

    DynamoDB -.->|"Data Persisted"| AppSync
```

---

## 3. Data Flow & Scenarios

### Scenario A: App Launch & Data Hydration (Reinstall Recovery)
When the user launches the app or logs in after reinstalling:

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant App as HomeScreen (UI)
    participant Local as AsyncStorage
    participant Sync as expenseSyncService
    participant Auth as AWS Cognito
    participant API as AWS AppSync
    participant DB as DynamoDB

    User->>App: Opens App
    App->>Auth: getCurrentUser()
    Auth-->>App: returns userId (Cognito Sub)
    App->>Sync: syncAndLoadExpenses(userId)
    
    Sync->>Local: getItem('@user_expenses_list')
    Local-->>Sync: Return cached expenses (immediate 60fps render)
    Sync-->>App: Render local data immediately

    Sync->>API: listExpensesByUserQuery(userId)
    API->>DB: Query PK = userId
    DB-->>API: Expense records
    API-->>Sync: Cloud items list
    
    Note over Sync: Merges cloud & local items.<br/>Cloud data restores any missing history.
    Sync->>Local: setItem('@user_expenses_list', merged)
    Sync-->>App: Update state with restored expenses
```

### Scenario B: Adding a New Expense (Optimistic Dual-Write)
When a user records an expense:

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Screen as AddExpenseScreen
    participant Home as HomeScreen
    participant Sync as expenseSyncService
    participant Local as AsyncStorage
    participant API as AWS AppSync
    participant DB as DynamoDB

    User->>Screen: Enters amount, category, date & clicks Save
    Screen->>Home: onSaveExpense(formData)
    Home->>Sync: persistNewExpense(newExpense, userId, expenses)
    
    Sync->>Local: setItem('@user_expenses_list', updatedList)
    Note over Sync,Local: Saved to disk locally.<br/>UI updates instantly with zero lag.
    Sync-->>Home: Return updatedList to update React state
    
    Sync->>API: createExpenseMutation(input)
    API->>DB: PutItem into DynamoDB
    alt Success
        DB-->>API: Expense created
        API-->>Sync: Mutation OK
    else Network Offline / API Unreachable
        API-->>Sync: Network error caught
        Note over Sync: Caught in try/catch block.<br/>App does NOT crash, data safe locally!
    end
```

---

## 4. DynamoDB Schema Design

In DynamoDB, data is organized to serve the application's exact access patterns.

### Table: `Expenses`

| Field | Type | Description | Example |
|---|---|---|---|
| `id` | String (Primary Key / ID) | Unique expense identifier (timestamp or UUID) | `"1732958400000"` |
| `userId` | String (Partition Key / GSI) | Cognito User ID (`sub`) | `"eu-north-1:a1b2c3d4-..."` |
| `title` | String | Description or category title | `"Grocery Shopping"` |
| `date` | String | Expense date formatted | `"Nov 30, 2026"` |
| `amount` | String | Formatted currency amount | `"-₹450.00"` |
| `category` | String | Category slug | `"groceries"` |
| `iconBgColor` | String | Hex color for UI icon badge | `"#352115"` |
| `createdAt` | String (ISO 8601) | Timestamp of creation | `"2026-11-30T15:20:00.000Z"` |

### Access Patterns Supported
1. **Fetch all expenses for a logged-in user:**
   - Query: `listExpensesByUser(userId: $userId)`
   - Filter/Query Key: `userId = :currentUserId`
   - Efficiency: $O(1)$ partition lookup (fast, single-digit milliseconds).
2. **Delete an expense:**
   - Mutation: `deleteExpense(input: { id: $id })`
   - Key: `id = :id`

---

## 5. GraphQL API Layer (AWS AppSync)

The API layer is defined in [`schema.graphql`](file:///home/sussy-dev/development/projects/internship_project/expense_tracker/schema.graphql):

```graphql
type Expense {
  id: ID!
  userId: String!
  title: String!
  date: String!
  amount: String!
  category: String
  iconBgColor: String
  createdAt: AWSDateTime
}

type ExpenseConnection {
  items: [Expense]
  nextToken: String
}

input CreateExpenseInput {
  id: ID!
  userId: String!
  title: String!
  date: String!
  amount: String!
  category: String
  iconBgColor: String
  createdAt: AWSDateTime
}

input DeleteExpenseInput {
  id: ID!
}

type Query {
  listExpensesByUser(userId: String!): ExpenseConnection
  getExpense(id: ID!): Expense
}

type Mutation {
  createExpense(input: CreateExpenseInput!): Expense
  deleteExpense(input: DeleteExpenseInput!): Expense
}
```

---

## 6. Codebase Anatomy & Responsibilities

For junior developers joining the team, here is where every key piece of code lives:

```text
├── App.tsx                        # Master screen state machine (getStarted -> login/signup -> home)
├── config/
│   └── amplify.ts                 # AWS Cognito & AppSync configuration with AsyncStorage token provider
├── graphql/
│   ├── mutations.ts               # GraphQL mutation strings (createExpense, deleteExpense)
│   └── queries.ts                 # GraphQL query strings (listExpensesByUser)
├── services/
│   └── expenseSyncService.ts      # Core persistence engine (AsyncStorage + AppSync merge logic)
├── screens/
│   ├── GetStartedScreen/          # Onboarding video background with fallback image
│   ├── LoginScreen/               # Cognito authentication screen
│   ├── SignupScreen/              # Account registration & confirmation
│   ├── VerifyEmailScreen/         # 6-digit email confirmation code handler
│   ├── HomeScreen/                # Main dashboard orchestrator (summary cards, recent expenses)
│   ├── AddExpenseScreen/          # Modal/screen to capture amount, date, and category
│   ├── AllExpensesScreen/         # Full searchable history with delete capability
│   ├── AnalyticsScreen/           # Category distribution & charts
│   └── ProfileScreen/             # User info display & sign out
└── assets/                        # App icons (FIcon.png), video assets, and background visuals
```

---

## 7. Key Engineering Patterns to Understand

### A. The Dual-Write Pattern (Local-First)
In mobile apps, waiting for cloud network roundtrips before updating the UI creates sluggish interfaces.
- **Pattern:** We write to `@react-native-async-storage/async-storage` **first**. The UI updates instantly at 60/120 FPS.
- Then, we trigger the AppSync GraphQL mutation **asynchronously in the background**.

### B. Fail-Safe Error Isolation
Look inside [`services/expenseSyncService.ts`](file:///home/sussy-dev/development/projects/internship_project/expense_tracker/services/expenseSyncService.ts):
```typescript
try {
  const apiClient = getApiClient();
  if (apiClient && userId) {
    await apiClient.graphql({ ... });
  }
} catch (cloudErr) {
  console.log('Cloud upload note (saved locally):', cloudErr);
}
```
**Rule for Juniors:** *Never allow a cloud or network error to crash the user's phone.* If the user has no internet connection (e.g. in an elevator or on airplane mode), the app catches the error and silently continues using the local database.

### C. Cognito Token Adapter for React Native
AWS Amplify was initially built for the web (where `window.localStorage` is synchronous). On React Native, storage is asynchronous. In [`config/amplify.ts`](file:///home/sussy-dev/development/projects/internship_project/expense_tracker/config/amplify.ts), we supply `cognitoUserPoolsTokenProvider.setKeyValueStorage(...)` using `AsyncStorage` so that the user stays securely logged in across app restarts.

---

## 8. Quick Developer Checklist

When adding a new feature:

1. **Adding a new field to an Expense (e.g., `notes` or `receiptUrl`):**
   - Update type in `screens/HomeScreen/types.ts`.
   - Update [`schema.graphql`](file:///home/sussy-dev/development/projects/internship_project/expense_tracker/schema.graphql).
   - Update mutation input in [`graphql/mutations.ts`](file:///home/sussy-dev/development/projects/internship_project/expense_tracker/graphql/mutations.ts).
   - Update `persistNewExpense` in [`services/expenseSyncService.ts`](file:///home/sussy-dev/development/projects/internship_project/expense_tracker/services/expenseSyncService.ts).
   - Update `AddExpenseScreen` UI input field.

2. **Verifying Type Safety:**
   ```bash
   npx tsc --noEmit
   ```
   Always ensure zero TypeScript errors before committing!

3. **Running Locally:**
   ```bash
   npx expo start
   ```
