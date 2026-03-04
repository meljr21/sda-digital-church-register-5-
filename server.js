import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import nodemailer from 'nodemailer';

const app = express();
const PORT = 3001;

// MySQL Connection Configuration
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'sda_church_registry'
};

app.use(cors());
app.use(express.json({ limit: '50mb' }));

async function getPool() {
  return mysql.createPool(dbConfig);
}

const pool = await getPool();

const mailTransport = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD
  }
});

const resetTokens = new Map();
const RESET_TOKEN_TTL_MS = 1000 * 60 * 30; // 30 minutes

const getChurchId = (req) => {
  const headerId = req.headers['x-church-id'];
  if (headerId && typeof headerId === 'string') return headerId;
  const host = (req.hostname || '').split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    const parts = host.split('.');
    if (parts.length >= 3) return parts[0];
  }
  return process.env.DEMO_CHURCH_ID || 'demo';
};

const toDateOnly = (value) => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().split('T')[0];
};

/* ============================
   HEALTH
============================ */
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'healthy', database: dbConfig.database });
  } catch (err) {
    res.status(500).json({ status: 'unhealthy', error: err.message });
  }
});

/* ============================
   USERS / CLASSES / DATA
============================ */
app.get('/api/users', async (_, res) => {
  try {
    const churchId = getChurchId(_);
    const [users] = await pool.query('SELECT * FROM users WHERE churchId = ?', [churchId]);
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Clerk password reset email (mock)
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ error: 'Missing email' });
    }
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      return res.status(500).json({ error: 'Email service not configured' });
    }

    const churchId = getChurchId(req);
    const [users] = await pool.query('SELECT id, role FROM users WHERE email = ? AND churchId = ?', [email, churchId]);
    if (!users.length || users[0].role !== 'CLERK') {
      return res.status(404).json({ error: 'Clerk account not found' });
    }

    const resetToken = `reset_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const expiresAt = Date.now() + RESET_TOKEN_TTL_MS;
    resetTokens.set(resetToken, { email, expiresAt, churchId });
    const resetLink = `${process.env.APP_URL || 'http://localhost:5173'}/#/reset/${resetToken}`;

    await mailTransport.sendMail({
      from: process.env.EMAIL_FROM || process.env.GMAIL_USER,
      to: email,
      subject: 'SDA Registry Password Reset',
      text: `You requested a password reset. Use this link to continue: ${resetLink}`,
      html: `<p>You requested a password reset.</p><p><a href="${resetLink}">Click here to reset your password</a></p>`
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Failed to send reset email' });
  }
});

