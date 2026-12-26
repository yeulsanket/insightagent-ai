import mongoose from 'mongoose';
import { env } from './env.js';

let gridFSBucket = null;

mongoose.connection.on('connected', () => {
  gridFSBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'datasets',
  });
  console.log(`[MongoDB] Connected to ${mongoose.connection.host}/${mongoose.connection.name}`);
});

mongoose.connection.on('error', (err) => {
  console.error('[MongoDB] Connection error:', err.message);
});

mongoose.connection.on('disconnected', () => {
  gridFSBucket = null;
  console.warn('[MongoDB] Disconnected');
});

export async function connectDB() {
  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    return true;
  } catch (err) {
    console.error(`[MongoDB] Failed to connect: ${err.message}`);
    console.error(
      '[MongoDB] Server will still start so /api/health reports DB status. Check MONGODB_URI in server/.env.'
    );
    return false;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

export function getDBStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}

export function isDBConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * GridFS bucket pre-wired for Phase 2 (large CSV/Excel/JSON uploads > 16MB).
 */
export function getGridFSBucket() {
  if (!gridFSBucket) {
    throw new Error('MongoDB GridFS bucket is not initialized. Ensure DB is connected.');
  }
  return gridFSBucket;
}
