"use strict";

/* =========================================
   EDUPILOT - CONNECTED FRONTEND
   HTML + EXPRESS + SQLITE + GEMINI AI
========================================= */

const API = "/api";

const state = {
    students: [],
    teachers: [],
    attendance: [],
    fees: [],
    exams: [],
    timetable: [],
    chatHistory: []
};

const $ = id => document.getElementById(id);

const value = id => $(id)?.value?.trim() || "";

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function notify(message) {
    const toast = $("toast");

    if (!toast) {
        alert(message);
        return;
    }

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => toast.classList.remove("show"), 3000);
}

function today() {
    const date = new Date();
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000)
        .toISOString().slice(0, 10);
}

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(API + endpoint, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || `Request failed: ${response.status}`);
    }

    return data;
}

function connect(id, event, callback) {
    $(id)?.addEventListener(event, callback);
}

function renderTable(id, rows, emptyMessage = "No records found.") {
    const table = $(id);
    if (!table) return;

    table.innerHTML = rows || `
        <tr><td colspan="12">${emptyMessage}</td></tr>
    `;
}

/* =========================================
   NAVIGATION
========================================= */

function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.toggle("active", page.id === pageId);
    });

    document.querySelectorAll("[data-page]").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === pageId
        );
    });

    const titles = {
        dashboard: "Dashboard",
        students: "Students",
        teachers: "Teachers",
        attendance: "Attendance",
        fees: "Fees",
        exams: "Exams & Results",
        timetable: "Timetable",
        ai: "AI Assistant"
    };

    if ($("page-title")) {
        $("page-title").textContent = titles[pageId] || "EduPilot";
    }
}

function setupNavigation() {
    document.querySelectorAll("[data-page]").forEach(button => {
        button.addEventListener("click", () => {
            showPage(button.dataset.page);
        });
    });
}

/* =========================================
   LOAD ALL DATABASE RECORDS
========================================= */

async function loadAllData() {
    try {
        const collections = [
            "students",
            "teachers",
            "attendance",
            "fees",
            "exams",
            "timetable"
        ];

        const results = await Promise.all(
            collections.map(name => apiRequest("/" + name))
        );

        collections.forEach((name, index) => {
            state[name] = Array.isArray(results[index])
                ? results[index]
                : [];
        });

        renderAll();
        await loadDashboard();

    } catch (error) {
        console.error("Loading error:", error);
        notify("Database connection error: " + error.message);
    }
}

function renderAll() {
    renderStudents();
    renderTeachers();
    renderAttendance();
    renderFees();
    renderExams();
    renderTimetable();
    updateSelects();
    updateAcademicOverview();
}

/* =========================================
   STUDENTS
========================================= */

async function addStudent(event) {
    event.preventDefault();

    const student = {
        name: value("student-name"),
        roll: value("student-roll"),
        class: value("student-class"),
        email: value("student-email"),
        phone: value("student-phone"),
        status: value("student-status")
    };

    if (student.roll.length < 2 || student.roll.length > 5) {
        return notify("Roll number must be 2-5 characters.");
    }

    if (student.phone && !/^\d{11}$/.test(student.phone)) {
        return notify("Phone number must contain 11 digits.");
    }

    try {
        await apiRequest("/students", {
            method: "POST",
            body: JSON.stringify(student)
        });

        $("student-form").reset();
        await loadAllData();
        notify("Student added successfully.");

    } catch (error) {
        notify(error.message);
    }
}

function renderStudents() {
    renderTable("students-table", state.students.map(student => `
        <tr>
            <td>${escapeHTML(student.name)}</td>
            <td>${escapeHTML(student.roll)}</td>
            <td>${escapeHTML(student.class)}</td>
            <td>${escapeHTML(student.email)}</td>
            <td>${escapeHTML(student.status)}</td>
            <td>
                <button onclick="deleteRecord('students', ${Number(student.id)})">
                    Delete
                </button>
            </td>
        </tr>
    `).join(""));
}

/* =========================================
   TEACHERS
========================================= */