app.post('/api/auth/reset', async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (!token || !password) {
      return res.status(400).json({ error: 'Missing token or password' });
    }

    const entry = resetTokens.get(token);
    if (!entry || entry.expiresAt < Date.now()) {
      resetTokens.delete(token);
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const [result] = await pool.query(
      'UPDATE users SET password = ? WHERE email = ? AND role = ? AND churchId = ?',
      [password, entry.email, 'CLERK', entry.churchId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Clerk account not found' });
    }

    resetTokens.delete(token);
    res.json({ success: true });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

// Notify teachers about upcoming Sabbath
app.post('/api/notifications/next-sabbath', async (req, res) => {
  try {
    const { message, sabbathDate, recipients } = req.body || {};
    if (!message) {
      return res.status(400).json({ error: 'Missing message' });
    }
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      return res.status(500).json({ error: 'Email service not configured' });
    }

    const churchId = getChurchId(req);
    const normalizeRecipients = (value) => {
      if (!value) return [];
      if (Array.isArray(value)) {
        return value.map(v => String(v).trim()).filter(v => v.includes('@'));
      }
      if (typeof value === 'string') {
        return value
          .split(/[,;\s]+/)
          .map(v => v.trim())
          .filter(v => v.includes('@'));
      }
      return [];
    };

    let targetRecipients = normalizeRecipients(recipients);
    if (targetRecipients.length === 0) {
      const [teachers] = await pool.query(
        'SELECT name, email FROM users WHERE role = ? AND churchId = ? AND email IS NOT NULL',
        ['TEACHER', churchId]
      );

      if (!teachers.length) {
        return res.status(404).json({ error: 'No teachers with email found' });
      }
      targetRecipients = teachers.map(t => t.email).filter(Boolean);
    }

    const dateOnly = toDateOnly(sabbathDate);
    const subjectDate = dateOnly ? ` - ${dateOnly}` : '';
    const subject = `Sabbath School Notice${subjectDate}`;
    const finalMessage = dateOnly ? `${message}\n\nDate: ${dateOnly}` : message;

    await mailTransport.sendMail({
      from: process.env.EMAIL_FROM || process.env.GMAIL_USER,
      to: process.env.EMAIL_FROM || process.env.GMAIL_USER,
      bcc: targetRecipients,
      subject,
      text: finalMessage,
      html: `<p>${finalMessage.replace(/\n/g, '<br />')}</p>`
    });

    res.json({ success: true, recipients: targetRecipients.length });
  } catch (err) {
    console.error('Next sabbath notification error:', err);
    res.status(500).json({ error: 'Failed to send notification' });
  }
});

// Create a new user (teacher/clerk/admin)
app.post('/api/users', async (req, res) => {
  try {
    const {
      id,
      name,
      email,
      password,
      role,
      assignedClass,
      language,
      churchName,
      churchId
    } = req.body;

    if (!id || !name || !email || !password || !role) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const scopedChurchId = churchId || getChurchId(req);

    const [existing] = await pool.query(
      'SELECT id FROM users WHERE email = ? AND churchId = ?',
      [email, scopedChurchId]
    );
    if (existing.length) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    await pool.query(
      `INSERT INTO users
       (id,name,email,password,role,assignedClass,language,churchName,churchId)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        id,
        name,
        email,
        password,
        role,
        assignedClass || null,
        language || null,
        churchName || null,
        scopedChurchId
      ]
    );

    res.status(201).json({
      id,
      name,
      email,
      password,
      role,
      assignedClass: assignedClass || null,
      language: language || null,
      churchName: churchName || null,
      churchId: scopedChurchId
    });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Update last login timestamp
app.put('/api/users/:id/last-login', async (req, res) => {
  try {
    const { id } = req.params;
    const churchId = getChurchId(req);
    const [result] = await pool.query(
      'UPDATE users SET last_login = NOW() WHERE id = ? AND churchId = ?',
      [id, churchId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Last login update error:', err);
    res.status(500).json({ error: 'Failed to update last login' });
  }
});

// Remove user (teacher/clerk/admin)
app.delete('/api/users/:id', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { id } = req.params;
    const churchId = getChurchId(req);
    await connection.beginTransaction();

    // Unassign classes for this teacher
    await connection.query(
      'UPDATE classes SET teacherId = "" WHERE teacherId = ? AND churchId = ?',
      [id, churchId]
    );

    const [result] = await connection.query('DELETE FROM users WHERE id = ? AND churchId = ?', [id, churchId]);
    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'User not found' });
    }

    await connection.commit();
    res.json({ success: true });
  } catch (err) {
    await connection.rollback();
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Failed to delete user' });
  } finally {
    connection.release();
  }
});

// Update teacher assignment
app.put('/api/users/:id/assignment', async (req, res) => {
  try {
    const { id } = req.params;
    const { assignedClass, language } = req.body;
    const churchId = getChurchId(req);

    if (!assignedClass) {
      return res.status(400).json({ error: 'Missing assignedClass' });
    }

    const [result] = await pool.query(
      'UPDATE users SET assignedClass = ?, language = COALESCE(?, language) WHERE id = ? AND churchId = ?',
      [assignedClass, language || null, id, churchId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Assignment update error:', err);
    res.status(500).json({ error: 'Failed to update assignment' });
  }
});

// Assign/replace a teacher for a class
app.put('/api/classes/:id/teacher', async (req, res) => {
  try {
    const { id } = req.params;
    const { teacherId, language } = req.body;
    const churchId = getChurchId(req);

    if (!teacherId) {
      return res.status(400).json({ error: 'Missing teacherId' });
    }

    const [result] = await pool.query(
      'UPDATE classes SET teacherId = ?, language = COALESCE(?, language) WHERE id = ? AND churchId = ?',
      [teacherId, language || null, id, churchId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Class not found' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Update class teacher error:', err);
    res.status(500).json({ error: 'Failed to update class teacher' });
  }
});

// Create a new class
app.post('/api/classes', async (req, res) => {
  try {
    const { id, name, teacherId, language } = req.body || {};
    const churchId = getChurchId(req);

    if (!name) {
      return res.status(400).json({ error: 'Missing class name' });
    }

    const classId = id || `class_${Date.now()}`;
    const classTeacherId = typeof teacherId === 'string' ? teacherId : '';
    const classLanguage = typeof language === 'string' && language.trim() ? language.trim() : 'English';

    await pool.query(
      'INSERT INTO classes (id, name, teacherId, language, churchId) VALUES (?, ?, ?, ?, ?)',
      [classId, name, classTeacherId, classLanguage, churchId]
    );

    res.json({
      id: classId,
      name,
      teacherId: classTeacherId,
      language: classLanguage,
      students: []
    });
  } catch (err) {
    console.error('Create class error:', err);
    res.status(500).json({ error: 'Failed to create class' });
  }
});

app.get('/api/classes', async (_, res) => {
  try {
    const churchId = getChurchId(_);
    const [classes] = await pool.query('SELECT * FROM classes WHERE churchId = ?', [churchId]);

    const classesWithStudents = await Promise.all(
      classes.map(async c => {
        const [students] = await pool.query(
          `SELECT id,name,classId,email,phone,address,age,gender,baptized,member_since,
           emergency_contact,medical_notes,attendanceStatus,attendanceNote,
           lessonStudied = 1 AS lessonStudied
           FROM students WHERE classId = ? AND churchId = ?`,
          [c.id, churchId]
        );
        return { ...c, students };
      })
    );

    res.json(classesWithStudents);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch classes' });
  }
});

// Delete student
app.delete('/api/students/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const churchId = getChurchId(req);
    const [result] = await pool.query('DELETE FROM students WHERE id = ? AND churchId = ?', [id, churchId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Student not found' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Delete student error:', err);
    res.status(500).json({ error: 'Failed to delete student' });
  }
});

// Create student
app.post('/api/students', async (req, res) => {
  try {
    const {
      id,
      name,
      classId,
      email,
      phone,
      address,
      age,
      gender,
      baptized,
      member_since,
      emergency_contact,
      medical_notes,
      attendanceStatus,
      lessonStudied,
      attendanceNote,
      churchId
    } = req.body;

    if (!id || !name || !classId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const scopedChurchId = churchId || getChurchId(req);

    await pool.query(
      `INSERT INTO students
       (id, name, classId, email, phone, address, age, gender, baptized, member_since, emergency_contact, medical_notes, attendanceStatus, lessonStudied, attendanceNote, churchId)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id,
        name,
        classId,
        email || null,
        phone || null,
        address || null,
        age || null,
        gender || null,
        baptized ? 1 : 0,
        toDateOnly(member_since),
        emergency_contact || null,
        medical_notes || null,
        attendanceStatus || 'unmarked',
        lessonStudied ? 1 : 0,
        attendanceNote || null,
        scopedChurchId
      ]
    );

    res.status(201).json(req.body);
  } catch (err) {
    console.error('Create student error:', err);
    res.status(500).json({ error: 'Failed to create student' });
  }
});

// Update student
app.put('/api/students/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const churchId = getChurchId(req);
    const {
      name,
      email,
      phone,
      age,
      gender,
      baptized,
      member_since,
      emergency_contact,
      medical_notes,
      address
    } = req.body;

    const [result] = await pool.query(
      `UPDATE students
       SET name = ?, email = ?, phone = ?, address = ?, age = ?, gender = ?, baptized = ?, member_since = ?, emergency_contact = ?, medical_notes = ?
       WHERE id = ? AND churchId = ?`,
      [
        name,
        email || null,
        phone || null,
        address || null,
        age || null,
        gender || null,
        baptized ? 1 : 0,
        toDateOnly(member_since),
        emergency_contact || null,
        medical_notes || null,
        id,
        churchId
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Student not found' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Update student error:', err);
    res.status(500).json({ error: 'Failed to update student' });
  }
});

