import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, '..', 'data', 'sender.db');

async function addAdmin() {
    const args = process.argv.slice(2);
    if (args.length < 2) {
        console.log("❌ Usage: node scripts/add_admin.js <username> <password>");
        process.exit(1);
    }

    const [username, password] = args;
    const db = new Database(dbPath);

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const id = uuidv4();
        const email = `${username}@leadhunter.internal`;

        db.prepare(
            "INSERT INTO users (id, username, email, password, subscriptionPlan, isAdmin) VALUES (?, ?, ?, ?, 'premium', 1)"
        ).run(id, username, email, hashedPassword);

        console.log(`✅ Admin account '${username}' created successfully!`);
        console.log(`   Username: ${username}`);
        console.log(`   Password: ${password}`);
    } catch (e) {
        if (e.message.includes('UNIQUE')) {
            console.log(`⚠️ User '${username}' already exists. Updating to Admin...`);
            db.prepare("UPDATE users SET isAdmin = 1, subscriptionPlan = 'premium' WHERE username = ?").run(username);
            console.log(`✅ User '${username}' is now an Admin.`);
        } else {
            console.error('❌ Error:', e.message);
        }
    } finally {
        db.close();
    }
}

addAdmin();
