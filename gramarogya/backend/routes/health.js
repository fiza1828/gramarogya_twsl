const express = require("express");
const { pool } = require("../db");
const { requireAuth } = require("../auth");
const { validateBody, validatePositiveIntParam } = require("../middleware/validate");

const router = express.Router();

const validateHealthBody = validateBody((body) => {
    const title = String(body.title || "").trim();
    const category = String(body.category || "").trim();
    const content = String(body.content || "").trim();
    if (title.length < 3 || !category || content.length < 10) {
        return { error: "title (min 3 chars), category and content (min 10 chars) are required." };
    }
    return { data: { title, category, content } };
});

// GET /api/health
router.get("/", async (_req, res, next) => {
    try {
        const [rows] = await pool.query("SELECT info_id, title, category, content FROM health_info ORDER BY info_id ASC");
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// POST /api/health (Admin)
router.post("/", requireAuth(["Admin"]), validateHealthBody, async (req, res, next) => {
    try {
        const { title, category, content } = req.validatedBody;
        const [result] = await pool.query(
            "INSERT INTO health_info (title, category, content) VALUES (?, ?, ?)",
            [title, category, content]
        );
        res.status(201).json({ info_id: result.insertId, title, category, content });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "A health topic with this title already exists." });
        }
        next(err);
    }
});

// PUT /api/health/:id (Admin)
router.put(
    "/:id",
    requireAuth(["Admin"]),
    validatePositiveIntParam("id", "info_id"),
    validateHealthBody,
    async (req, res, next) => {
        try {
            const infoId = req.params.id;
            const { title, category, content } = req.validatedBody;
            const [result] = await pool.query(
                "UPDATE health_info SET title = ?, category = ?, content = ? WHERE info_id = ?",
                [title, category, content, infoId]
            );
            if (!result.affectedRows) return res.status(404).json({ error: "Health topic not found." });
            res.json({ info_id: infoId, title, category, content });
        } catch (err) {
            if (err.code === "ER_DUP_ENTRY") {
                return res.status(409).json({ error: "A health topic with this title already exists." });
            }
            next(err);
        }
    }
);

// DELETE /api/health/:id (Admin)
router.delete(
    "/:id",
    requireAuth(["Admin"]),
    validatePositiveIntParam("id", "info_id"),
    async (req, res, next) => {
        try {
            const infoId = req.params.id;
            const [result] = await pool.query("DELETE FROM health_info WHERE info_id = ?", [infoId]);
            if (!result.affectedRows) return res.status(404).json({ error: "Health topic not found." });
            res.json({ deleted: true, info_id: infoId });
        } catch (err) {
            next(err);
        }
    }
);

module.exports = router;
