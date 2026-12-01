"use strict";

require("dotenv").config();

const express = require("express");
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");
const { GoogleGenAI } = require("@google/genai");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "2mb" }));
app.use(express.static(__dirname));

// ---------- DATABASE ----------

const databaseFolder = path.join(__dirname, "database");

if (!fs.existsSync(databaseFolder)) {
    fs.mkdirSync(databaseFolder, { recursive: true });
}

const dbPath = process.env.DB_PATH
    ? path.resolve(__dirname, process.env.DB_PATH)
    : path.join(databaseFolder, "edupilot.db");

const db = new Database(dbPath);

db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    roll TEXT NOT NULL UNIQUE,
    class TEXT NOT NULL,
    className TEXT DEFAULT '',
    email TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    status TEXT DEFAULT 'Active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    subject TEXT NOT NULL,
    assignedClass TEXT DEFAULT '',
    email TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentId INTEGER,
    studentName TEXT NOT NULL,
    roll TEXT NOT NULL,
    className TEXT NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentName TEXT NOT NULL,
    roll TEXT NOT NULL,
    amount REAL DEFAULT 0,
    paid REAL DEFAULT 0,
    due REAL DEFAULT 0,
    status TEXT DEFAULT 'Unpaid',
    month TEXT DEFAULT '',
    date TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentName TEXT NOT NULL,
    roll TEXT NOT NULL,
    className TEXT DEFAULT '',
    subject TEXT NOT NULL,
    examName TEXT DEFAULT '',
    marks REAL DEFAULT 0,
    totalMarks REAL DEFAULT 100,
    percentage REAL DEFAULT 0,
    grade TEXT DEFAULT '',
    result TEXT DEFAULT '',
    date TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS timetable (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    className TEXT NOT NULL,
    subject TEXT NOT NULL,
    teacher TEXT DEFAULT '',
    startTime TEXT DEFAULT '',
    endTime TEXT DEFAULT '',
    room TEXT DEFAULT ''
);
`);

// Safe column check & sync for existing edupilot.db
function ensureColumn(table, column, definition) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
    if (cols.length && !cols.includes(column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

ensureColumn("students", "class", "TEXT DEFAULT ''");
ensureColumn("students", "className", "TEXT DEFAULT ''");
ensureColumn("teachers", "assignedClass", "TEXT DEFAULT ''");
ensureColumn("attendance", "studentName", "TEXT DEFAULT ''");
ensureColumn("attendance", "roll", "TEXT DEFAULT ''");
ensureColumn("fees", "studentName", "TEXT DEFAULT ''");
ensureColumn("fees", "roll", "TEXT DEFAULT ''");
ensureColumn("fees", "paid", "REAL DEFAULT 0");
ensureColumn("fees", "due", "REAL DEFAULT 0");
ensureColumn("fees", "month", "TEXT DEFAULT ''");
ensureColumn("exams", "studentName", "TEXT DEFAULT ''");
ensureColumn("exams", "roll", "TEXT DEFAULT ''");
ensureColumn("exams", "className", "TEXT DEFAULT ''");
ensureColumn("exams", "totalMarks", "REAL DEFAULT 100");
ensureColumn("exams", "percentage", "REAL DEFAULT 0");
ensureColumn("exams", "grade", "TEXT DEFAULT ''");
ensureColumn("exams", "result", "TEXT DEFAULT ''");
ensureColumn("timetable", "startTime", "TEXT DEFAULT ''");
ensureColumn("timetable", "endTime", "TEXT DEFAULT ''");
ensureColumn("timetable", "room", "TEXT DEFAULT ''");

// Backfill existing rows if one of class / className is empty
const studentCols = db.prepare("PRAGMA table_info(students)").all().map(c => c.name);
if (studentCols.includes("class") && studentCols.includes("className")) {
    db.exec(`UPDATE students SET className = class WHERE (className IS NULL OR className = '') AND class IS NOT NULL`);
    db.exec(`UPDATE students SET class = className WHERE (class IS NULL OR class = '') AND className IS NOT NULL`);
}

// ---------- GEMINI AI ----------

const ai = process.env.GEMINI_API_KEY
    ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
    : null;

const tables = {
    students: {
        required: ["name", "roll", "class"],
        fields: ["name", "roll", "class", "className", "email", "phone", "status"]
    },
    teachers: {
        required: ["name", "subject"],
        fields: ["name", "subject", "assignedClass", "email", "phone"]
    },
    attendance: {
        required: ["studentName", "roll", "className", "date", "status"],
        fields: ["studentId", "studentName", "roll", "className", "date", "status"]
    },
    fees: {
        required: ["studentName", "roll"],
        fields: ["studentName", "roll", "amount", "paid", "due", "status", "month", "date"]
    },
    exams: {
        required: ["studentName", "roll", "subject"],
        fields: ["studentName", "roll", "className", "subject", "examName", "marks", "totalMarks", "percentage", "grade", "result", "date"]
    },
    timetable: {
        required: ["day", "className", "subject"],
        fields: ["day", "className", "subject", "teacher", "startTime", "endTime", "room"]
    }
};

function cleanRecord(table, body) {
    const config = tables[table];
    const record = {};

    for (const field of config.fields) {
        if (body[field] !== undefined) {
            record[field] = body[field];
        }
    }

    if (table === "students") {
        if (record.class !== undefined && (record.className === undefined || String(record.className).trim() === "")) {
            record.className = record.class;
        }
        if (record.className !== undefined && (record.class === undefined || String(record.class).trim() === "")) {
            record.class = record.className;
        }
    }

    for (const field of config.required) {
        if (
            record[field] === undefined ||
            String(record[field]).trim() === ""
        ) {
            throw new Error(`${field} is required.`);
        }
    }

    return record;
}

// ---------- CRUD API ----------

for (const [table] of Object.entries(tables)) {
    app.get(`/api/${table}`, (req, res) => {
        try {
            const records = db.prepare(`SELECT * FROM ${table} ORDER BY id DESC`).all();
            res.json(records);
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Unable to fetch records." });
        }
    });

    app.post(`/api/${table}`, (req, res) => {
        try {
            const record = cleanRecord(table, req.body);
            const columns = Object.keys(record);
            const placeholders = columns.map(() => "?").join(", ");

            const query = `
                INSERT INTO ${table} (${columns.join(", ")})
                VALUES (${placeholders})
            `;

            const result = db.prepare(query).run(
                ...columns.map(key => record[key])
            );

            const savedRecord = db.prepare(
                `SELECT * FROM ${table} WHERE id = ?`
            ).get(result.lastInsertRowid);

            res.status(201).json(savedRecord);
        } catch (error) {
            console.error(error);
            const msg = error.message || "Invalid record data.";
            res.status(400).json({
                error: msg.includes("UNIQUE") ? "This record already exists." : msg
            });
        }
    });

    app.put(`/api/${table}/:id`, (req, res) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "Invalid record ID." });
            }

            const record = cleanRecord(table, req.body);
            const columns = Object.keys(record);
            const setClause = columns.map(key => `${key} = ?`).join(", ");

            const result = db.prepare(
                `UPDATE ${table} SET ${setClause} WHERE id = ?`
            ).run(...columns.map(key => record[key]), id);

            if (!result.changes) {
                return res.status(404).json({ error: "Record not found." });
            }

            const updated = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
            res.json(updated);
        } catch (error) {
            console.error(error);
            res.status(400).json({ error: error.message });
        }
    });

    app.delete(`/api/${table}/:id`, (req, res) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "Invalid record ID." });
            }

            const result = db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);

            if (!result.changes) {
                return res.status(404).json({ error: "Record not found." });
            }

            res.json({ success: true, message: "Record deleted." });
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Unable to delete record." });
        }
    });
}

// ---------- DASHBOARD ----------

app.get("/api/dashboard", (req, res) => {
    try {
        const students = db.prepare("SELECT COUNT(*) AS total FROM students").get().total;
        const teachers = db.prepare("SELECT COUNT(*) AS total FROM teachers").get().total;
        const attendance = db.prepare("SELECT COUNT(*) AS total FROM attendance WHERE status = 'Present'").get().total;
        const fees = db.prepare("SELECT COALESCE(SUM(due), 0) AS total FROM fees").get().total;
        const recentStudents = db.prepare("SELECT * FROM students ORDER BY id DESC LIMIT 5").all();

        res.json({
            students,
            teachers,
            presentToday: attendance,
            pendingFees: fees,
            recentStudents
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Dashboard could not load." });
    }
});

// ---------- AI ASSISTANT ----------

app.post("/api/ai/chat", async (req, res) => {
    try {
        if (!ai) {
            return res.status(503).json({
                success: false,
                error: "Gemini API key missing. Add GEMINI_API_KEY to .env."
            });
        }

        const message = String(req.body.message || "").trim();
        if (!message) {
            return res.status(400).json({ success: false, error: "Please enter a question." });
        }

        if (message.length > 4000) {
            return res.status(400).json({ success: false, error: "Question is too long." });
        }

        const schoolData = {
            students: db.prepare("SELECT * FROM students").all(),
            teachers: db.prepare("SELECT * FROM teachers").all(),
            attendance: db.prepare("SELECT * FROM attendance ORDER BY id DESC LIMIT 100").all(),
            fees: db.prepare("SELECT * FROM fees").all(),
            exams: db.prepare("SELECT * FROM exams").all(),
            timetable: db.prepare("SELECT * FROM timetable").all()
        };

        const history = Array.isArray(req.body.history) ? req.body.history.slice(-10) : [];
        const contents = [];

        for (const item of history) {
            if (["user", "model"].includes(item.role) && typeof item.text === "string") {
                contents.push({
                    role: item.role,
                    parts: [{ text: item.text.slice(0, 2000) }]
                });
            }
        }

        contents.push({
            role: "user",
            parts: [{
                text: `School database information:\n${JSON.stringify(schoolData).slice(0, 25000)}\n\nAdministrator's question:\n${message}`
            }]
        });

        const result = await ai.models.generateContent({
            model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
            contents,
            config: {
                systemInstruction: `
You are EduPilot AI, an intelligent school management assistant.

You can answer questions about:
- Students and teachers
- Attendance and absent students
- School fees and pending payments
- Exams, marks, grades and results
- Timetables and classes
- School administration and education
- General educational questions

Reply in the language the user uses.
You can speak English, Urdu and Roman Urdu.
Be friendly, accurate and easy to understand.
Never invent information from the school database.
You can explain and analyze records, but do not claim to change database records.
`,
                temperature: 0.3,
                maxOutputTokens: 1500
            }
        });

        res.json({
            success: true,
            answer: result.text || "I could not generate an answer."
        });

    } catch (error) {
        console.error("Gemini AI exact error:", error);
        res.status(error.status || 500).json({
            success: false,
            error: error.message || "AI service is unavailable."
        });
    }
});

// ---------- HEALTH CHECK & HOME ----------

app.get("/api/health", (req, res) => {
    res.json({
        status: "online",
        database: "SQLite connected",
        ai: Boolean(ai)
    });
});

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

// ---------- START SERVER ----------

app.listen(PORT, () => {
    console.log(`EduPilot running at http://localhost:${PORT}`);
    console.log(`Database: SQLite connected`);
    console.log(`AI configured: ${Boolean(ai)}`);
});