require("dotenv").config();

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mysql = require("mysql2/promise");
const { Server } = require("socket.io");


// ========================================
// CONFIGURATION
// ========================================

const PORT = Number(process.env.PORT) || 5000;

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    console.error("❌ JWT_SECRET is missing. Add it to backend/.env");
    process.exit(1);
}

const CLIENT_ORIGINS = (
    process.env.CLIENT_ORIGINS ||
    "http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174"
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const CATEGORIES = [
    "Gaming",
    "Music",
    "Sports",
    "Technology",
    "Creative",
    "Just Chatting",
    "Education",
    "Entertainment"
];

const VISIBILITIES = ["Public", "Private"];

const REACTIONS = ["❤️", "🔥", "😂", "👏", "😮"];

const SLOW_MODE_OPTIONS = [0, 5, 10, 30, 60];

const THUMBNAIL_DIR = path.join(__dirname, "uploads", "thumbnails");

fs.mkdirSync(THUMBNAIL_DIR, { recursive: true });

// Optional: serve the built web app from this server (used by the
// one-click launcher). Set CLIENT_DIST to the folder of a `vite build`.
const CLIENT_DIST = process.env.CLIENT_DIST && fs.existsSync(path.join(process.env.CLIENT_DIST, "index.html"))
    ? path.resolve(process.env.CLIENT_DIST)
    : null;

// How long a stream stays "Live" after the broadcaster
// drops (e.g. page refresh) before it is marked Ended.
const BROADCASTER_GRACE_MS = 30 * 1000;


// ========================================
// DATABASE
// ========================================

const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: Number(process.env.DB_PORT) || 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: false
});


async function ensureColumn(table, column, definition) {

    const [rows] = await db.query(
        `SELECT COLUMN_NAME
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = ?
           AND COLUMN_NAME = ?`,
        [table, column]
    );

    if (rows.length === 0) {
        await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
        console.log(`🛠  Added column ${table}.${column}`);
    }

}


// Creates missing tables/columns. Only ever ADDS things,
// so it is safe to run against an existing database.

