const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

const { pool } = require("../db");
const { hashPassword } = require("../auth");

const DEMO_USERS = [
    {
        name: "Admin User",
        email: "admin@gramarogya.org",
        password: "Password@123",
        phone: "9845000001",
        role: "Admin",
        address: "Dharwad District Office",
        locale_code: "en"
    },
    {
        name: "Clinic Staff",
        email: "staff@gramarogya.org",
        password: "Password@123",
        phone: "9845000002",
        role: "Clinic Staff",
        address: "Hubballi Rural Health Centre",
        locale_code: "en"
    },
    {
        name: "Basavaraj Patient",
        email: "patient@gramarogya.org",
        password: "Password@123",
        phone: "9845000003",
        role: "Patient",
        address: "Unkal Village, Hubballi",
        locale_code: "en"
    }
];

if (process.env.DEMO_PASSWORD) {
    DEMO_USERS.forEach((u) => { u.password = process.env.DEMO_PASSWORD; });
}

async function seedUsers() {
    try {
        for (const u of DEMO_USERS) {
            const passwordHash = hashPassword(u.password);
            await pool.query(
                `INSERT INTO users (name, email, password_hash, phone, role, address, locale_code)
                 VALUES (?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    name = VALUES(name),
                    password_hash = VALUES(password_hash),
                    phone = VALUES(phone),
                    role = VALUES(role),
                    address = VALUES(address),
                    locale_code = VALUES(locale_code)`,
                [u.name, u.email, passwordHash, u.phone, u.role, u.address, u.locale_code]
            );
        }

        console.log("Demo users seeded successfully:\n");
        console.table(
            DEMO_USERS.map((u) => ({
                Role: u.role,
                Email: u.email,
                Password: u.password,
                Phone: u.phone
            }))
        );
    } catch (err) {
        console.error("Failed to seed demo users:", err.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

seedUsers();
