import mongoose from 'mongoose';
import { getMongoUri, getConnectOptions, explainConnectionError } from './db-config';
import { Transaction } from '../models/Transaction';
import { Activity } from '../models/Activity';

// Connects to MongoDB and stops the process with a readable message if that fails
export async function connectToDatabase() {
  try {
    await mongoose.connect(getMongoUri(), getConnectOptions());
    // Create the collections (and indexes) if this is a brand new database
    await Promise.all([Transaction.init(), Activity.init()]);
    console.log(`Connected to MongoDB database "${mongoose.connection.name}".`);
  } catch (error) {
    console.error(explainConnectionError(error));
    process.exit(1);
  }
}
