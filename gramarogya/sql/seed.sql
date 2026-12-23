-- ============================================================================
-- Gram Arogya - Idempotent Seed Data Script (MySQL 8.0+ / Workbench 8.0 CE)
-- Run AFTER sql/mysql_schema.sql via: File > Open SQL Script > Execute
-- Note: Demo users with scrypt password hashes are seeded via:
--       cd backend && npm run seed:users
-- ============================================================================

USE gram_arogya;

-- ----------------------------------------------------------------------------
-- SEED 1: LANGUAGES
-- ----------------------------------------------------------------------------
INSERT INTO languages (language_id, language_name, locale_code) VALUES
    (1, 'English', 'en'),
    (2, 'Kannada', 'kn'),
    (3, 'Hindi', 'hi')
ON DUPLICATE KEY UPDATE
    language_name = VALUES(language_name);

-- ----------------------------------------------------------------------------
-- SEED 2: SERVICES
-- ----------------------------------------------------------------------------
INSERT INTO services (service_id, name, description) VALUES
    (1, 'General', 'Outpatient consultations, fever, cough and basic medicines'),
    (2, 'Vaccination', 'Routine child and adult immunisation services'),
    (3, 'Maternal care', 'Antenatal check-ups, iron/folic acid supplements and postnatal care'),
    (4, 'First aid', 'Immediate wound dressing, burns care and minor trauma stabilization'),
    (5, 'Child care', 'Paediatric growth monitoring and common childhood illness care'),
    (6, 'Diagnostics', 'Basic blood sugar, haemoglobin and malaria screening tests')
ON DUPLICATE KEY UPDATE
    description = VALUES(description);

-- ----------------------------------------------------------------------------
-- SEED 3: CLINICS (7 Rural Health Centres & Clinics)
-- ----------------------------------------------------------------------------
INSERT INTO clinics (clinic_id, clinic_name, district, location, address, contact_number, timings, available_services, status) VALUES
    (1, 'Hubballi Rural Health Centre', 'Dharwad', 'Hubballi', 'Unkal Cross Road, Hubballi', '0836-2000111', '9:00 AM - 5:00 PM', 'General, Vaccination, Maternal care, Diagnostics', 'Active'),
    (2, 'Kundgol Primary Health Centre', 'Dharwad', 'Kundgol', 'Station Road, Kundgol', '0836-2000222', '8:30 AM - 4:30 PM', 'General, First aid', 'Active'),
    (3, 'Navalgund Community Clinic', 'Dharwad', 'Navalgund', 'Bazar Street, Navalgund', '0836-2000333', '9:00 AM - 1:00 PM', 'Vaccination, Child care', 'Active'),
    (4, 'Haveri Village Clinic', 'Haveri', 'Haveri', 'P.B. Road, Haveri', '08375-200444', '10:00 AM - 6:00 PM', 'General, Maternal care, Child care', 'Active'),
    (5, 'Kalghatgi Rural Health Centre', 'Dharwad', 'Kalghatgi', 'Main Bus Stand Road, Kalghatgi', '08370-200555', '9:00 AM - 5:00 PM', 'General, Vaccination, First aid, Diagnostics', 'Active'),
    (6, 'Vidyanagar Primary Health Centre', 'Dharwad', 'Vidyanagar', 'Vidyanagar, Hubli', '0836-2000666', '9:00 AM - 5:00 PM', 'General, Vaccination, Child care', 'Active'),
    (7, 'Gokul Road Community Clinic', 'Dharwad', 'Gokul Road', 'Gokul Road, Hubli', '0836-2000777', '8:30 AM - 2:30 PM', 'General, First aid, Diagnostics', 'Active')
ON DUPLICATE KEY UPDATE
    district = VALUES(district),
    location = VALUES(location),
    address = VALUES(address),
    contact_number = VALUES(contact_number),
    timings = VALUES(timings),
    available_services = VALUES(available_services),
    status = VALUES(status);

-- ----------------------------------------------------------------------------
-- SEED 4: CLINIC_SERVICES (Many-to-Many Mappings)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO clinic_services (clinic_id, service_id) VALUES
    (1, 1), (1, 2), (1, 3), (1, 6),
    (2, 1), (2, 4),
    (3, 2), (3, 5),
    (4, 1), (4, 3), (4, 5),
    (5, 1), (5, 2), (5, 4), (5, 6),
    (6, 1), (6, 2), (6, 5),
    (7, 1), (7, 4), (7, 6);

