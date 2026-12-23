function isValidISODate(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function normalizeTime(timeStr) {
    const t = String(timeStr || "").trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(t)) return null;
    return t.length === 5 ? `${t}:00` : t;
}

function validatePositiveIntParam(paramName = "id", label = paramName) {
    return (req, res, next) => {
        const val = Number(req.params[paramName]);
        if (!Number.isInteger(val) || val <= 0) {
            return res.status(400).json({ error: `Invalid ${label}.` });
        }
        req.params[paramName] = val;
        next();
    };
}

function validateBody(validatorFn) {
    return (req, res, next) => {
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
            return res.status(400).json({ error: "Request body must be a JSON object." });
        }
        const result = validatorFn(req.body, req);
        if (result && result.error) {
            return res.status(400).json({
                error: result.error,
                ...(result.details ? { details: result.details } : {})
            });
        }
        if (result && result.data) {
            req.validatedBody = result.data;
        }
        next();
    };
}

module.exports = {
    isValidISODate,
    normalizeTime,
    validatePositiveIntParam,
    validateBody
};