/* ============================
   USER REGISTRATION
============================ */
app.post('/api/users/register', async (req, res) => {
  try {
    const {
      id,
      name,
      email,
      password,
      role,
      assignedClass,
      language,
      churchName,
      churchId
    } = req.body;

    // Basic validation
    if (!id || !name || !email || !password || !role) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Prevent duplicate email
    const scopedChurchId = churchId || getChurchId(req);
    const [existing] = await pool.query(
      'SELECT id FROM users WHERE email = ? AND churchId = ?',
      [email, scopedChurchId]
    );

    if (existing.length) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    await pool.query(
      `INSERT INTO users
       (id,name,email,password,role,assignedClass,language,churchName,churchId)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        id,
        name,
        email,
        password,
        role,
        assignedClass || null,
        language || null,
        churchName || null,
        scopedChurchId
      ]
    );

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Register Error:', err);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

/* ============================
   ANNOUNCEMENTS (MISSING FIX)
============================ */
app.get('/api/announcements', async (_, res) => {
  try {
    const churchId = getChurchId(_);
    const [announcements] = await pool.query(
      'SELECT * FROM announcements WHERE churchId = ? ORDER BY timestamp DESC',
      [churchId]
    );
    res.json(announcements);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
});

/* ============================
   OFFERINGS
============================ */
app.get('/api/offerings', async (_, res) => {
  try {
    const churchId = getChurchId(_);
    const [rows] = await pool.query('SELECT * FROM offerings WHERE id = ? AND churchId = ?', ['current', churchId]);
    if (!rows.length) return res.json(null);
    res.json(rows[0]);
  } catch (err) {
    console.error('Offerings fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch offerings' });
  }
});

/* ============================
   ANNOUNCEMENTS CREATE
============================ */
app.post('/api/announcements', async (req, res) => {
  try {
    const {
      id,
      teacherId,
      teacherName,
      className,
      content,
      category,
      priority,
      status,
      timestamp,
      churchId
    } = req.body;

    if (!id || !teacherId || !teacherName || !className || !content || !timestamp) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const dbTimestamp = timestamp ? timestamp.slice(0, 19).replace('T', ' ') : null;
    const scopedChurchId = churchId || getChurchId(req);

    await pool.query(
      `INSERT INTO announcements
       (id, teacherId, teacherName, className, content, category, priority, status, timestamp, churchId)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        id,
        teacherId,
        teacherName,
        className,
        content,
        category || 'REPORT',
        priority || 'MEDIUM',
        status || 'pending',
        dbTimestamp,
        scopedChurchId
      ]
    );

    res.status(201).json(req.body);
  } catch (err) {
    console.error('Announcement create error:', err);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
});