-- ----------------------------------------------------------------------------
-- SEED 5: DOCTORS (10 Sample Doctors across all 7 Clinics)
-- ----------------------------------------------------------------------------
INSERT INTO doctors (doctor_id, clinic_id, doctor_name, specialization, experience, availability_status) VALUES
    (1, 1, 'Dr. Anita Kulkarni', 'General Medicine', 9, 'Available'),
    (2, 1, 'Dr. Ramesh Patil', 'Obstetrics & Maternal Care', 12, 'Available'),
    (3, 2, 'Dr. Savita Hegde', 'General & Emergency Care', 7, 'Available'),
    (4, 3, 'Dr. Imran Shaikh', 'Paediatrics', 8, 'Available'),
    (5, 4, 'Dr. Meena Joshi', 'Maternal & Child Health', 11, 'Available'),
    (6, 4, 'Dr. Prakash Naik', 'General Medicine', 6, 'Available'),
    (7, 5, 'Dr. Kavita Deshpande', 'Community Medicine', 10, 'Available'),
    (8, 5, 'Dr. Suresh Gouda', 'General & Diagnostics', 5, 'Available'),
    (9, 6, 'Dr. Sneha Angadi', 'Paediatrics & Immunisation', 8, 'Available'),
    (10, 7, 'Dr. Vijaykumar Hiremath', 'General & Diagnostics', 7, 'Available')
ON DUPLICATE KEY UPDATE
    specialization = VALUES(specialization),
    experience = VALUES(experience),
    availability_status = VALUES(availability_status);

-- ----------------------------------------------------------------------------
-- SEED 6: UPCOMING FREE TIME SLOTS (Today + Next 14 Days using CURDATE())
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO time_slots (doctor_id, clinic_id, appointment_date, start_time, end_time, status)
SELECT
    d.doctor_id,
    d.clinic_id,
    CURDATE() + INTERVAL n.day_offset DAY,
    t.st,
    t.et,
    'Free'
FROM doctors d
CROSS JOIN (
    SELECT 0 AS day_offset UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
    UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14
) n
CROSS JOIN (
    SELECT '09:00:00' AS st, '09:30:00' AS et
    UNION ALL SELECT '09:30:00', '10:00:00'
    UNION ALL SELECT '10:00:00', '10:30:00'
    UNION ALL SELECT '11:00:00', '11:30:00'
    UNION ALL SELECT '14:00:00', '14:30:00'
    UNION ALL SELECT '16:00:00', '16:30:00'
) t;

-- ----------------------------------------------------------------------------
-- SEED 7: HEALTH_INFO TOPICS (6 Preventive Healthcare Articles)
-- ----------------------------------------------------------------------------
INSERT INTO health_info (info_id, title, category, content) VALUES
    (1, 'Vaccination schedule', 'Immunisation', 'Keep the immunisation card safe and visit your nearest health centre on the due date for BCG, OPV, DPT, and Measles vaccines.'),
    (2, 'Maternal care & nutrition', 'Women & Maternity', 'Attend regular antenatal check-ups during pregnancy, take iron and folic acid tablets as advised, and seek immediate care for severe headache or bleeding.'),
    (3, 'First aid for wounds and burns', 'First Aid', 'Clean minor cuts with clean running water, apply clean dressing, and visit a clinic immediately if bleeding does not stop or a burn is deep.'),
    (4, 'Child diarrhoea & ORS preparation', 'Child Care', 'Mix one packet of ORS in one litre of clean drinking water. Give small sips frequently and continue breastfeeding or soft food.'),
    (5, 'Preventing malaria and dengue', 'Disease Prevention', 'Empty stagnant water near homes every week, sleep under insecticide-treated bed nets, and get a blood test early if fever lasts over two days.'),
    (6, 'Blood pressure & diabetes screening', 'Chronic Care', 'Adults over 30 should check blood pressure and fasting blood sugar every six months at the primary health centre, even without symptoms.')
ON DUPLICATE KEY UPDATE
    category = VALUES(category),
    content = VALUES(content);

-- ----------------------------------------------------------------------------
-- SEED 8: SAMPLE PATIENT & PENDING APPOINTMENT (For Staff Demo Review)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO patients (patient_id, user_id, patient_name, mobile_number) VALUES
    (1, NULL, 'Basavaraj Gowda', '9845012345');

INSERT IGNORE INTO appointments (appointment_id, patient_id, user_id, clinic_id, doctor_id, slot_id, appointment_date, reason_for_visit, status)
SELECT
    1,
    1,
    NULL,
    s.clinic_id,
    s.doctor_id,
    s.slot_id,
    s.appointment_date,
    'Routine fever and general health check-up',
    'Pending'
FROM time_slots s
WHERE s.doctor_id = 1 AND s.appointment_date = (CURDATE() + INTERVAL 1 DAY) AND s.start_time = '09:00:00'
LIMIT 1;

UPDATE time_slots s
JOIN appointments a ON a.slot_id = s.slot_id
SET s.status = 'Booked'
WHERE a.appointment_id = 1 AND a.status IN ('Pending', 'Approved');