async function addTeacher(event) {
    event.preventDefault();

    const teacher = {
        name: value("teacher-name"),
        subject: value("teacher-subject"),
        assignedClass: value("teacher-class"),
        email: value("teacher-email"),
        phone: value("teacher-phone")
    };

    if (teacher.phone && !/^\d{11}$/.test(teacher.phone)) {
        return notify("Phone number must contain 11 digits.");
    }

    try {
        await apiRequest("/teachers", {
            method: "POST",
            body: JSON.stringify(teacher)
        });

        $("teacher-form").reset();
        await loadAllData();
        notify("Teacher added successfully.");

    } catch (error) {
        notify(error.message);
    }
}

function renderTeachers() {
    renderTable("teachers-table", state.teachers.map(teacher => `
        <tr>
            <td>${escapeHTML(teacher.name)}</td>
            <td>${escapeHTML(teacher.subject)}</td>
            <td>${escapeHTML(teacher.assignedClass)}</td>
            <td>${escapeHTML(teacher.email)}</td>
            <td>
                <button onclick="deleteRecord('teachers', ${Number(teacher.id)})">
                    Delete
                </button>
            </td>
        </tr>
    `).join(""));
}

/* =========================================
   SELECT OPTIONS
========================================= */

function updateSelects() {
    const classNames = [
        ...new Set(state.students.map(s => s.class).filter(Boolean))
    ];

    const classSelects = [
        "attendance-class"
    ];

    classSelects.forEach(id => {
        const select = $(id);
        if (!select) return;

        const current = select.value;

        select.innerHTML = `
            <option value="">Select class</option>
            ${classNames.map(name => `
                <option value="${escapeHTML(name)}">
                    ${escapeHTML(name)}
                </option>
            `).join("")}
        `;

        select.value = current;
    });

    const studentOptions = `
        <option value="">Select student</option>
        ${state.students.map(student => `
            <option value="${student.id}">
                ${escapeHTML(student.name)} (${escapeHTML(student.roll)})
            </option>
        `).join("")}
    `;

    ["fee-student", "exam-student"].forEach(id => {
        const select = $(id);
        if (!select) return;

        const current = select.value;
        select.innerHTML = studentOptions;
        select.value = current;
    });
}

/* =========================================
   ATTENDANCE
========================================= */

function loadAttendanceRoster() {
    const container = $("attendance-students");
    if (!container) return;

    const className = value("attendance-class");

    const students = state.students.filter(student =>
        !className || student.class === className
    );

    if (!students.length) {
        container.innerHTML = "<p>No students found.</p>";
        return;
    }

    container.innerHTML = students.map(student => `
        <div class="attendance-student">
            <label>
                ${escapeHTML(student.name)}
                (${escapeHTML(student.roll)})
            </label>

            <select class="attendance-status"
                data-student-id="${Number(student.id)}"
                data-name="${escapeHTML(student.name)}"
                data-roll="${escapeHTML(student.roll)}"
                data-class="${escapeHTML(student.class)}">

                <option value="Present">Present</option>
                <option value="Absent">Absent</option>
                <option value="Late">Late</option>
            </select>
        </div>
    `).join("");
}

async function saveAttendance() {
    const className = value("attendance-class");
    const date = value("attendance-date") || today();

    if (!className) {
        return notify("Please select a class.");
    }

    const records = [
        ...document.querySelectorAll(".attendance-status")
    ];

    if (!records.length) {
        return notify("No students available.");
    }

    try {
        for (const item of records) {
            await apiRequest("/attendance", {
                method: "POST",
                body: JSON.stringify({
                    studentId: Number(item.dataset.studentId),
                    studentName: item.dataset.name,
                    roll: item.dataset.roll,
                    className: item.dataset.class,
                    date,
                    status: item.value
                })
            });
        }

        await loadAllData();
        notify("Attendance saved successfully.");

    } catch (error) {
        notify("Attendance error: " + error.message);
    }
}

async function addAttendanceStudent(event) {
    event.preventDefault();

    const student = {
        name: value("attendance-new-name"),
        roll: value("attendance-new-roll"),
        class: value("attendance-new-class"),
        email: value("attendance-new-email"),
        phone: value("attendance-new-phone"),
        status: value("attendance-new-status")
    };

    if (student.roll.length < 2 || student.roll.length > 5) {
        return notify("Roll number must be 2-5 characters.");
    }

    if (student.phone && !/^\d{11}$/.test(student.phone)) {
        return notify("Phone number must contain 11 digits.");
    }

    try {
        await apiRequest("/students", {
            method: "POST",
            body: JSON.stringify(student)
        });

        $("attendance-student-form").reset();

        await loadAllData();
        loadAttendanceRoster();

        notify("Student registered successfully.");

    } catch (error) {
        notify(error.message);
    }
}