/* ============================
   ATTENDANCE CREATE
============================ */
app.post('/api/attendance', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const {
      id,
      date,
      classId,
      className,
      teacherId,
      teacherName,
      totalStudents,
      presentCount,
      absentCount,
      visitorCount,
      lessonStudyCount,
      records = [],
      visitors = [],
      churchId
    } = req.body;

    if (!id || !date || !classId || !className || !teacherId || !teacherName) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const scopedChurchId = churchId || getChurchId(req);
    await connection.beginTransaction();

    await connection.query(
      `INSERT INTO attendance_records
       (id, date, classId, className, teacherId, teacherName, totalStudents, presentCount, absentCount, visitorCount, lessonStudyCount, churchId)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id,
        date,
        classId,
        className,
        teacherId,
        teacherName,
        totalStudents || 0,
        presentCount || 0,
        absentCount || 0,
        visitorCount || 0,
        lessonStudyCount || 0,
        scopedChurchId
      ]
    );

    const attendanceRows = (records || [])
      .filter(r => r.id && r.name)
      .map(r => [id, r.id, r.name, r.attendanceStatus || 'unmarked', r.lessonStudied ? 1 : 0, r.attendanceNote || null, scopedChurchId]);

    if (attendanceRows.length > 0) {
      await connection.query(
        'INSERT INTO attendance_students (recordId, studentId, name, status, lessonStudied, notes, churchId) VALUES ?',
        [attendanceRows]
      );
    }

    const visitorRows = (visitors || [])
      .filter(v => v.id && v.name)
      .map(v => [
        v.id,
        id,
        v.name,
        v.classId || classId,
        v.contact || null,
        v.email || null,
        v.phone || null,
        v.location || null,
        v.purpose || null,
        scopedChurchId
      ]);

    if (visitorRows.length > 0) {
      await connection.query(
        `INSERT INTO visitors
         (id, recordId, name, classId, contact, email, phone, location, purpose, churchId)
         VALUES ?`,
        [visitorRows]
      );
    }

    await connection.commit();
    res.status(201).json(req.body);
  } catch (err) {
    await connection.rollback();
    console.error('Attendance create error:', err);
    res.status(500).json({ error: 'Failed to create attendance record' });
  } finally {
    connection.release();
  }
});

/* ============================
   STUDENT ATTENDANCE UPDATE
============================ */
app.put('/api/students/attendance', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { classId, students = [] } = req.body;
    if (!classId || !Array.isArray(students)) {
      return res.status(400).json({ error: 'Missing classId or students' });
    }
    const churchId = getChurchId(req);

    await connection.beginTransaction();
    for (const s of students) {
      if (!s.id) continue;
      await connection.query(
        'UPDATE students SET attendanceStatus = ?, lessonStudied = ?, attendanceNote = ? WHERE id = ? AND classId = ? AND churchId = ?',
        [s.attendanceStatus || 'unmarked', s.lessonStudied ? 1 : 0, s.attendanceNote || null, s.id, classId, churchId]
      );
    }
    await connection.commit();
    res.json({ success: true });
  } catch (err) {
    await connection.rollback();
    console.error('Update student attendance error:', err);
    res.status(500).json({ error: 'Failed to update student attendance' });
  } finally {
    connection.release();
  }
});

/* ============================
   ORIGINAL DATA ENDPOINT
============================ */
app.get('/api/data', async (_, res) => {
  try {
    const churchId = getChurchId(_);
    const [users] = await pool.query('SELECT * FROM users WHERE churchId = ?', [churchId]);
    const [classes] = await pool.query('SELECT * FROM classes WHERE churchId = ?', [churchId]);
    const [students] = await pool.query('SELECT * FROM students WHERE churchId = ?', [churchId]);
    const [announcements] = await pool.query('SELECT * FROM announcements WHERE churchId = ?', [churchId]);
    const [attendanceRecords] = await pool.query('SELECT * FROM attendance_records WHERE churchId = ?', [churchId]);
    const [attStudents] = await pool.query('SELECT * FROM attendance_students WHERE churchId = ?', [churchId]);
    const [visitors] = await pool.query('SELECT * FROM visitors WHERE churchId = ?', [churchId]);

    const admins = users.filter(u => u.role === 'ADMIN');
    const clerks = users.filter(u => u.role === 'CLERK');
    const teachers = users.filter(u => u.role === 'TEACHER');

    const formattedClasses = classes.map(c => ({
      ...c,
      students: students
        .filter(s => s.classId === c.id)
        .map(s => ({ ...s, lessonStudied: !!s.lessonStudied }))
    }));

    const formattedAttendance = attendanceRecords.map(r => ({
      ...r,
      date: r.date.toISOString().split('T')[0],
      records: attStudents
        .filter(a => a.recordId === r.id)
        .map(a => ({
          id: a.studentId,
          name: a.name,
          attendanceStatus: a.status,
          lessonStudied: !!a.lessonStudied,
          attendanceNote: a.notes || null
        })),
      visitors: visitors.filter(v => v.recordId === r.id)
    }));

    res.json({
      admins,
      clerks,
      teachers,
      classes: formattedClasses,
      announcements,
      attendanceRecords: formattedAttendance
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to read from MySQL' });
  }
});

app.post('/api/sync', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    // Default to empty arrays if keys are missing
    const {
      admins = [],
      teachers = [],
      classes = [],
      announcements = [],
      attendanceRecords = [],
      offerings = {
        weeklyMission: 0,
        thirteenthSabbath: 0,
        birthdayThank: 0,
        investmentFund: 0
      }
    } = req.body;
    const churchId = getChurchId(req);

    await connection.beginTransaction();

    // 1️⃣ Sync Users
    await connection.query('DELETE FROM users WHERE churchId = ?', [churchId]);

    const allUsers = [...admins, ...teachers].filter(u => u.id && u.name); // skip null/undefined
    if (allUsers.length > 0) {
      await connection.query(
        'INSERT INTO users (id,name,email,password,role,assignedClass,language,churchName,churchId) VALUES ?',
        [allUsers.map(u => [
          u.id,
          u.name,
          u.email || null,
          u.password || null,
          u.role,
          u.assignedClass || null,
          u.language || null,
          u.churchName || null,
          churchId
        ])]
      );
    }

    // 2️⃣ Sync Classes and Students
    await connection.query('DELETE FROM students WHERE churchId = ?', [churchId]);
    await connection.query('DELETE FROM classes WHERE churchId = ?', [churchId]);

    if (classes.length > 0) {
      await connection.query(
        'INSERT INTO classes (id, name, teacherId, language, churchId) VALUES ?',
        [classes.map(c => [
          c.id,
          c.name,
          c.teacherId || '',
          c.language || '',
          churchId
        ])]
      );

      const allStudents = classes.flatMap(c => 
        (c.students || [])
          .filter(s => s.id && s.name)
          .map(s => [
            s.id,
            s.name,
            c.id,
            s.email || null,
            s.phone || null,
            s.address || null,
            s.age || null,
            s.gender || null,
            s.baptized ? 1 : 0,
            toDateOnly(s.member_since),
            s.emergency_contact || null,
            s.medical_notes || null,
            s.attendanceStatus || 'unmarked',
            s.lessonStudied ? 1 : 0,
            s.attendanceNote || null,
            churchId
          ])
      );

      if (allStudents.length > 0) {
        await connection.query(
          'INSERT INTO students (id, name, classId, email, phone, address, age, gender, baptized, member_since, emergency_contact, medical_notes, attendanceStatus, lessonStudied, attendanceNote, churchId) VALUES ?',
          [allStudents]
        );
      }
    }

    // 3️⃣ Sync Announcements
    await connection.query('DELETE FROM announcements WHERE churchId = ?', [churchId]);
    if (announcements.length > 0) {
      await connection.query(
        'INSERT INTO announcements (id, teacherId, teacherName, className, content, timestamp, status, churchId) VALUES ?',
        [announcements.map(a => [
          a.id,
          a.teacherId || null,
          a.teacherName || null,
          a.className || null,
          a.content || null,
          a.timestamp ? a.timestamp.slice(0, 19).replace('T', ' ') : null,
          a.status || 'pending',
          churchId
        ])]
      );
    }

    // 3B️⃣ Sync Offerings
    await connection.query('DELETE FROM offerings WHERE churchId = ?', [churchId]);
    await connection.query(
      'INSERT INTO offerings (id, weeklyMission, thirteenthSabbath, birthdayThank, investmentFund, churchId) VALUES (?,?,?,?,?,?)',
      [
        'current',
        Number(offerings.weeklyMission || 0),
        Number(offerings.thirteenthSabbath || 0),
        Number(offerings.birthdayThank || 0),
        Number(offerings.investmentFund || 0),
        churchId
      ]
    );

    // 4️⃣ Sync Attendance Records + Students + Visitors
    await connection.query('DELETE FROM visitors WHERE churchId = ?', [churchId]);
    await connection.query('DELETE FROM attendance_students WHERE churchId = ?', [churchId]);
    await connection.query('DELETE FROM attendance_records WHERE churchId = ?', [churchId]);

    if (attendanceRecords.length > 0) {
      // Attendance Records
      await connection.query(
        'INSERT INTO attendance_records (id, date, classId, className, teacherId, teacherName, totalStudents, presentCount, absentCount, visitorCount, lessonStudyCount, churchId) VALUES ?',
        [attendanceRecords.map(r => [
          r.id,
          r.date,
          r.classId,
          r.className,
          r.teacherId,
          r.teacherName,
          r.totalStudents || 0,
          r.presentCount || 0,
          r.absentCount || 0,
          r.visitorCount || 0,
          r.lessonStudyCount || 0,
          churchId
        ])]
      );

      // Attendance Students
      const historyStudents = attendanceRecords.flatMap(r =>
        (r.records || []).filter(s => s.id && s.name).map(s => [
          r.id,
          s.id,
          s.name,
          s.attendanceStatus || 'unmarked',
          s.lessonStudied ? 1 : 0,
          s.attendanceNote || null,
          churchId
        ])
      );
      if (historyStudents.length > 0) {
        await connection.query(
          'INSERT INTO attendance_students (recordId, studentId, name, status, lessonStudied, notes, churchId) VALUES ?',
          [historyStudents]
        );
      }

      // Attendance Visitors
      const historyVisitors = attendanceRecords.flatMap(r =>
        (r.visitors || []).map(v => [
          v.id || `vis_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          r.id,
          v.name,
          r.classId,
          v.contact || null,
          v.location || null,
          v.purpose || null,
          churchId
        ])
      );
      if (historyVisitors.length > 0) {
        await connection.query(
          'INSERT INTO visitors (id, recordId, name, classId, contact, location, purpose, churchId) VALUES ?',
          [historyVisitors]
        );
      }
    }

    await connection.commit();
    console.log(`[${new Date().toLocaleTimeString()}] SDA MySQL Sync Successful.`);
    res.json({ success: true });
  } catch (err) {
    await connection.rollback();
    console.error('MySQL Sync Error:', err);
    res.status(500).json({ error: 'Failed to sync database', message: err.message });
  } finally {
    connection.release();
  }
});



/* ============================
   SERVER START
============================ */
app.listen(PORT, () => {
  console.log(`✅ SDA Backend running at http://localhost:${PORT}`);
});
