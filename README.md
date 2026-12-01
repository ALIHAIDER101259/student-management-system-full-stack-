# student-management-system-full-stack-
# EduPilot — School Management System

EduPilot is a full-stack school management web application built with **Node.js**, **Express**, **SQLite (`better-sqlite3`)**, **HTML/CSS/JavaScript**, and the **Google Gemini API (`@google/genai`)**. It provides centralized record management alongside an AI assistant connected to school data.

## Features

- **Dashboard:** Overview of students, teachers, attendance, pending/paid fees, and recent student entries.
- **Students & Teachers:** Add, view, search, and delete student and teacher records.
- **Attendance:** Load class rosters, mark attendance (`Present`, `Absent`, `Late`), and view attendance logs.
- **Fees Management:** Track fee amounts, paid/due balances, payment status, and filter records.
- **Exams & Results:** Record marks and total marks with automatic percentage, grade, and pass/fail calculation.
- **Timetable:** Manage class schedules by day, subject, teacher, and time slot.
- **AI Assistant:** Ask questions about school records or general education topics powered by Gemini.
- **Backup Export:** Export school records as a JSON backup.

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js, Express.js
- **Database:** SQLite (`better-sqlite3`) with WAL mode
- **AI Integration:** Google Gen AI SDK (`@google/genai`)

## Project Structure

```text
.
├── database/
│   └── edupilot.db        # SQLite database (created automatically)
├── .env                   # Environment variables (do not commit)
├── .env.example           # Sample environment configuration
├── index.html             # Frontend UI
├── package.json           # Project dependencies and scripts
├── script.js              # Frontend logic and REST API client
├── server.js              # Express server, SQLite schema/CRUD, and AI endpoint
└── styles.css             # Application styling