function renderAttendance() {
    renderTable("attendance-table", state.attendance.map(record => `
        <tr>
            <td>${escapeHTML(record.date)}</td>
            <td>${escapeHTML(record.studentName)}</td>
            <td>${escapeHTML(record.roll)}</td>
            <td>${escapeHTML(record.className)}</td>
            <td>${escapeHTML(record.status)}</td>
        </tr>
    `).join(""));
}

/* =========================================
   FEES
========================================= */

async function addFee(event) {
    event.preventDefault();

    const studentId = value("fee-student");

    const student = state.students.find(
        item => String(item.id) === studentId
    );

    if (!student) {
        return notify("Please select a student.");
    }

    const amount = Number(value("fee-amount"));
    const status = value("fee-status");
    const month = value("fee-month");

    if (!Number.isFinite(amount) || amount <= 0) {
        return notify("Enter a valid fee amount.");
    }

    const paid = status === "Paid" ? amount : 0;

    const fee = {
        studentName: student.name,
        roll: student.roll,
        amount,
        paid,
        due: amount - paid,
        status: paid === amount ? "Paid" : "Unpaid",
        month,
        date: today()
    };

    try {
        await apiRequest("/fees", {
            method: "POST",
            body: JSON.stringify(fee)
        });

        $("fee-form").reset();
        await loadAllData();

        notify("Fee record saved.");

    } catch (error) {
        notify(error.message);
    }
}

function renderFees() {
    const filter = value("fee-filter").toLowerCase();

    const records = state.fees.filter(fee =>
        !filter ||
        String(fee.status).toLowerCase() === filter
    );

    renderTable("fees-table", records.map(fee => `
        <tr>
            <td>${escapeHTML(fee.studentName)}</td>
            <td>Rs. ${Number(fee.amount || 0).toLocaleString()}</td>
            <td>${escapeHTML(fee.month || "-")}</td>
            <td>${escapeHTML(fee.date)}</td>
            <td>${escapeHTML(fee.status)}</td>
            <td>
                <button onclick="deleteRecord('fees', ${Number(fee.id)})">
                    Delete
                </button>
            </td>
        </tr>
    `).join(""));
}

/* =========================================
   EXAMS AND RESULTS
========================================= */

function calculateGrade(percentage) {
    if (percentage >= 90) return "A+";
    if (percentage >= 80) return "A";
    if (percentage >= 70) return "B";
    if (percentage >= 60) return "C";
    if (percentage >= 50) return "D";
    return "F";
}

async function addExam(event) {
    event.preventDefault();

    const studentId = value("exam-student");

    const student = state.students.find(
        item => String(item.id) === studentId
    );

    if (!student) {
        return notify("Please select a student.");
    }

    const marks = Number(value("exam-marks"));
    const totalMarks = Number(value("exam-total"));

    if (
        !Number.isFinite(marks) ||
        !Number.isFinite(totalMarks) ||
        totalMarks <= 0 ||
        marks < 0 ||
        marks > totalMarks
    ) {
        return notify("Please enter valid marks.");
    }

    const percentage = (marks / totalMarks) * 100;

    const exam = {
        studentName: student.name,
        roll: student.roll,
        className: student.class,
        subject: value("exam-subject"),
        examName: value("exam-name"),
        marks,
        totalMarks,
        percentage: Number(percentage.toFixed(2)),
        grade: calculateGrade(percentage),
        result: percentage >= 50 ? "Pass" : "Fail",
        date: today()
    };

    try {
        await apiRequest("/exams", {
            method: "POST",
            body: JSON.stringify(exam)
        });

        $("exam-form").reset();
        await loadAllData();

        notify("Exam result saved successfully.");

    } catch (error) {
        notify(error.message);
    }
}

function renderExams() {
    renderTable("exams-table", state.exams.map(exam => `
        <tr>
            <td>${escapeHTML(exam.studentName)}</td>
            <td>${escapeHTML(exam.roll)}</td>
            <td>${escapeHTML(exam.examName)}</td>
            <td>${escapeHTML(exam.subject)}</td>
            <td>${Number(exam.marks)}</td>
            <td>${Number(exam.totalMarks)}</td>
            <td>${Number(exam.percentage).toFixed(2)}%</td>
            <td>${escapeHTML(exam.grade)}</td>
            <td>${escapeHTML(exam.result)}</td>
            <td>
                <button onclick="deleteRecord('exams', ${Number(exam.id)})">
                    Delete
                </button>
            </td>
        </tr>
    `).join(""));
}

