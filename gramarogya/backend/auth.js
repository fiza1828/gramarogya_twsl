const crypto = require("crypto");

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getAuthSecret() {
    const secret = String(process.env.AUTH_SECRET || "").trim();
    if (!secret) {
        throw new Error("Missing AUTH_SECRET environment variable. Set AUTH_SECRET in backend/.env before starting the server.");
    }
    return secret;
}

function assertAuthConfig() {
    return getAuthSecret();
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
    return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
    const [salt, keyHex] = String(storedHash || "").split(":");
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(String(password), salt, 64);
    const keyBuf = Buffer.from(keyHex, "hex");
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(user) {
    const secret = getAuthSecret();
    const payload = {
        user_id: user.user_id,
        email: user.email,
        role: user.role,
        name: user.name,
        exp: Date.now() + TOKEN_TTL_MS
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    return `${encoded}.${sig}`;
}

function verifyToken(token) {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const secret = getAuthSecret();
    const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
    }
    try {
        const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
        if (!payload.exp || Date.now() > payload.exp) return null;
        return payload;
    } catch {
        return null;
    }
}

function attachUser(req, _res, next) {
    const header = req.headers.authorization || "";
    const match = header.match(/^Bearer\s+(.+)$/i);
    req.user = match ? verifyToken(match[1]) : null;
    next();
}

function requireAuth(allowedRoles = null) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Authentication required. Please log in." });
        }
        if (Array.isArray(allowedRoles) && !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ error: "Access denied for your account role." });
        }
        next();
    };
}

module.exports = {
    assertAuthConfig,
    hashPassword,
    verifyPassword,
    signToken,
    verifyToken,
    attachUser,
    requireAuth
};
