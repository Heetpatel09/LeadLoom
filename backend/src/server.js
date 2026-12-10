import 'dotenv/config';
import { createServer } from 'node:http';
import app from './app.js';
import { connectDatabase } from './config/db.js';
import { initializeSocket } from './config/socket.js';
import { checkTaskReminders } from './services/taskService.js';

const port = process.env.PORT || 5001;
const server = createServer(app);
initializeSocket(server);

connectDatabase().then(() => {
  server.listen(port, () => {
    console.log(`LeadLoom API listening on port ${port}`);
    if (process.env.NODE_ENV !== 'test') {
      checkTaskReminders().catch((error) => console.error('Initial task reminder sweep failed:', error.message));
    }
  });
  if (process.env.NODE_ENV !== 'test') {
    const timer = setInterval(() => {
      checkTaskReminders().catch((error) => console.error('Task reminder sweep failed:', error.message));
    }, 15 * 60 * 1000);
    timer.unref();
  }
}).catch((error) => {
  console.error('Database connection failed:', error.message);
  process.exit(1);
});