async function initDatabase() {

    await db.query(`
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(50) NOT NULL UNIQUE,
            email VARCHAR(100) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await db.query(`
        CREATE TABLE IF NOT EXISTS streams (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            title VARCHAR(150) NOT NULL,
            category VARCHAR(50) NOT NULL,
            description TEXT NULL,
            visibility ENUM('Public','Private') DEFAULT 'Public',
            status ENUM('Scheduled','Live','Ended') DEFAULT 'Scheduled',
            stream_key VARCHAR(100) NOT NULL UNIQUE,
            viewers INT DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY user_id (user_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await ensureColumn("users", "bio", "VARCHAR(300) NULL");
    await ensureColumn("streams", "started_at", "DATETIME NULL");
    await ensureColumn("streams", "slow_mode", "INT NOT NULL DEFAULT 0");
    await ensureColumn("streams", "pinned_message", "VARCHAR(300) NULL");
    await ensureColumn("streams", "thumbnail_at", "DATETIME NULL");
    await ensureColumn("streams", "ended_at", "DATETIME NULL");
    await ensureColumn("streams", "peak_viewers", "INT NOT NULL DEFAULT 0");

    await db.query(`
        CREATE TABLE IF NOT EXISTS chat_messages (
            id INT AUTO_INCREMENT PRIMARY KEY,
            stream_id INT NOT NULL,
            user_id INT NULL,
            username VARCHAR(50) NOT NULL,
            text VARCHAR(500) NOT NULL,
            is_creator TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY stream_id (stream_id),
            FOREIGN KEY (stream_id) REFERENCES streams(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await db.query(`
        CREATE TABLE IF NOT EXISTS follows (
            follower_id INT NOT NULL,
            followed_id INT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (follower_id, followed_id),
            KEY followed_id (followed_id),
            FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (followed_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Chat bans are per channel (stream owner). NULL expires_at = permanent.
    await db.query(`
        CREATE TABLE IF NOT EXISTS channel_bans (
            channel_id INT NOT NULL,
            user_id INT NOT NULL,
            expires_at DATETIME NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (channel_id, user_id),
            FOREIGN KEY (channel_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // No broadcaster can be connected right after a restart,
    // so any stream still flagged Live was interrupted.
    await db.query(`
        UPDATE streams
        SET status = 'Ended', ended_at = COALESCE(ended_at, NOW()), viewers = 0
        WHERE status = 'Live'
    `);

}


// ========================================
// HELPERS
// ========================================

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}


const USERNAME_RE = /^[A-Za-z0-9_]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


function parseId(value) {

    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0) {
        throw new HttpError(400, "Invalid id");
    }

    return id;

}


function signToken(user) {
    return jwt.sign(
        { id: user.id, username: user.username, email: user.email },
        JWT_SECRET,
        { expiresIn: "7d" }
    );
}


function verifyToken(token) {
    try {
        return jwt.verify(token, JWT_SECRET);
    } catch {
        return null;
    }
}


function readBearer(req) {

    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");

    return scheme === "Bearer" && token ? token : null;

}


function requireAuth(req, res, next) {

    const token = readBearer(req);

    if (!token) {
        return res.status(401).json({ message: "Authentication required" });
    }

    const decoded = verifyToken(token);

    if (!decoded) {
        return res.status(401).json({ message: "Invalid or expired token" });
    }

    req.user = decoded;
    next();

}


function optionalAuth(req, res, next) {
    const token = readBearer(req);
    req.user = token ? verifyToken(token) : null;
    next();
}


// Tiny in-memory rate limiter (per IP) for auth endpoints.

function rateLimit({ windowMs, max }) {

    const hits = new Map();

    setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits) {
            if (entry.reset < now) hits.delete(key);
        }
    }, windowMs).unref();

    return (req, res, next) => {

        const key = req.ip;
        const now = Date.now();
        const entry = hits.get(key);

        if (!entry || entry.reset < now) {
            hits.set(key, { count: 1, reset: now + windowMs });
            return next();
        }

        entry.count += 1;

        if (entry.count > max) {
            res.set("Retry-After", Math.ceil((entry.reset - now) / 1000));
            return res.status(429).json({
                message: "Too many attempts. Please wait a few minutes and try again."
            });
        }

        next();

    };

}


function serializeStream(row, { includeKey = false } = {}) {

    const stream = {
        id: row.id,
        title: row.title,
        category: row.category,
        description: row.description || "",
        visibility: row.visibility,
        status: row.status,
        viewers: liveViewerCount(row.id, row.status),
        peakViewers: row.peak_viewers || 0,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        createdAt: row.created_at,
        slowMode: row.slow_mode || 0,
        pinnedMessage: row.pinned_message || null,
        thumbnailUrl: row.thumbnail_at
            ? `/thumbnails/${row.id}.jpg?v=${new Date(row.thumbnail_at).getTime()}`
            : null
    };

    if (row.creator !== undefined) {
        stream.creator = row.creator;
    }

    if (includeKey) {
        stream.streamKey = row.stream_key;
    }

    return stream;

}


// ========================================
// EXPRESS APP
// ========================================

const app = express();

app.disable("x-powered-by");

app.use(cors({ origin: CLIENT_ORIGINS }));

app.use(express.json({ limit: "50kb" }));

app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("X-Frame-Options", "DENY");
    res.set("Referrer-Policy", "no-referrer");
    next();
});


app.use("/thumbnails", express.static(THUMBNAIL_DIR, {
    maxAge: "1h",
    fallthrough: false,
    setHeaders: (res) => res.set("Cross-Origin-Resource-Policy", "cross-origin")
}));


if (CLIENT_DIST) {
    app.use(express.static(CLIENT_DIST, {
        maxAge: "7d",
        setHeaders: (res, file) => {
            if (file.endsWith("index.html")) res.set("Cache-Control", "no-cache");
        }
    }));
}


app.get("/", (req, res) => {
    res.json({ message: "StreamX API is running 🚀" });
});


app.get("/api/health", async (req, res) => {

    try {
        await db.query("SELECT 1");
        res.json({ status: "ok", database: "connected", uptime: process.uptime() });
    } catch {
        res.status(503).json({ status: "degraded", database: "unavailable" });
    }

});


const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });


// ========================================
// AUTH
// ========================================

app.post("/api/register", authLimiter, async (req, res) => {

    const username = String(req.body?.username || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!username || !email || !password) {
        throw new HttpError(400, "All fields are required");
    }

    if (!USERNAME_RE.test(username)) {
        throw new HttpError(400, "Username must be 3–30 characters: letters, numbers or underscores");
    }

    if (!EMAIL_RE.test(email) || email.length > 100) {
        throw new HttpError(400, "Please enter a valid email address");
    }

    if (password.length < 6 || password.length > 128) {
        throw new HttpError(400, "Password must be between 6 and 128 characters");
    }

    const [existing] = await db.query(
        "SELECT id FROM users WHERE username = ? OR email = ?",
        [username, email]
    );

    if (existing.length > 0) {
        throw new HttpError(409, "Username or email already exists");
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    try {

        const [result] = await db.query(
            "INSERT INTO users (username, email, password) VALUES (?, ?, ?)",
            [username, email, hashedPassword]
        );

        res.status(201).json({
            message: "Account created successfully",
            userId: result.insertId
        });

    } catch (error) {

        if (error.code === "ER_DUP_ENTRY") {
            throw new HttpError(409, "Username or email already exists");
        }

        throw error;

    }

});


app.post("/api/login", authLimiter, async (req, res) => {

    const email = String(req.body?.email || "").trim();
    const password = String(req.body?.password || "");

    if (!email || !password) {
        throw new HttpError(400, "Email and password are required");
    }

    const [rows] = await db.query(
        "SELECT id, username, email, password FROM users WHERE email = ?",
        [email]
    );

    const user = rows[0];

    const passwordMatch = user
        ? await bcrypt.compare(password, user.password)
        : false;

    if (!passwordMatch) {
        throw new HttpError(401, "Invalid email or password");
    }

    res.json({
        message: "Login successful",
        token: signToken(user),
        user: { id: user.id, username: user.username, email: user.email }
    });

});


app.get("/api/me", requireAuth, async (req, res) => {

    const [rows] = await db.query(
        "SELECT id, username, email, bio, created_at FROM users WHERE id = ?",
        [req.user.id]
    );

    if (rows.length === 0) {
        throw new HttpError(401, "Account no longer exists");
    }

    const user = rows[0];

    res.json({
        user: {
            id: user.id,
            username: user.username,
            email: user.email,
            bio: user.bio || "",
            createdAt: user.created_at
        }
    });

});


app.patch("/api/me", requireAuth, async (req, res) => {

    const bio = String(req.body?.bio ?? "").trim();

    if (bio.length > 300) {
        throw new HttpError(400, "Bio must be 300 characters or fewer");
    }

    await db.query("UPDATE users SET bio = ? WHERE id = ?", [bio, req.user.id]);

    res.json({ message: "Profile updated", bio });

});


app.post("/api/me/password", requireAuth, authLimiter, async (req, res) => {

    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");

    if (newPassword.length < 6 || newPassword.length > 128) {
        throw new HttpError(400, "New password must be between 6 and 128 characters");
    }

    const [rows] = await db.query("SELECT password FROM users WHERE id = ?", [req.user.id]);

    if (rows.length === 0 || !(await bcrypt.compare(currentPassword, rows[0].password))) {
        throw new HttpError(400, "Current password is incorrect");
    }

    await db.query(
        "UPDATE users SET password = ? WHERE id = ?",
        [await bcrypt.hash(newPassword, 10), req.user.id]
    );

    res.json({ message: "Password changed" });

});


// Channels the signed-in user follows, live ones first.

app.get("/api/me/following", requireAuth, async (req, res) => {

    const [rows] = await db.query(
        `SELECT u.id, u.username,
                s.id AS stream_id, s.title, s.category, s.status, s.visibility
         FROM follows f
         JOIN users u ON u.id = f.followed_id
         LEFT JOIN streams s
           ON s.user_id = u.id AND s.status = 'Live' AND s.visibility = 'Public'
         WHERE f.follower_id = ?
         ORDER BY u.username`,
        [req.user.id]
    );

    const byUser = new Map();

    for (const row of rows) {
        const existing = byUser.get(row.id);
        if (existing && existing.live) continue;
        byUser.set(row.id, {
            username: row.username,
            live: Boolean(row.stream_id),
            stream: row.stream_id
                ? {
                    id: row.stream_id,
                    title: row.title,
                    category: row.category,
                    viewers: liveViewerCount(row.stream_id, row.status)
                }
                : null
        });
    }

    const channels = [...byUser.values()].sort((a, b) =>
        Number(b.live) - Number(a.live) ||
        (b.stream?.viewers || 0) - (a.stream?.viewers || 0) ||
        a.username.localeCompare(b.username)
    );

    res.json({ channels });

});


// ========================================
// STREAMS
// ========================================

function validateStreamFields(body, { partial = false } = {}) {

    const fields = {};

    if (!partial || body.title !== undefined) {
        const title = String(body.title || "").trim();
        if (!title) throw new HttpError(400, "Stream title is required");
        if (title.length > 150) throw new HttpError(400, "Title must be 150 characters or fewer");
        fields.title = title;
    }

    if (!partial || body.category !== undefined) {
        const category = String(body.category || "Gaming");
        if (!CATEGORIES.includes(category)) throw new HttpError(400, "Invalid category");
        fields.category = category;
    }

    if (!partial || body.description !== undefined) {
        const description = String(body.description || "").trim();
        if (description.length > 2000) throw new HttpError(400, "Description must be 2000 characters or fewer");
        fields.description = description;
    }

    if (!partial || body.visibility !== undefined) {
        const visibility = String(body.visibility || "Public");
        if (!VISIBILITIES.includes(visibility)) throw new HttpError(400, "Invalid visibility");
        fields.visibility = visibility;
    }

    return fields;

}


async function getOwnedStream(streamId, userId) {

    const [rows] = await db.query(
        "SELECT * FROM streams WHERE id = ? AND user_id = ?",
        [streamId, userId]
    );

    if (rows.length === 0) {
        throw new HttpError(404, "Stream not found");
    }

    return rows[0];

}


// ========================================
// CHANNELS + FOLLOWS
// ========================================

async function findUserByName(username) {

    const [rows] = await db.query(
        "SELECT id, username, bio, created_at FROM users WHERE username = ?",
        [String(username || "")]
    );

    if (rows.length === 0) {
        throw new HttpError(404, "Channel not found");
    }

    return rows[0];

}


app.get("/api/channels/:username", optionalAuth, async (req, res) => {

    const channel = await findUserByName(req.params.username);
    const isOwner = req.user?.id === channel.id;

    const [[{ followers }]] = await db.query(
        "SELECT COUNT(*) AS followers FROM follows WHERE followed_id = ?",
        [channel.id]
    );

    let following = false;

    if (req.user && !isOwner) {
        const [f] = await db.query(
            "SELECT 1 FROM follows WHERE follower_id = ? AND followed_id = ?",
            [req.user.id, channel.id]
        );
        following = f.length > 0;
    }

    // Owners also see their unlisted streams on their own channel.
    const [streams] = await db.query(
        `SELECT s.*, ? AS creator FROM streams s
         WHERE s.user_id = ? ${isOwner ? "" : "AND s.visibility = 'Public'"}
         ORDER BY (s.status = 'Live') DESC, COALESCE(s.started_at, s.created_at) DESC
         LIMIT 30`,
        [channel.username, channel.id]
    );

    const list = streams.map((row) => serializeStream(row));

    res.json({
        channel: {
            username: channel.username,
            bio: channel.bio || "",
            createdAt: channel.created_at,
            followers,
            following,
            isOwner,
            liveStream: list.find((s) => s.status === "Live") || null,
            totalBroadcasts: list.filter((s) => s.startedAt).length
        },
        streams: list
    });

});


app.post("/api/channels/:username/follow", requireAuth, async (req, res) => {

    const channel = await findUserByName(req.params.username);

    if (channel.id === req.user.id) {
        throw new HttpError(400, "You can't follow yourself");
    }

    await db.query(
        "INSERT IGNORE INTO follows (follower_id, followed_id) VALUES (?, ?)",
        [req.user.id, channel.id]
    );

    const [[{ followers }]] = await db.query(
        "SELECT COUNT(*) AS followers FROM follows WHERE followed_id = ?",
        [channel.id]
    );

    res.json({ following: true, followers });

});


app.delete("/api/channels/:username/follow", requireAuth, async (req, res) => {

    const channel = await findUserByName(req.params.username);

    await db.query(
        "DELETE FROM follows WHERE follower_id = ? AND followed_id = ?",
        [req.user.id, channel.id]
    );

    const [[{ followers }]] = await db.query(
        "SELECT COUNT(*) AS followers FROM follows WHERE followed_id = ?",
        [channel.id]
    );

    res.json({ following: false, followers });

});


app.get("/api/me/bans", requireAuth, async (req, res) => {

    const [rows] = await db.query(
        `SELECT b.user_id, u.username, b.expires_at, b.created_at
         FROM channel_bans b
         JOIN users u ON u.id = b.user_id
         WHERE b.channel_id = ? AND (b.expires_at IS NULL OR b.expires_at > NOW())
         ORDER BY b.created_at DESC`,
        [req.user.id]
    );

    res.json({
        bans: rows.map((r) => ({
            userId: r.user_id,
            username: r.username,
            expiresAt: r.expires_at,
            createdAt: r.created_at
        }))
    });

});


app.delete("/api/me/bans/:userId", requireAuth, async (req, res) => {

    await db.query(
        "DELETE FROM channel_bans WHERE channel_id = ? AND user_id = ?",
        [req.user.id, parseId(req.params.userId)]
    );

    res.json({ message: "User unbanned" });

});


app.get("/api/categories", (req, res) => {
    res.json({ categories: CATEGORIES });
});


app.post("/api/streams", requireAuth, async (req, res) => {

    const fields = validateStreamFields(req.body || {});
    const streamKey = crypto.randomBytes(24).toString("hex");

    const [result] = await db.query(
        `INSERT INTO streams
            (user_id, title, category, description, visibility, status, stream_key)
         VALUES (?, ?, ?, ?, ?, 'Scheduled', ?)`,
        [req.user.id, fields.title, fields.category, fields.description, fields.visibility, streamKey]
    );

    const row = await getOwnedStream(result.insertId, req.user.id);

    res.status(201).json({
        message: "Stream created successfully",
        stream: serializeStream(row, { includeKey: true })
    });

});


// Public directory of live, public streams.
// Declared before /api/streams/:id so "live" is not read as an id.

app.get("/api/streams/live", async (req, res) => {

    const q = String(req.query.q || "").trim().slice(0, 100);
    const category = String(req.query.category || "");

    const where = ["s.status = 'Live'", "s.visibility = 'Public'"];
    const params = [];

    if (category && category !== "All") {
        where.push("s.category = ?");
        params.push(category);
    }

    if (q) {
        where.push("(s.title LIKE ? OR u.username LIKE ? OR s.category LIKE ?)");
        const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
        params.push(like, like, like);
    }

    const [rows] = await db.query(
        `SELECT s.*, u.username AS creator
         FROM streams s
         JOIN users u ON u.id = s.user_id
         WHERE ${where.join(" AND ")}
         ORDER BY s.started_at DESC
         LIMIT 60`,
        params
    );

    const sort = req.query.sort === "recent" ? "recent" : "viewers";

    const streams = rows.map((row) => serializeStream(row));

    if (sort === "viewers") {
        streams.sort((a, b) => b.viewers - a.viewers);
    }

    res.json({ streams });

});


// Viewer page. Private streams are "unlisted":
// reachable with the link but never listed publicly.

app.get("/api/streams/public/:id", optionalAuth, async (req, res) => {

    const streamId = parseId(req.params.id);

    const [rows] = await db.query(
        `SELECT s.*, u.username AS creator, u.bio AS creator_bio,
                (SELECT COUNT(*) FROM follows f WHERE f.followed_id = s.user_id) AS creator_followers
         FROM streams s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = ?`,
        [streamId]
    );

    if (rows.length === 0) {
        throw new HttpError(404, "Stream not found");
    }

    const row = rows[0];
    const stream = serializeStream(row);

    stream.creatorBio = row.creator_bio || "";
    stream.creatorFollowers = Number(row.creator_followers) || 0;
    stream.isOwner = req.user?.id === row.user_id;
    stream.following = false;

    if (req.user && !stream.isOwner) {
        const [f] = await db.query(
            "SELECT 1 FROM follows WHERE follower_id = ? AND followed_id = ?",
            [req.user.id, row.user_id]
        );
        stream.following = f.length > 0;
    }

    res.json({ stream });

});


app.get("/api/my/streams", requireAuth, async (req, res) => {

    const [rows] = await db.query(
        `SELECT * FROM streams
         WHERE user_id = ?
         ORDER BY created_at DESC, id DESC`,
        [req.user.id]
    );

    const streams = rows.map((row) => serializeStream(row));

    let totalSeconds = 0;

    for (const row of rows) {
        if (row.started_at && (row.ended_at || row.status === "Live")) {
            const end = row.ended_at ? new Date(row.ended_at) : new Date();
            totalSeconds += Math.max(0, (end - new Date(row.started_at)) / 1000);
        }
    }

    res.json({
        streams,
        stats: {
            totalStreams: rows.length,
            liveNow: streams.filter((s) => s.status === "Live").length,
            currentViewers: streams.reduce((sum, s) => sum + s.viewers, 0),
            peakViewers: streams.reduce((max, s) => Math.max(max, s.peakViewers), 0),
            totalBroadcastSeconds: Math.round(totalSeconds)
        }
    });

});


app.get("/api/streams/:id", requireAuth, async (req, res) => {

    const row = await getOwnedStream(parseId(req.params.id), req.user.id);

    res.json({ stream: serializeStream(row, { includeKey: true }) });

});


app.patch("/api/streams/:id", requireAuth, async (req, res) => {

    const streamId = parseId(req.params.id);

    await getOwnedStream(streamId, req.user.id);

    const fields = validateStreamFields(req.body || {}, { partial: true });
    const keys = Object.keys(fields);

    if (keys.length > 0) {
        await db.query(
            `UPDATE streams SET ${keys.map((k) => `\`${k}\` = ?`).join(", ")} WHERE id = ?`,
            [...keys.map((k) => fields[k]), streamId]
        );
    }

    const row = await getOwnedStream(streamId, req.user.id);
    const stream = serializeStream(row, { includeKey: true });

    io.to(roomName(streamId)).emit("stream-updated", {
        title: stream.title,
        category: stream.category,
        description: stream.description
    });

    res.json({ message: "Stream updated", stream });

});


app.patch("/api/streams/:id/status", requireAuth, async (req, res) => {

    const streamId = parseId(req.params.id);
    const status = req.body?.status;

    if (!["Live", "Ended"].includes(status)) {
        throw new HttpError(400, "Invalid status");
    }

    await getOwnedStream(streamId, req.user.id);

    if (status === "Live") {
        await db.query(
            `UPDATE streams
             SET status = 'Live', started_at = NOW(), ended_at = NULL, peak_viewers = 0
             WHERE id = ?`,
            [streamId]
        );
    } else {
        await markStreamEnded(streamId);
    }

    res.json({ message: `Stream is now ${status}`, status });

});


app.post("/api/streams/:id/regenerate-key", requireAuth, async (req, res) => {

    const streamId = parseId(req.params.id);

    await getOwnedStream(streamId, req.user.id);

    const streamKey = crypto.randomBytes(24).toString("hex");

    await db.query("UPDATE streams SET stream_key = ? WHERE id = ?", [streamKey, streamId]);

    res.json({ message: "Stream key regenerated", streamKey });

});


// The studio uploads a JPEG frame of the live video every minute.

app.post(
    "/api/streams/:id/thumbnail",
    requireAuth,
    express.raw({ type: "image/jpeg", limit: "600kb" }),
    async (req, res) => {

        const streamId = parseId(req.params.id);

        await getOwnedStream(streamId, req.user.id);

        const image = req.body;

        const isJpeg = Buffer.isBuffer(image) &&
            image.length > 100 &&
            image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;

        if (!isJpeg) {
            throw new HttpError(400, "Thumbnail must be a JPEG image");
        }

        await fs.promises.writeFile(path.join(THUMBNAIL_DIR, `${streamId}.jpg`), image);

        await db.query("UPDATE streams SET thumbnail_at = NOW() WHERE id = ?", [streamId]);

        res.json({ message: "Thumbnail updated" });

    }
);


app.delete("/api/streams/:id", requireAuth, async (req, res) => {

    const streamId = parseId(req.params.id);

    await getOwnedStream(streamId, req.user.id);

    io.to(roomName(streamId)).emit("stream-ended");

    await db.query("DELETE FROM streams WHERE id = ?", [streamId]);

    rooms.delete(streamId);

    fs.promises.unlink(path.join(THUMBNAIL_DIR, `${streamId}.jpg`)).catch(() => {});

    res.json({ message: "Stream deleted" });

});


app.use("/api", (req, res) => {
    res.status(404).json({ message: "Endpoint not found" });
});


// Single-page app: unknown GET routes (e.g. /live/5) load the web app.
if (CLIENT_DIST) {
    app.use((req, res, next) => {
        if (req.method !== "GET" || req.path.startsWith("/socket.io")) return next();
        res.set("Cache-Control", "no-cache");
        res.sendFile(path.join(CLIENT_DIST, "index.html"));
    });
}


// Express 5 forwards rejected promises from async handlers here.

app.use((err, req, res, next) => {

    if (res.headersSent) {
        return next(err);
    }

    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Invalid JSON body" });
    }

    if (err.type === "entity.too.large") {
        return res.status(413).json({ message: "Request is too large" });
    }

    if (err instanceof HttpError) {
        return res.status(err.status).json({ message: err.message });
    }

    // e.g. a missing thumbnail file from express.static
    if (err.status === 404 || err.statusCode === 404) {
        return res.status(404).json({ message: "Not found" });
    }

    console.error(err);

    res.status(500).json({ message: "Server error" });

});


// ========================================
// REALTIME: WEBRTC SIGNALING + CHAT
// ========================================

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
    cors: { origin: CLIENT_ORIGINS, methods: ["GET", "POST"] },
    maxHttpBufferSize: 1e5
});


// streamId -> { broadcaster: socketId|null, viewers: Set<socketId>, endTimer }
const rooms = new Map();


function roomName(streamId) {
    return `stream-${streamId}`;
}


function getRoom(streamId) {

    if (!rooms.has(streamId)) {
        rooms.set(streamId, {
            broadcaster: null,
            viewers: new Set(),
            endTimer: null,
            ownerId: null,
            slowMode: 0
        });
    }

    return rooms.get(streamId);

}


// Remembers which broadcast (by start time) followers were already told about.
const liveNotified = new Map();


// Tells everyone who follows the creator that a public stream just went live.
async function notifyFollowersLive(streamId) {

    const [rows] = await db.query(
        `SELECT s.id, s.title, s.category, s.status, s.visibility, s.started_at, s.user_id, u.username
         FROM streams s JOIN users u ON u.id = s.user_id
         WHERE s.id = ?`,
        [streamId]
    );

    const stream = rows[0];

    if (!stream || stream.status !== "Live" || stream.visibility !== "Public") return;

    const key = String(stream.started_at && new Date(stream.started_at).getTime());

    if (liveNotified.get(streamId) === key) return;

    liveNotified.set(streamId, key);

    const [followers] = await db.query(
        "SELECT follower_id FROM follows WHERE followed_id = ?",
        [stream.user_id]
    );

    const payload = {
        streamId: stream.id,
        title: stream.title,
        category: stream.category,
        creator: stream.username,
        startedAt: stream.started_at
    };

    for (const { follower_id: followerId } of followers) {
        io.to(`user-${followerId}`).emit("channel-live", payload);
    }

}


function liveViewerCount(streamId, status) {

    if (status !== "Live") return 0;

    return rooms.get(streamId)?.viewers.size || 0;

}


async function markStreamEnded(streamId) {

    const room = rooms.get(streamId);

    if (room?.endTimer) {
        clearTimeout(room.endTimer);
        room.endTimer = null;
    }

    await db.query(
        `UPDATE streams
         SET status = 'Ended', ended_at = NOW(), viewers = 0
         WHERE id = ? AND status = 'Live'`,
        [streamId]
    );

}


function broadcastViewerCount(streamId) {

    const room = rooms.get(streamId);

    if (!room) return;

    const count = room.viewers.size;

    io.to(roomName(streamId)).emit("viewer-count", { count });

    db.query(
        `UPDATE streams
         SET viewers = ?, peak_viewers = GREATEST(peak_viewers, ?)
         WHERE id = ? AND status = 'Live'`,
        [count, count, streamId]
    ).catch((error) => console.error("viewer count update failed:", error.message));

}


function leaveCurrentStream(socket) {

    const streamId = socket.data.streamId;

    if (!streamId) return;

    const room = rooms.get(streamId);

    socket.leave(roomName(streamId));

    socket.data.streamId = null;

    if (!room) return;

    if (socket.data.role === "viewer") {

        room.viewers.delete(socket.id);

        if (room.broadcaster) {
            io.to(room.broadcaster).emit("viewer-left", { viewerId: socket.id });
        }

        broadcastViewerCount(streamId);

    } else if (socket.data.role === "broadcaster" && room.broadcaster === socket.id) {

        room.broadcaster = null;

        io.to(roomName(streamId)).emit("broadcaster-offline");

        // Give the streamer a moment to reconnect (page refresh,
        // network blip) before ending the stream for everyone.
        room.endTimer = setTimeout(() => {
            room.endTimer = null;
            if (!room.broadcaster) {
                markStreamEnded(streamId)
                    .then(() => io.to(roomName(streamId)).emit("stream-ended"))
                    .catch((error) => console.error(error));
            }
        }, BROADCASTER_GRACE_MS);

    }

    if (!room.broadcaster && room.viewers.size === 0 && !room.endTimer) {
        rooms.delete(streamId);
    }

    socket.data.role = null;

}


async function loadChatHistory(streamId) {

    const [rows] = await db.query(
        `SELECT id, user_id, username, text, is_creator, created_at
         FROM chat_messages
         WHERE stream_id = ?
         ORDER BY id DESC
         LIMIT 50`,
        [streamId]
    );

    return rows.reverse().map((m) => ({
        id: m.id,
        userId: m.user_id,
        user: m.username,
        text: m.text,
        isCreator: Boolean(m.is_creator),
        createdAt: m.created_at
    }));

}


async function chatSettings(streamId) {

    const [rows] = await db.query(
        "SELECT user_id, slow_mode, pinned_message FROM streams WHERE id = ?",
        [streamId]
    );

    return rows[0]
        ? { ownerId: rows[0].user_id, slowMode: rows[0].slow_mode || 0, pinnedMessage: rows[0].pinned_message || null }
        : null;

}


async function activeBan(channelId, userId) {

    const [rows] = await db.query(
        `SELECT expires_at FROM channel_bans
         WHERE channel_id = ? AND user_id = ?
           AND (expires_at IS NULL OR expires_at > NOW())`,
        [channelId, userId]
    );

    return rows[0] || null;

}


function isPeerOf(socket, targetId) {

    const target = io.sockets.sockets.get(targetId);

    return Boolean(
        target &&
        socket.data.streamId &&
        target.data.streamId === socket.data.streamId
    );

}


// Simple per-socket rate limit for chat/reactions.
function allowAction(socket, key, max, windowMs) {

    const now = Date.now();
    const bucket = socket.data.rate[key] || { count: 0, reset: now + windowMs };

    if (bucket.reset < now) {
        bucket.count = 0;
        bucket.reset = now + windowMs;
    }

    bucket.count += 1;
    socket.data.rate[key] = bucket;

    return bucket.count <= max;

}


function safeAck(ack) {
    return typeof ack === "function" ? ack : () => {};
}


io.use((socket, next) => {

    const token = socket.handshake.auth?.token;
    const user = token ? verifyToken(token) : null;

    socket.data.user = user
        ? { id: user.id, username: user.username }
        : null;

    socket.data.rate = {};
    socket.data.streamId = null;
    socket.data.role = null;

    next();

});


io.on("connection", (socket) => {

    // Personal room so a user can receive "channel-live" alerts on any device.
    if (socket.data.user) {
        socket.join(`user-${socket.data.user.id}`);
    }

    // ---------- BROADCASTER ----------

    socket.on("broadcaster:join", async (payload, ack) => {

        const reply = safeAck(ack);

        try {

            if (!socket.data.user) {
                return reply({ ok: false, message: "Please sign in again." });
            }

            const streamId = parseId(payload?.streamId);

            const [rows] = await db.query(
                "SELECT id FROM streams WHERE id = ? AND user_id = ?",
                [streamId, socket.data.user.id]
            );

            if (rows.length === 0) {
                return reply({ ok: false, message: "Stream not found." });
            }

            leaveCurrentStream(socket);

            const room = getRoom(streamId);
            const isReconnect = Boolean(room.endTimer);

            if (room.endTimer) {
                clearTimeout(room.endTimer);
                room.endTimer = null;
            }

            // Only one broadcaster per stream (e.g. a second tab).
            if (room.broadcaster && room.broadcaster !== socket.id) {
                const previous = io.sockets.sockets.get(room.broadcaster);
                if (previous) {
                    previous.emit("broadcaster-replaced");
                    previous.leave(roomName(streamId));
                    previous.data.streamId = null;
                    previous.data.role = null;
                }
            }

            room.broadcaster = socket.id;

            const settings = await chatSettings(streamId);

            room.ownerId = settings.ownerId;
            room.slowMode = settings.slowMode;

            socket.data.streamId = streamId;
            socket.data.role = "broadcaster";
            socket.data.ownerId = settings.ownerId;

            socket.join(roomName(streamId));

            socket.to(roomName(streamId)).emit("broadcaster-online");

            broadcastViewerCount(streamId);

            if (!isReconnect) {
                notifyFollowersLive(streamId).catch((error) => console.error("follower notify failed:", error.message));
            }

            reply({
                ok: true,
                viewers: [...room.viewers],
                viewerCount: room.viewers.size,
                slowMode: settings.slowMode,
                pinnedMessage: settings.pinnedMessage,
                history: await loadChatHistory(streamId)
            });

        } catch (error) {

            console.error(error);
            reply({ ok: false, message: error.message || "Could not start broadcast." });

        }

    });


    socket.on("broadcaster:end", () => {

        const streamId = socket.data.streamId;
        const room = rooms.get(streamId);

        if (socket.data.role !== "broadcaster" || !room || room.broadcaster !== socket.id) {
            return;
        }

        socket.to(roomName(streamId)).emit("stream-ended");

        room.broadcaster = null;
        socket.leave(roomName(streamId));
        socket.data.streamId = null;
        socket.data.role = null;

        markStreamEnded(streamId).catch((error) => console.error(error));

        if (room.viewers.size === 0) {
            rooms.delete(streamId);
        }

    });


    // ---------- VIEWER ----------

    socket.on("viewer:join", async (payload, ack) => {

        const reply = safeAck(ack);

        try {

            const streamId = parseId(payload?.streamId);

            const [rows] = await db.query(
                "SELECT id, status, user_id FROM streams WHERE id = ?",
                [streamId]
            );

            if (rows.length === 0) {
                return reply({ ok: false, message: "Stream not found." });
            }

            leaveCurrentStream(socket);

            const room = getRoom(streamId);

            const settings = await chatSettings(streamId);

            room.ownerId = settings.ownerId;
            room.slowMode = settings.slowMode;

            socket.data.streamId = streamId;
            socket.data.role = "viewer";
            socket.data.ownerId = settings.ownerId;
            socket.data.isCreator = socket.data.user?.id === rows[0].user_id;

            room.viewers.add(socket.id);

            socket.join(roomName(streamId));

            if (room.broadcaster) {
                io.to(room.broadcaster).emit("viewer-joined", { viewerId: socket.id });
            }

            broadcastViewerCount(streamId);

            const history = await loadChatHistory(streamId);

            reply({
                ok: true,
                broadcasterOnline: Boolean(room.broadcaster),
                status: rows[0].status,
                viewerCount: room.viewers.size,
                chatName: socket.data.user?.username || null,
                canChat: Boolean(socket.data.user),
                canModerate: Boolean(socket.data.isCreator),
                slowMode: settings.slowMode,
                pinnedMessage: settings.pinnedMessage,
                history
            });

        } catch (error) {

            console.error(error);
            reply({ ok: false, message: error.message || "Could not join stream." });

        }

    });


    socket.on("leave-stream", () => {
        leaveCurrentStream(socket);
    });


    // ---------- WEBRTC RELAY (same stream only) ----------

    socket.on("offer", (data) => {
        if (socket.data.role !== "broadcaster" || !isPeerOf(socket, data?.target)) return;
        io.to(data.target).emit("offer", { offer: data.offer, sender: socket.id });
    });

    socket.on("answer", (data) => {
        if (socket.data.role !== "viewer" || !isPeerOf(socket, data?.target)) return;
        io.to(data.target).emit("answer", { answer: data.answer, sender: socket.id });
    });

    socket.on("ice-candidate", (data) => {
        if (!isPeerOf(socket, data?.target)) return;
        io.to(data.target).emit("ice-candidate", { candidate: data.candidate, sender: socket.id });
    });


    // ---------- CHAT + REACTIONS ----------

    socket.on("chat-message", async (data, ack) => {

        const reply = safeAck(ack);
        const streamId = socket.data.streamId;

        if (!streamId) {
            return reply({ ok: false, message: "Join the stream to chat." });
        }

        if (!socket.data.user) {
            return reply({ ok: false, message: "Log in to chat." });
        }

        const text = String(data?.text || "").replace(/\s+/g, " ").trim().slice(0, 300);

        if (!text) {
            return reply({ ok: false, message: "Message is empty." });
        }

        if (!allowAction(socket, "chat", 5, 5000)) {
            return reply({ ok: false, message: "Slow down — you're sending messages too fast." });
        }

        const username = socket.data.user.username;
        const isCreator = socket.data.user.id === socket.data.ownerId;
        const room = rooms.get(streamId);

        if (!isCreator) {

            const ban = await activeBan(socket.data.ownerId, socket.data.user.id);

            if (ban) {
                return reply({
                    ok: false,
                    message: ban.expires_at
                        ? `You are timed out until ${new Date(ban.expires_at).toLocaleTimeString()}.`
                        : "You are banned from chatting in this channel."
                });
            }

            const slow = room?.slowMode || 0;
            const last = socket.data.lastChatAt || 0;
            const waitMs = slow * 1000 - (Date.now() - last);

            if (slow > 0 && waitMs > 0) {
                return reply({
                    ok: false,
                    message: `Slow mode is on. Wait ${Math.ceil(waitMs / 1000)}s.`,
                    retryAfter: Math.ceil(waitMs / 1000)
                });
            }

        }

        socket.data.lastChatAt = Date.now();

        let id = crypto.randomUUID();

        try {
            const [result] = await db.query(
                `INSERT INTO chat_messages (stream_id, user_id, username, text, is_creator)
                 VALUES (?, ?, ?, ?, ?)`,
                [streamId, socket.data.user?.id || null, username, text, isCreator ? 1 : 0]
            );
            id = result.insertId;
        } catch (error) {
            console.error("chat save failed:", error.message);
        }

        const message = {
            id,
            userId: socket.data.user.id,
            user: username,
            text,
            isCreator,
            createdAt: new Date()
        };

        io.to(roomName(streamId)).emit("chat-message", message);

        reply({ ok: true });

    });


    // ---------- MODERATION (channel owner only) ----------

    const moderate = (handler) => async (data, ack) => {

        const reply = safeAck(ack);
        const streamId = socket.data.streamId;

        if (!streamId || !socket.data.user || socket.data.user.id !== socket.data.ownerId) {
            return reply({ ok: false, message: "Only the channel owner can moderate." });
        }

        try {
            await handler(streamId, socket.data.ownerId, data || {});
            reply({ ok: true });
        } catch (error) {
            reply({ ok: false, message: error instanceof HttpError ? error.message : "Moderation failed." });
            if (!(error instanceof HttpError)) console.error(error);
        }

    };


    const notice = (streamId, text) =>
        io.to(roomName(streamId)).emit("chat-notice", { id: crypto.randomUUID(), text, createdAt: new Date() });


    socket.on("mod:delete", moderate(async (streamId, ownerId, data) => {

        const messageId = parseId(data.messageId);

        await db.query("DELETE FROM chat_messages WHERE id = ? AND stream_id = ?", [messageId, streamId]);

        io.to(roomName(streamId)).emit("chat-deleted", { ids: [messageId] });

    }));


    const restrictUser = async (streamId, ownerId, data, minutes) => {

        const userId = parseId(data.userId);

        if (userId === ownerId) {
            throw new HttpError(400, "You can't restrict yourself.");
        }

        const [users] = await db.query("SELECT username FROM users WHERE id = ?", [userId]);

        if (users.length === 0) {
            throw new HttpError(404, "User not found.");
        }

        await db.query(
            `INSERT INTO channel_bans (channel_id, user_id, expires_at)
             VALUES (?, ?, ${minutes ? "NOW() + INTERVAL ? MINUTE" : "NULL"})
             ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at), created_at = NOW()`,
            minutes ? [ownerId, userId, minutes] : [ownerId, userId]
        );

        const [removed] = await db.query(
            "SELECT id FROM chat_messages WHERE stream_id = ? AND user_id = ?",
            [streamId, userId]
        );

        await db.query("DELETE FROM chat_messages WHERE stream_id = ? AND user_id = ?", [streamId, userId]);

        io.to(roomName(streamId)).emit("chat-deleted", { ids: removed.map((r) => r.id) });

        notice(
            streamId,
            minutes
                ? `${users[0].username} was timed out for ${minutes} minute${minutes === 1 ? "" : "s"}.`
                : `${users[0].username} was banned from chat.`
        );

    };


    socket.on("mod:timeout", moderate(async (streamId, ownerId, data) => {

        const minutes = Number(data.minutes);

        if (![1, 5, 10, 60, 1440].includes(minutes)) {
            throw new HttpError(400, "Invalid timeout length.");
        }

        await restrictUser(streamId, ownerId, data, minutes);

    }));


    socket.on("mod:ban", moderate(async (streamId, ownerId, data) => {
        await restrictUser(streamId, ownerId, data, 0);
    }));


    socket.on("mod:slow", moderate(async (streamId, ownerId, data) => {

        const seconds = Number(data.seconds);

        if (!SLOW_MODE_OPTIONS.includes(seconds)) {
            throw new HttpError(400, "Invalid slow mode.");
        }

        await db.query("UPDATE streams SET slow_mode = ? WHERE id = ?", [seconds, streamId]);

        const room = rooms.get(streamId);
        if (room) room.slowMode = seconds;

        const settings = await chatSettings(streamId);

        io.to(roomName(streamId)).emit("chat-settings", settings);

        notice(streamId, seconds ? `Slow mode is on (${seconds}s).` : "Slow mode is off.");

    }));


    socket.on("mod:pin", moderate(async (streamId, ownerId, data) => {

        const text = data.text ? String(data.text).replace(/\s+/g, " ").trim().slice(0, 300) : null;

        await db.query("UPDATE streams SET pinned_message = ? WHERE id = ?", [text || null, streamId]);

        io.to(roomName(streamId)).emit("chat-settings", await chatSettings(streamId));

    }));


    socket.on("reaction", (data) => {

        const streamId = socket.data.streamId;
        const emoji = data?.emoji;

        if (!streamId || !REACTIONS.includes(emoji)) return;

        if (!allowAction(socket, "reaction", 8, 4000)) return;

        io.to(roomName(streamId)).emit("reaction", { emoji, id: crypto.randomUUID() });

    });


    socket.on("disconnecting", () => {
        leaveCurrentStream(socket);
    });

});


// ========================================
// START
// ========================================

async function start() {

    try {
        await initDatabase();
        console.log("✅ MySQL connected and schema ready");
    } catch (error) {
        console.error("❌ MySQL connection failed:", error.message);
        console.error("   Check backend/.env and make sure MySQL is running.");
        process.exit(1);
    }

    httpServer.on("error", (error) => {
        console.error(error.code === "EADDRINUSE"
            ? `❌ Port ${PORT} is already in use. Close the other program or set PORT in backend/.env.`
            : `❌ Server error: ${error.message}`);
        process.exit(1);
    });

    httpServer.listen(PORT, () => {
        console.log(`🚀 StreamX backend running on http://localhost:${PORT}`);
        if (CLIENT_DIST) console.log(`🌐 Web app served from ${CLIENT_DIST}`);
    });

}


function shutdown() {
    console.log("\n👋 Shutting down StreamX backend...");
    io.close();
    httpServer.close(() => {
        db.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

start();
