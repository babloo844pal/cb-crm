import fs from 'fs';
import path from 'path';
import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

let cachedApp: App | null = null;

function parseJsonServiceAccount(rawJson: string): ServiceAccount | null {
  const parsed = JSON.parse(rawJson) as {
    project_id?: string;
    projectId?: string;
    client_email?: string;
    clientEmail?: string;
    private_key?: string;
    privateKey?: string;
  };
  const projectId = parsed.projectId ?? parsed.project_id;
  const clientEmail = parsed.clientEmail ?? parsed.client_email;
  const privateKey = (parsed.privateKey ?? parsed.private_key)?.replace(/\\n/g, '\n');
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

function parseServiceAccount(): ServiceAccount | null {
  // 1. Optional JSON string in environment variable (best for cloud PaaS / containers)
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawJson && rawJson.trim().length > 0) {
    try {
      const parsed = parseJsonServiceAccount(rawJson);
      if (parsed) return parsed;
    } catch {
      throw new Error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON environment variable.');
    }
  }

  // 2. Optional path to local service account JSON file (strictly resolved inside cwd or absolute)
  const keyFilePath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (keyFilePath && keyFilePath.trim().length > 0) {
    const resolved = path.isAbsolute(keyFilePath)
      ? keyFilePath
      : path.resolve(/*turbopackIgnore: true*/ process.cwd(), keyFilePath);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      try {
        const fileContent = fs.readFileSync(resolved, 'utf8');
        const parsed = parseJsonServiceAccount(fileContent);
        if (parsed) return parsed;
      } catch {
        throw new Error('Invalid Firebase service account JSON file.');
      }
    }
  }

  // 3. Individual environment variables
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }

  return null;
}

export function isFirebaseAdminConfigured(): boolean {
  try {
    return parseServiceAccount() !== null;
  } catch {
    return false;
  }
}

export function getFirebaseAdminAuth(): Auth {
  if (!cachedApp) {
    const existing = getApps();
    if (existing.length > 0) {
      cachedApp = existing[0];
    } else {
      const serviceAccount = parseServiceAccount();
      if (!serviceAccount) {
        throw new Error(
          'Firebase Admin SDK is not configured. Set FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_JSON, or FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY.'
        );
      }
      cachedApp = initializeApp({
        credential: cert(serviceAccount),
      });
    }
  }

  return getAuth(cachedApp);
}
