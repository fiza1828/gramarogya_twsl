-- ============================================================================
-- Gram Arogya - Rural Healthcare Appointment System (SDG 3)
-- MySQL 8.0+ Schema Script (MySQL Workbench 8.0 CE Compatible)
-- Run top-to-bottom via: File > Open SQL Script > Execute (lightning bolt)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS gram_arogya
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE gram_arogya;

-- ----------------------------------------------------------------------------
-- 1. LANGUAGES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS languages (
    language_id   INT AUTO_INCREMENT PRIMARY KEY,
    language_name VARCHAR(50) NOT NULL,
    locale_code   VARCHAR(10) NOT NULL,
    UNIQUE KEY uq_languages_name (language_name),
    UNIQUE KEY uq_languages_locale (locale_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. USERS (Patients, Clinic Staff, Admin)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id       INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(120) NOT NULL,
    email         VARCHAR(190) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    phone         VARCHAR(20) NOT NULL,
    role          ENUM('Patient', 'Clinic Staff', 'Admin') NOT NULL DEFAULT 'Patient',
    address       VARCHAR(255) DEFAULT '',
    locale_code   VARCHAR(10) NOT NULL DEFAULT 'en',
    language_id   INT NOT NULL DEFAULT 1,
    date_joined   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_users_email (email),
    INDEX idx_users_role (role),
    CONSTRAINT fk_users_language
        FOREIGN KEY (language_id) REFERENCES languages(language_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. PROFILES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profiles (
    profile_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT NOT NULL,
    age        INT NULL,
    gender     ENUM('Female', 'Male', 'Other', 'Prefer not to say') NULL,
    village    VARCHAR(120) DEFAULT '',
    picture    TEXT,
    UNIQUE KEY uq_profiles_user (user_id),
    CONSTRAINT chk_profiles_age CHECK (age IS NULL OR (age >= 0 AND age <= 120)),
    CONSTRAINT fk_profiles_user
        FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. NOTIFICATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    notif_id   INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT NOT NULL,
    message    TEXT NOT NULL,
    type       ENUM('Appointment', 'Approval', 'Rejection', 'Cancellation', 'System') NOT NULL DEFAULT 'Appointment',
    is_read    TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notif_user_read (user_id, is_read, created_at),
    CONSTRAINT fk_notif_user
        FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. CLINICS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS clinics (
    clinic_id          INT AUTO_INCREMENT PRIMARY KEY,
    clinic_name        VARCHAR(150) NOT NULL,
    district           VARCHAR(80) NOT NULL,
    location           VARCHAR(120) NOT NULL,
    address            VARCHAR(255) NOT NULL,
    contact_number     VARCHAR(30) NOT NULL,
    timings            VARCHAR(80) NOT NULL DEFAULT '9:00 AM - 5:00 PM',
    available_services TEXT NOT NULL,
    status             ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
    UNIQUE KEY uq_clinics_name (clinic_name),
    INDEX idx_clinics_district (district),
    INDEX idx_clinics_location (location),
    INDEX idx_clinics_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. SERVICES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
    service_id  INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    UNIQUE KEY uq_services_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. CLINIC_SERVICES (Many-to-Many)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS clinic_services (
    clinic_id  INT NOT NULL,
    service_id INT NOT NULL,
    PRIMARY KEY (clinic_id, service_id),
    CONSTRAINT fk_cs_clinic
        FOREIGN KEY (clinic_id) REFERENCES clinics(clinic_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_cs_service
        FOREIGN KEY (service_id) REFERENCES services(service_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. DOCTORS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS doctors (
    doctor_id           INT AUTO_INCREMENT PRIMARY KEY,
    clinic_id           INT NOT NULL,
    doctor_name         VARCHAR(120) NOT NULL,
    specialization      VARCHAR(120) NOT NULL,
    experience          INT NOT NULL DEFAULT 0,
    availability_status ENUM('Available', 'Unavailable') NOT NULL DEFAULT 'Available',
    UNIQUE KEY uq_clinic_doctor (clinic_id, doctor_name),
    INDEX idx_doctors_clinic (clinic_id),
    CONSTRAINT chk_doctors_exp CHECK (experience >= 0 AND experience <= 70),
    CONSTRAINT fk_doctors_clinic
        FOREIGN KEY (clinic_id) REFERENCES clinics(clinic_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. TIME_SLOTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS time_slots (
    slot_id          INT AUTO_INCREMENT PRIMARY KEY,
    doctor_id        INT NOT NULL,
    clinic_id        INT NOT NULL,
    appointment_date DATE NOT NULL,
    start_time       TIME NOT NULL,
    end_time         TIME NOT NULL,
    status           ENUM('Free', 'Booked') NOT NULL DEFAULT 'Free',
    UNIQUE KEY uq_doctor_date_time (doctor_id, appointment_date, start_time),
    INDEX idx_slots_doctor_date (doctor_id, appointment_date, status),
    INDEX idx_slots_clinic (clinic_id),
    CONSTRAINT chk_slot_time_order CHECK (end_time > start_time),
    CONSTRAINT fk_slots_doctor
        FOREIGN KEY (doctor_id) REFERENCES doctors(doctor_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_slots_clinic
        FOREIGN KEY (clinic_id) REFERENCES clinics(clinic_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. PATIENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patients (
    patient_id    INT AUTO_INCREMENT PRIMARY KEY,
    user_id       INT NULL,
    patient_name  VARCHAR(150) NOT NULL,
    mobile_number VARCHAR(20) NOT NULL,
    UNIQUE KEY uq_patient_mobile_name (mobile_number, patient_name),
    INDEX idx_patients_user (user_id),
    CONSTRAINT fk_patients_user
        FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. APPOINTMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
    appointment_id   INT AUTO_INCREMENT PRIMARY KEY,
    patient_id       INT NOT NULL,
    user_id          INT NULL,
    clinic_id        INT NOT NULL,
    doctor_id        INT NOT NULL,
    slot_id          INT NOT NULL,
    appointment_date DATE NOT NULL,
    reason_for_visit VARCHAR(255) NOT NULL,
    staff_reason     VARCHAR(255) DEFAULT '',
    status           ENUM('Pending', 'Approved', 'Rejected', 'Cancelled') NOT NULL DEFAULT 'Pending',
    created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_appts_patient (patient_id),
    INDEX idx_appts_user (user_id),
    INDEX idx_appts_clinic (clinic_id),
    INDEX idx_appts_slot (slot_id),
    INDEX idx_appts_status_date (status, appointment_date),
    CONSTRAINT fk_appts_patient
        FOREIGN KEY (patient_id) REFERENCES patients(patient_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appts_user
        FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_appts_clinic
        FOREIGN KEY (clinic_id) REFERENCES clinics(clinic_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appts_doctor
        FOREIGN KEY (doctor_id) REFERENCES doctors(doctor_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_appts_slot
        FOREIGN KEY (slot_id) REFERENCES time_slots(slot_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. HEALTH_INFO
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS health_info (
    info_id  INT AUTO_INCREMENT PRIMARY KEY,
    title    VARCHAR(160) NOT NULL,
    category VARCHAR(80) NOT NULL,
    content  TEXT NOT NULL,
    UNIQUE KEY uq_health_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
