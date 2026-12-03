import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchAuthSession } from 'aws-amplify/auth';
import { Expense } from '../screens/HomeScreen/types';

export const STORAGE_KEY = '@user_expenses_list';
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  'https://dm6tsclgz5.execute-api.eu-north-1.amazonaws.com';

/**
 * Retrieves the signed-in user's Cognito ID token (JWT) for API Gateway Authorization.
 * Note: HTTP API JWT Authorizers validate the `aud` claim against the App Client ID,
 * which is present on the Cognito ID token.
 */
async function getAuthToken(): Promise<string | null> {
  try {
    const session = await fetchAuthSession();
    return session.tokens?.idToken?.toString() ?? null;
  } catch (error) {
    console.log('Unable to fetch Cognito session token:', error);
    return null;
  }
}

/**
 * Helper to perform authenticated JSON requests to API Gateway -> Lambda -> DynamoDB.
 */
async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T | null> {
  const token = await getAuthToken();
  if (!token) {
    console.log('Skipping cloud sync: no active Cognito ID token.');
    return null;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    const errorBody = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${errorBody || res.statusText}`);
  }

  return (await res.json()) as T;
}

/**
 * Loads expenses from local storage, then syncs with AWS Lambda + DynamoDB.
 * If the user reinstalled the app and local storage is empty, restores all past expenses from DynamoDB.
 */
export async function syncAndLoadExpenses(userId: string): Promise<Expense[]> {
  let localExpenses: Expense[] = [];

  // 1. Load local expenses from AsyncStorage for instant UI rendering
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored) {
      localExpenses = JSON.parse(stored);
    }
  } catch (err) {
    console.log('Error reading local expenses:', err);
  }

  // 2. Fetch cloud expenses from API Gateway -> Lambda -> DynamoDB
  try {
    if (userId) {
      const data = await apiRequest<{ items?: Expense[] }>('/expenses', {
        method: 'GET',
      });

      const cloudItems = data?.items || [];

      if (cloudItems.length > 0) {
        const itemMap = new Map<string, Expense>();
        cloudItems.forEach((item) => itemMap.set(item.id, item));
        localExpenses.forEach((item) => {
          if (!itemMap.has(item.id)) {
            itemMap.set(item.id, item);
          }
        });

        const mergedExpenses = Array.from(itemMap.values());
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mergedExpenses));
        return mergedExpenses;
      }
    }
  } catch (cloudErr) {
    console.log('Cloud sync note (will use local cache):', cloudErr);
  }

  return localExpenses;
}

/**
 * Saves a new expense to local storage immediately, and syncs to DynamoDB via AWS Lambda.
 */
export async function persistNewExpense(
  expense: Expense,
  userId: string,
  currentList: Expense[]
): Promise<Expense[]> {
  const updatedList = [expense, ...currentList];

  // 1. Save to local device storage immediately
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
  } catch (e) {
    console.log('Error saving to AsyncStorage:', e);
  }

  // 2. Sync to AWS Lambda -> DynamoDB
  try {
    if (userId) {
      await apiRequest<{ item: Expense }>('/expenses', {
        method: 'POST',
        body: JSON.stringify({
          id: expense.id,
          title: expense.title,
          date: expense.date,
          amount: expense.amount,
          category: expense.category || 'other',
          iconBgColor: expense.iconBgColor || '#352115',
          createdAt: new Date().toISOString(),
        }),
      });
    }
  } catch (cloudErr) {
    console.log('Cloud upload note (saved locally):', cloudErr);
  }

  return updatedList;
}

/**
 * Deletes an expense from local storage and deletes it from DynamoDB via AWS Lambda.
 */
export async function removeExpense(
  id: string,
  currentList: Expense[]
): Promise<Expense[]> {
  const updatedList = currentList.filter((item) => item.id !== id);

  // 1. Delete from local storage
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
  } catch (e) {
    console.log('Error updating AsyncStorage:', e);
  }

  // 2. Delete from AWS Lambda -> DynamoDB
  try {
    await apiRequest<{ deletedId: string }>(
      `/expenses/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    );
  } catch (cloudErr) {
    console.log('Cloud delete note (deleted locally):', cloudErr);
  }

  return updatedList;
}

/**
 * Clears local cached expenses on explicit sign-out so another account on the same device
 * does not inherit the previous user's cached items.
 */
export async function clearLocalExpenseCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.log('Error clearing local expense cache:', e);
  }
}