/* =========================================
   TIMETABLE
========================================= */

async function addTimetable(event) {
    event.preventDefault();

    const time = value("tt-time");
    const parts = time.split(/\s*-\s*/);

    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return notify("Time format: 9:00 AM - 10:00 AM");
    }

    const record = {
        className: value("tt-class"),
        day: value("tt-day"),
        subject: value("tt-subject"),
        teacher: value("tt-teacher"),
        startTime: parts[0],
        endTime: parts[1],
        room: ""
    };

    try {
        await apiRequest("/timetable", {
            method: "POST",
            body: JSON.stringify(record)
        });

        $("timetable-form").reset();
        await loadAllData();

        notify("Timetable entry added.");

    } catch (error) {
        notify(error.message);
    }
}

function renderTimetable() {
    const filter = value("tt-day-filter").toLowerCase();

    const records = state.timetable.filter(item =>
        !filter || String(item.day).toLowerCase() === filter
    );

    renderTable("timetable-table", records.map(item => `
        <tr>
            <td>${escapeHTML(item.className)}</td>
            <td>${escapeHTML(item.day)}</td>
            <td>${escapeHTML(item.subject)}</td>
            <td>${escapeHTML(item.teacher)}</td>
            <td>
                ${escapeHTML(item.startTime)}
                -
                ${escapeHTML(item.endTime)}
            </td>
            <td>
                <button onclick="deleteRecord('timetable', ${Number(item.id)})">
                    Delete
                </button>
            </td>
        </tr>
    `).join(""));
}

/* =========================================
   SEARCH
========================================= */

function setupSearch(inputId, tableId) {
    connect(inputId, "input", () => {
        const query = value(inputId).toLowerCase();

        document.querySelectorAll(`#${tableId} tr`).forEach(row => {
            row.hidden = !row.textContent.toLowerCase().includes(query);
        });
    });
}

/* =========================================
   DELETE
========================================= */

async function deleteRecord(collection, id) {
    if (!confirm("Are you sure you want to delete this record?")) {
        return;
    }

    try {
        await apiRequest(`/${collection}/${id}`, {
            method: "DELETE"
        });

        await loadAllData();
        notify("Record deleted successfully.");

    } catch (error) {
        notify(error.message);
    }
}

window.deleteRecord = deleteRecord;

/* =========================================
   DASHBOARD
========================================= */

async function loadDashboard() {
    try {
        const data = await apiRequest("/dashboard");

        if ($("total-students")) {
            $("total-students").textContent = data.students ?? state.students.length;
        }

        if ($("total-teachers")) {
            $("total-teachers").textContent = data.teachers ?? state.teachers.length;
        }

        if ($("pending-fees")) {
            $("pending-fees").textContent =
                "Rs. " + Number(data.pendingFees || 0).toLocaleString();
        }

        const present = Number(data.presentToday || 0);
        const total = state.students.length;
        const percentage = total ? (present / total) * 100 : 0;

        if ($("attendance-rate")) {
            $("attendance-rate").textContent =
                percentage.toFixed(1) + "%";
        }

        if ($("attendance-summary")) {
            $("attendance-summary").textContent =
                `${present} students present today`;
        }

        if ($("student-breakdown")) {
            $("student-breakdown").textContent =
                `${state.students.filter(s => s.status === "Active").length} active students`;
        }

        if ($("paid-fees")) {
            const paid = state.fees.reduce(
                (sum, fee) => sum + Number(fee.paid || 0), 0
            );

            $("paid-fees").textContent =
                "Paid: Rs. " + paid.toLocaleString();
        }

        const recent = $("dashboard-students");

        if (recent) {
            recent.innerHTML = [...state.students]
                .slice(-5)
                .reverse()
                .map(student => `
                    <tr>
                        <td>${escapeHTML(student.name)}</td>
                        <td>${escapeHTML(student.roll)}</td>
                        <td>${escapeHTML(student.class)}</td>
                        <td>${escapeHTML(student.status)}</td>
                    </tr>
                `).join("");
        }

    } catch (error) {
        console.error("Dashboard:", error);
    }
}

