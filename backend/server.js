const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const { assertAuthConfig, attachUser } = require("./auth");

try {
    assertAuthConfig();
} catch (err) {
    console.error(`Startup configuration error: ${err.message}`);
    process.exit(1);
}

const { testConnection } = require("./db");
const clinicsRouter = require("./routes/clinics");
const doctorsRouter = require("./routes/doctors");
const slotsRouter = require("./routes/slots");
const appointmentsRouter = require("./routes/appointments");
const authRouter = require("./routes/auth");
const healthRouter = require("./routes/health");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === "production";
if (IS_PROD) app.set("trust proxy", 1); // real visitor IP for rate limiting
const FRONTEND_DIST_DIR = path.resolve(__dirname, "..", "frontend", "dist");

function parseCorsOrigin(raw) {
    const val = String(raw || "").trim();
    if (!val) return ["http://localhost:5173"];
    if (val === "*") return "*";
    return val.split(",").map((s) => s.trim()).filter(Boolean);
}

const allowedOrigin = parseCorsOrigin(process.env.CORS_ORIGIN);

app.use(helmet());
app.use(
    cors({
        origin: allowedOrigin,
        credentials: allowedOrigin !== "*"
    })
);
app.use(express.json({ limit: "100kb" }));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests from this IP. Please try again later." }
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many authentication attempts. Please try again later." }
});

app.use("/api", apiLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);

app.use(attachUser);

// Health check
app.get("/api/ping", async (_req, res) => {
    try {
        await testConnection();
        res.json({ ok: true, database: "mysql" });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

// API routes
app.use("/api/clinics", clinicsRouter);
app.use("/api/doctors", doctorsRouter);
app.use("/api/slots", slotsRouter);
app.use("/api/appointments", appointmentsRouter);
app.use("/api/auth", authRouter);
app.use("/api/health", healthRouter);

// API 404 handler
app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
});

// Production: serve built React SPA from frontend/dist
if (IS_PROD && fs.existsSync(FRONTEND_DIST_DIR)) {
    app.use(express.static(FRONTEND_DIST_DIR));
    app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api")) return next();
        res.sendFile(path.join(FRONTEND_DIST_DIR, "index.html"));
    });
}

// Global JSON error handler
app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({ error: "Invalid JSON request body." });
    }
    console.error("API Error:", err);
    res.status(err.status || 500).json({
        error: err.message || "Internal server error"
    });
});

if (require.main === module) {
    app.listen(PORT, async () => {
        console.log(`Gram Arogya API running at http://localhost:${PORT}`);
        try {
            await testConnection();
            console.log(`MySQL connected successfully to database "${process.env.DB_NAME || "gram_arogya"}".`);
        } catch (err) {
            console.error(`MySQL connection failed (${err.code || "ERR"}): ${err.message}`);
        }
    });
}

module.exports = app;
