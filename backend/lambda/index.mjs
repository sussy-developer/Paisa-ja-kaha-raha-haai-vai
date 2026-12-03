import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  QueryCommand,
  PutCommand,
  DeleteCommand,
} from '@aws-sdk/lib-dynamodb';

const TABLE_NAME = process.env.TABLE_NAME || 'ExpenseTrackerTable';

const ddbClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(ddbClient);

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
};

function response(statusCode, body) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body),
  };
}

function extractUserId(event) {
  const jwtSub = event?.requestContext?.authorizer?.jwt?.claims?.sub;
  const restSub = event?.requestContext?.authorizer?.claims?.sub;

  if (jwtSub) return jwtSub;
  if (restSub) return restSub;

  if (!event?.requestContext && event?.testUserId) {
    return String(event.testUserId);
  }

  return null;
}

function parseJsonBody(event) {
  if (!event?.body) return {};
  if (typeof event.body === 'object') return event.body;
  try {
    return JSON.parse(event.body);
  } catch {
    return null;
  }
}

export const handler = async (event) => {
  const method = (
    event?.requestContext?.http?.method ||
    event?.httpMethod ||
    ''
  ).toUpperCase();
  const path = event?.rawPath || event?.path || '/expenses';

  if (method === 'OPTIONS') {
    return response(200, { ok: true });
  }

  const userId = extractUserId(event);
  if (!userId) {
    return response(401, { message: 'Unauthorized: missing Cognito user identity.' });
  }

  try {
    // GET /expenses -> Fetch all expenses belonging to the signed-in user
    if (method === 'GET' && path.endsWith('/expenses')) {
      const result = await docClient.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: 'userId = :uid',
          ExpressionAttributeValues: {
            ':uid': userId,
          },
        })
      );

      const items = (result.Items || []).sort((a, b) => {
        const dateA = a.createdAt || a.id || '';
        const dateB = b.createdAt || b.id || '';
        return dateB.localeCompare(dateA);
      });

      return response(200, { items });
    }

    // POST /expenses -> Save a new expense for the signed-in user
    if (method === 'POST' && path.endsWith('/expenses')) {
      const body = parseJsonBody(event);
      if (body === null) {
        return response(400, { message: 'Invalid JSON request body.' });
      }

      if (!body.title || !body.amount) {
        return response(400, {
          message: 'Missing required fields: title and amount are required.',
        });
      }

      const item = {
        userId,
        id: String(body.id || Date.now()),
        title: String(body.title).trim(),
        amount: String(body.amount),
        date: String(body.date || new Date().toLocaleDateString('en-IN')),
        category: String(body.category || 'other'),
        iconBgColor: String(body.iconBgColor || '#352115'),
        createdAt: String(body.createdAt || new Date().toISOString()),
      };

      await docClient.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: item,
        })
      );

      return response(201, { item });
    }

    // DELETE /expenses/{id} -> Delete a specific expense owned by the signed-in user
    if (method === 'DELETE' && path.includes('/expenses/')) {
      const expenseId =
        event?.pathParameters?.id || path.split('/expenses/')[1]?.split('/')[0];

      if (!expenseId) {
        return response(400, { message: 'Missing expense id in path.' });
      }

      await docClient.send(
        new DeleteCommand({
          TableName: TABLE_NAME,
          Key: {
            userId,
            id: String(expenseId),
          },
        })
      );

      return response(200, { deletedId: String(expenseId) });
    }

    return response(404, { message: `Route not found: ${method} ${path}` });
  } catch (err) {
    console.error('DynamoDB Lambda error:', err);
    return response(500, {
      message: 'Internal server error',
      error: err?.message || 'Unknown error',
    });
  }
};
