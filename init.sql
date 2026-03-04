-- ============================================
-- SDA CHURCH REGISTRY COMPLETE DATABASE v2.0
-- ============================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";

-- ============================================
-- 1. DROPDOWN TABLES (For all dropdowns)
-- ============================================

-- Languages table
CREATE TABLE IF NOT EXISTS `languages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `language_name` VARCHAR(50) NOT NULL UNIQUE,
  `language_code` VARCHAR(10) NOT NULL UNIQUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Class Options (for dropdown)
CREATE TABLE IF NOT EXISTS `class_options` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `class_name` VARCHAR(50) NOT NULL UNIQUE,
  `class_description` TEXT,
  `max_students` INT DEFAULT 30,
  `recommended_age` VARCHAR(50),
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Churches table
CREATE TABLE IF NOT EXISTS `churches` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `church_name` VARCHAR(100) NOT NULL UNIQUE,
  `location` VARCHAR(100),
  `pastor_name` VARCHAR(100),
  `contact_number` VARCHAR(20),
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- 2. USERS (Clerks, Teachers, Admins)
-- ============================================

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NOT NULL,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('CLERK', 'TEACHER', 'ADMIN') NOT NULL DEFAULT 'TEACHER',
  `assignedClass` VARCHAR(50) DEFAULT NULL,
  `language` VARCHAR(50) DEFAULT NULL,
  `churchName` VARCHAR(100) DEFAULT NULL,
  `churchId` VARCHAR(100) NOT NULL DEFAULT 'demo',
  `is_active` BOOLEAN DEFAULT TRUE,
  `last_login` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_church_email` (`churchId`, `email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- 3. CLASSES (Actual classes with teachers)
-- ============================================

CREATE TABLE IF NOT EXISTS `classes` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `teacherId` VARCHAR(50) NOT NULL,
  `language` VARCHAR(50) NOT NULL,
  `church` VARCHAR(100) DEFAULT NULL,
  `churchId` VARCHAR(100) NOT NULL DEFAULT 'demo',
  `max_capacity` INT DEFAULT 30,
  `current_count` INT DEFAULT 0,
  `meeting_time` VARCHAR(50) DEFAULT 'Sabbath Morning',
  `room_number` VARCHAR(20) DEFAULT NULL,
  `is_active` BOOLEAN DEFAULT TRUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_teacher` (`teacherId`),
  INDEX `idx_language` (`language`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- 4. STUDENTS
-- ============================================

CREATE TABLE IF NOT EXISTS `students` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `classId` VARCHAR(50) NOT NULL,
  `email` VARCHAR(100) DEFAULT NULL,
  `phone` VARCHAR(20) DEFAULT NULL,
  `address` VARCHAR(150) DEFAULT NULL,
  `age` INT DEFAULT NULL,
  `gender` ENUM('MALE', 'FEMALE') DEFAULT NULL,
  `baptized` BOOLEAN DEFAULT FALSE,
  `member_since` DATE DEFAULT NULL,
  `emergency_contact` VARCHAR(100) DEFAULT NULL,
  `medical_notes` TEXT DEFAULT NULL,
  `attendanceStatus` VARCHAR(20) DEFAULT 'unmarked',
  `lessonStudied` BOOLEAN DEFAULT FALSE,
  `attendanceNote` VARCHAR(255) DEFAULT NULL,
  `churchId` VARCHAR(100) NOT NULL DEFAULT 'demo',
  `is_active` BOOLEAN DEFAULT TRUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_class` (`classId`),
  INDEX `idx_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- 5. ATTENDANCE SYSTEM
-- ============================================

-- Attendance Records (daily summary)
CREATE TABLE IF NOT EXISTS `attendance_records` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `date` DATE NOT NULL,
  `classId` VARCHAR(50) NOT NULL,
  `className` VARCHAR(100) NOT NULL,
  `teacherId` VARCHAR(50) NOT NULL,
  `teacherName` VARCHAR(100) NOT NULL,
  `totalStudents` INT NOT NULL DEFAULT 0,
  `presentCount` INT NOT NULL DEFAULT 0,
  `absentCount` INT NOT NULL DEFAULT 0,
  `visitorCount` INT NOT NULL DEFAULT 0,
  `lessonStudyCount` INT NOT NULL DEFAULT 0,
  `notes` TEXT DEFAULT NULL,
  `churchId` VARCHAR(100) NOT NULL DEFAULT 'demo',
  `submitted_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_date` (`date`),
  INDEX `idx_class` (`classId`),
  INDEX `idx_teacher` (`teacherId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Attendance Students (snapshot)
CREATE TABLE IF NOT EXISTS `attendance_students` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `recordId` VARCHAR(50) NOT NULL,
  `studentId` VARCHAR(50) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `status` VARCHAR(20) NOT NULL,
  `lessonStudied` BOOLEAN DEFAULT FALSE,
  `churchId` VARCHAR(100) NOT NULL DEFAULT 'demo',
  `checkin_time` TIME DEFAULT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  INDEX `idx_record` (`recordId`),
  INDEX `idx_student` (`studentId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- 6. VISITORS
-- ============================================

CREATE TABLE IF NOT EXISTS `visitors` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `recordId` VARCHAR(50) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `classId` VARCHAR(50) NOT NULL,
  `contact` VARCHAR(100) DEFAULT NULL,
  `email` VARCHAR(100) DEFAULT NULL,
  `phone` VARCHAR(20) DEFAULT NULL,
  `location` VARCHAR(100) DEFAULT NULL,
  `purpose` TEXT DEFAULT NULL,
  `churchId` VARCHAR(100) NOT NULL DEFAULT 'demo',
  `interest_level` ENUM('HIGH', 'MEDIUM', 'LOW') DEFAULT 'MEDIUM',
  `follow_up_required` BOOLEAN DEFAULT FALSE,
  `follow_up_notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_record` (`recordId`),
  INDEX `idx_class` (`classId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- 7. ANNOUNCEMENTS & REPORTS
-- ============================================

CREATE TABLE IF NOT EXISTS `announcements` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `teacherId` VARCHAR(50) NOT NULL,
  `teacherName` VARCHAR(100) NOT NULL,
  `className` VARCHAR(100) NOT NULL,
  `content` TEXT NOT NULL,
  `category` ENUM('REPORT', 'ANNOUNCEMENT', 'PRAYER_REQUEST', 'TESTIMONY') DEFAULT 'REPORT',
  `priority` ENUM('HIGH', 'MEDIUM', 'LOW') DEFAULT 'MEDIUM',
  `status` VARCHAR(20) DEFAULT 'pending',
  `approved_by` VARCHAR(50) DEFAULT NULL,
  `approved_at` DATETIME DEFAULT NULL,
  `timestamp` DATETIME NOT NULL,
  `churchId` VARCHAR(100) NOT NULL DEFAULT 'demo',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_teacher` (`teacherId`),
  INDEX `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- 7B. OFFERINGS
-- ============================================

CREATE TABLE IF NOT EXISTS `offerings` (
  `id` VARCHAR(20) NOT NULL,
  `weeklyMission` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `thirteenthSabbath` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `birthdayThank` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `investmentFund` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `churchId` VARCHAR(100) NOT NULL DEFAULT 'demo',
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`churchId`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================
-- 8. INSERT SAMPLE DATA
-- ============================================

-- Languages
INSERT IGNORE INTO `languages` (`language_name`, `language_code`) VALUES
('English', 'EN'),
('Swahili', 'SW'),
('French', 'FR'),
('Spanish', 'ES'),
('Arabic', 'AR'),
('Portuguese', 'PT'),
('Luganda', 'LG'),
('Kinyarwanda', 'RW'),
('Amharic', 'AM'),
('Tigrinya', 'TI');

-- Class Options
INSERT IGNORE INTO `class_options` (`class_name`, `class_description`, `recommended_age`) VALUES
('Beginners', 'Ages 0-2 (Cradle Roll)', '0-2 years'),
('Kindergarten', 'Ages 3-5 (Kindergarten)', '3-5 years'),
('Primary 1', 'Grade 1 level', '6-7 years'),
('Primary 2', 'Grade 2 level', '8-9 years'),
('Primary 3', 'Grade 3 level', '10-11 years'),
('Primary 4', 'Grade 4 level', '12-13 years'),
('Primary 5', 'Grade 5 level', '14-15 years'),
('Primary 6', 'Grade 6 level', '16-17 years'),
('Youth Class', 'Teenagers and young adults', '18-25 years'),
('Adult Class', 'Adult Bible study', '26+ years'),
('New Believers', 'New members class', 'All ages'),
('Bible Study', 'General Bible study group', 'All ages'),
('Pathfinders', 'Adventist Youth program', '10-15 years'),
('Adventurers', 'Young children program', '6-9 years');

-- Churches
INSERT IGNORE INTO `churches` (`church_name`, `location`, `pastor_name`, `contact_number`) VALUES
('Central SDA Church', 'City Center', 'Pastor John Smith', '+255-712-345678'),
('Northside SDA Church', 'North Area', 'Pastor Mary Johnson', '+255-713-456789'),
('Southgate SDA Church', 'South Area', 'Pastor Robert Brown', '+255-714-567890'),
('Westview SDA Church', 'West Area', 'Pastor Sarah Davis', '+255-715-678901'),
('Eastwood SDA Church', 'East Area', 'Pastor Michael Wilson', '+255-716-789012');

-- Users (with secure hashed passwords - 'password123')
INSERT IGNORE INTO `users` (`id`, `name`, `email`, `password`, `role`, `assignedClass`, `language`, `churchName`) VALUES
-- Admin
('admin_001', 'System Administrator', 'admin@church.com', '$2b$10$YourHashedPasswordHere', 'ADMIN', NULL, 'English', 'Central SDA Church'),
-- Clerks
('clerk_001', 'Sarah Miller', 'clerk@church.com', '$2b$10$YourHashedPasswordHere', 'CLERK', NULL, 'English', 'Central SDA Church'),
('clerk_002', 'David Wilson', 'david@church.com', '$2b$10$YourHashedPasswordHere', 'CLERK', NULL, 'Swahili', 'Northside SDA Church'),
-- Teachers
('teacher_001', 'John Doe', 'john@church.com', '$2b$10$YourHashedPasswordHere', 'TEACHER', 'Primary 1', 'English', 'Central SDA Church'),
('teacher_002', 'Jane Smith', 'jane@church.com', '$2b$10$YourHashedPasswordHere', 'TEACHER', 'Youth Class', 'Swahili', 'Northside SDA Church'),
('teacher_003', 'Robert Johnson', 'robert@church.com', '$2b$10$YourHashedPasswordHere', 'TEACHER', 'Adult Class', 'English', 'Southgate SDA Church'),
('teacher_004', 'Maria Garcia', 'maria@church.com', '$2b$10$YourHashedPasswordHere', 'TEACHER', 'New Believers', 'Spanish', 'Westview SDA Church');

-- Classes
INSERT IGNORE INTO `classes` (`id`, `name`, `teacherId`, `language`, `church`, `max_capacity`, `room_number`) VALUES
('class_001', 'Primary 1', 'teacher_001', 'English', 'Central SDA Church', 25, 'Room 101'),
('class_002', 'Youth Class', 'teacher_002', 'Swahili', 'Northside SDA Church', 30, 'Room 201'),
('class_003', 'Adult Class', 'teacher_003', 'English', 'Southgate SDA Church', 40, 'Main Hall'),
('class_004', 'New Believers', 'teacher_004', 'Spanish', 'Westview SDA Church', 20, 'Room 102');

-- Students
INSERT IGNORE INTO `students` (`id`, `name`, `classId`, `age`, `gender`, `baptized`, `attendanceStatus`) VALUES
-- Class 001 students
('stu_001', 'Michael Brown', 'class_001', 6, 'MALE', FALSE, 'unmarked'),
('stu_002', 'Emily Davis', 'class_001', 7, 'FEMALE', TRUE, 'unmarked'),
('stu_003', 'James Wilson', 'class_001', 6, 'MALE', FALSE, 'unmarked'),
('stu_004', 'Olivia Miller', 'class_001', 7, 'FEMALE', FALSE, 'unmarked'),
('stu_005', 'William Taylor', 'class_001', 6, 'MALE', TRUE, 'unmarked'),
-- Class 002 students
('stu_006', 'Sophia Anderson', 'class_002', 18, 'FEMALE', TRUE, 'unmarked'),
('stu_007', 'Benjamin Thomas', 'class_002', 20, 'MALE', FALSE, 'unmarked'),
('stu_008', 'Ava Jackson', 'class_002', 19, 'FEMALE', TRUE, 'unmarked'),
('stu_009', 'Lucas White', 'class_002', 22, 'MALE', TRUE, 'unmarked'),
('stu_010', 'Isabella Harris', 'class_002', 21, 'FEMALE', FALSE, 'unmarked'),
-- Class 003 students
('stu_011', 'Henry Martin', 'class_003', 35, 'MALE', TRUE, 'unmarked'),
('stu_012', 'Charlotte Lee', 'class_003', 42, 'FEMALE', TRUE, 'unmarked'),
('stu_013', 'Alexander Clark', 'class_003', 38, 'MALE', FALSE, 'unmarked'),
-- Class 004 students
('stu_014', 'Mia Rodriguez', 'class_004', 28, 'FEMALE', FALSE, 'unmarked'),
('stu_015', 'Daniel Lewis', 'class_004', 31, 'MALE', FALSE, 'unmarked');

-- Sample announcements
INSERT IGNORE INTO `announcements` (`id`, `teacherId`, `teacherName`, `className`, `content`, `category`, `status`, `timestamp`) VALUES
('ann_001', 'teacher_001', 'John Doe', 'Primary 1', 'Great participation in today\'s lesson about Noah\'s Ark. All students were engaged.', 'REPORT', 'approved', NOW() - INTERVAL 1 DAY),
('ann_002', 'teacher_002', 'Jane Smith', 'Youth Class', 'Special visitor from university campus ministry joined us today. Great discussion about faith in college.', 'ANNOUNCEMENT', 'pending', NOW() - INTERVAL 2 DAY);

-- ============================================
-- 9. CREATE VIEWS FOR EASY QUERYING
-- ============================================

CREATE OR REPLACE VIEW `teacher_dashboard_view` AS
SELECT 
    c.id as classId,
    c.name as className,
    c.language,
    c.teacherId,
    c.church,
    c.room_number,
    c.meeting_time,
    COUNT(s.id) as student_count,
    GROUP_CONCAT(CONCAT(s.name, ' (', s.age, ')') SEPARATOR ', ') as student_list
FROM classes c
LEFT JOIN students s ON c.id = s.classId
WHERE s.is_active = TRUE OR s.id IS NULL
GROUP BY c.id;

CREATE OR REPLACE VIEW `class_details_view` AS
SELECT 
    c.*,
    u.name as teacher_name,
    u.email as teacher_email,
    (SELECT COUNT(*) FROM students s WHERE s.classId = c.id AND s.is_active = TRUE) as active_students,
    (SELECT GROUP_CONCAT(s.name SEPARATOR ', ') FROM students s WHERE s.classId = c.id AND s.is_active = TRUE LIMIT 5) as sample_students
FROM classes c
LEFT JOIN users u ON c.teacherId = u.id;

-- ============================================
-- 10. VERIFICATION QUERY
-- ============================================

SELECT '✅ DATABASE CREATED SUCCESSFULLY!' as message;
SELECT '' as empty_line;

SELECT '📊 DATABASE SUMMARY:' as section;
SELECT 
    (SELECT COUNT(*) FROM users) as total_users,
    (SELECT COUNT(*) FROM users WHERE role = 'TEACHER') as teachers,
    (SELECT COUNT(*) FROM users WHERE role = 'CLERK') as clerks,
    (SELECT COUNT(*) FROM classes) as classes,
    (SELECT COUNT(*) FROM students) as students,
    (SELECT COUNT(*) FROM languages) as languages,
    (SELECT COUNT(*) FROM churches) as churches;

SELECT '' as empty_line;
SELECT '👨‍🏫 TEACHER DASHBOARD TEST DATA:' as section;
SELECT 
    u.name as teacher,
    u.email,
    c.name as assigned_class,
    c.language,
    (SELECT COUNT(*) FROM students s WHERE s.classId = c.id) as student_count
FROM users u
LEFT JOIN classes c ON u.id = c.teacherId
WHERE u.role = 'TEACHER';

COMMIT;

-- ============================================
-- ✅ DATABASE READY FOR TEACHER DASHBOARD
-- ============================================
