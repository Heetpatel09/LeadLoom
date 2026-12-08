import 'dotenv/config';
import bcrypt from 'bcrypt';
import { connectDatabase } from '../config/db.js';
import User from '../models/User.js';

const required = ['MONGODB_URI', 'ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

try {
  await connectDatabase();
  const existingAdmin = await User.findOne({ role: 'Admin' });
  if (existingAdmin) { console.log('Admin already exists; seed skipped.'); process.exit(0); }
  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  if (await User.exists({ email })) throw new Error('ADMIN_EMAIL is already used by another account');
  if (process.env.ADMIN_PASSWORD.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');
  await User.create({ name: process.env.ADMIN_NAME.trim(), email, passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: 'Admin', isActive: true });
  console.log('Admin created successfully.');
  process.exit(0);
} catch (error) {
  console.error(`Admin seed failed: ${error.message}`);
  process.exit(1);
}
