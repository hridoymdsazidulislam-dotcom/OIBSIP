import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { env } from './env.ts';

export type DbMode = 'mongodb' | 'local';

let activeMode: DbMode = 'local';
let lastDbNotice: string | null = null;

export async function connectDatabase(): Promise<DbMode> {
  if (env.mongodbUri) {
    try {
      await mongoose.connect(env.mongodbUri, {
        serverSelectionTimeoutMS: 4000,
        connectTimeoutMS: 4000,
        family: 4,
      });
      activeMode = 'mongodb';
      lastDbNotice = null;
      console.log('Connected to MongoDB via Mongoose');
      return activeMode;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      lastDbNotice = msg;
      console.log(
        'MongoDB unavailable (check Atlas IP Access List 0.0.0.0/0); using local persistent JSON store:',
        msg
      );
    }
  }

  const dataDir = path.resolve(process.cwd(), 'server', 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  activeMode = 'local';
  console.log('Using local persistent data store (server/data/store.json)');
  return activeMode;
}

export function getDbMode(): DbMode {
  return activeMode;
}

export function getDbNotice(): string | null {
  return lastDbNotice;
}
