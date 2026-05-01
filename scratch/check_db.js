import db from '../src/sender/models/db.js';
import bcrypt from 'bcryptjs';

const users = db.prepare("SELECT * FROM users").all();
console.log("Users in DB:", users.map(u => ({ username: u.username, isAdmin: u.isAdmin, suspended: u.isSuspended })));

// Reset admin if needed
const hashed = await bcrypt.hash("admin123", 10);
db.prepare("UPDATE users SET password = ? WHERE username = 'admin'").run(hashed);
console.log("Admin password reset to admin123");