function updateAcademicOverview() {
    if ($("exam-count")) {
        $("exam-count").textContent = state.exams.length;
    }

    if ($("fee-count")) {
        $("fee-count").textContent = state.fees.length;
    }

    if ($("timetable-count")) {
        $("timetable-count").textContent = state.timetable.length;
    }

    if ($("class-count")) {
        $("class-count").textContent = new Set(
            state.students.map(s => s.class)
        ).size;
    }
}

/* =========================================
   GEMINI AI ASSISTANT
========================================= */

function addChatMessage(message, sender) {
    const container = $("chat-messages");
    if (!container) return null;

    const element = document.createElement("div");

    element.className = sender === "user"
        ? "message user-message"
        : "message assistant-message";

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    element.appendChild(paragraph);
    container.appendChild(element);

    container.scrollTop = container.scrollHeight;

    return element;
}

async function askAI(question) {
    const message = String(question || "").trim();

    if (!message) return;

    addChatMessage(message, "user");

    const input = $("ai-input");
    const button = $("ai-send");

    if (input) input.value = "";
    if (button) button.disabled = true;

    const loading = addChatMessage(
        "EduPilot AI is thinking...",
        "assistant"
    );

    try {
        const data = await apiRequest("/ai/chat", {
            method: "POST",
            body: JSON.stringify({
                message,
                history: state.chatHistory
            })
        });

        if (!data.success || !data.answer) {
            throw new Error(data.error || "AI response unavailable.");
        }

        loading?.remove();
        addChatMessage(data.answer, "assistant");

        state.chatHistory.push(
            { role: "user", text: message },
            { role: "model", text: data.answer }
        );

        state.chatHistory = state.chatHistory.slice(-10);

    } catch (error) {
        loading?.remove();
        addChatMessage("AI Error: " + error.message, "assistant");

    } finally {
        if (button) button.disabled = false;
        input?.focus();
    }
}

function setupAISuggestions() {
    document.querySelectorAll(".suggestion").forEach(button => {
        button.addEventListener("click", () => {
            askAI(button.textContent.trim());
        });
    });
}

/* =========================================
   BACKUP EXPORT
========================================= */

function exportBackup() {
    const backup = {
        students: state.students,
        teachers: state.teachers,
        attendance: state.attendance,
        fees: state.fees,
        exams: state.exams,
        timetable: state.timetable,
        exportedAt: new Date().toISOString()
    };

    const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "edupilot-backup.json";
    link.click();

    URL.revokeObjectURL(url);
    notify("Backup exported successfully.");
}

/* =========================================
   EVENT LISTENERS
========================================= */

function setupEvents() {
    setupNavigation();

    connect("student-form", "submit", addStudent);
    connect("teacher-form", "submit", addTeacher);
    connect("attendance-student-form", "submit", addAttendanceStudent);
    connect("fee-form", "submit", addFee);
    connect("exam-form", "submit", addExam);
    connect("timetable-form", "submit", addTimetable);

    connect("attendance-class", "change", loadAttendanceRoster);
    connect("save-attendance", "click", saveAttendance);

    connect("fee-filter", "change", renderFees);
    connect("tt-day-filter", "change", renderTimetable);

    setupSearch("student-search", "students-table");
    setupSearch("teacher-search", "teachers-table");
    setupSearch("attendance-search", "attendance-table");
    setupSearch("fee-search", "fees-table");
    setupSearch("exam-search", "exams-table");
    setupSearch("tt-search", "timetable-table");

    connect("ai-form", "submit", event => {
        event.preventDefault();
        askAI(value("ai-input"));
    });

    setupAISuggestions();

    connect("export-btn", "click", exportBackup);
    connect("export-backup", "click", exportBackup);
}

/* =========================================
   APPLICATION START
========================================= */

document.addEventListener("DOMContentLoaded", async () => {
    setupEvents();

    if ($("attendance-date")) {
        $("attendance-date").value = today();
    }

    if ($("today-date")) {
        $("today-date").textContent =
            new Date().toLocaleDateString("en-PK", {
                day: "numeric",
                month: "long",
                year: "numeric"
            });
    }

    await loadAllData();
    loadAttendanceRoster();

    console.log("EduPilot frontend initialized.");
});