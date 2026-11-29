// Must be first: loads backend/.env before any other module reads process.env
import 'dotenv/config';
import { createApp } from './app';
import { connectToDatabase } from './config/database';

const port = process.env.PORT || 3001;

async function startServer() {
  // Connect first so the server never accepts requests it can't serve
  await connectToDatabase();
  createApp().listen(port, () => {
    console.log(`Backend server listening at http://localhost:${port}`);
  });
}

startServer();
