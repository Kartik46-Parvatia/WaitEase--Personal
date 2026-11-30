/**
 * WaitEase — SQLite Database Layer & Schema Migrations
 * Uses Node.js 24 native built-in node:sqlite with WAL mode and foreign key constraints.
 */

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

// Ensure data directory exists
const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.DATABASE_PATH || path.join(DATA_DIR, 'waitease.db');
const db = new DatabaseSync(DB_PATH);

// Enable WAL mode for high concurrency & Foreign Keys
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

/**
 * Run Schema Migrations
 */
function initSchema() {
  db.exec(`
    -- 1. Users Table
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'patient', -- 'patient', 'staff', 'admin'
      hospital_id TEXT DEFAULT NULL,       -- for staff role: bound to hospitals(id)
      preferred_lat REAL DEFAULT NULL,
      preferred_lng REAL DEFAULT NULL,
      preferred_city TEXT DEFAULT NULL,
      preferred_state TEXT DEFAULT NULL,
      preferred_pincode TEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 2. Sensitive Health Profiles (Restricted access, separated from auth & logs)
    CREATE TABLE IF NOT EXISTS health_profiles (
      user_id INTEGER PRIMARY KEY,
      known_conditions TEXT DEFAULT '',
      allergies TEXT DEFAULT '',
      medications TEXT DEFAULT '',
      blood_group TEXT DEFAULT '',
      emergency_contact_name TEXT DEFAULT '',
      emergency_contact_phone TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 3. Sessions (HttpOnly Cookie / Bearer Auth Tokens)
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL, -- Unix ms
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 4. Password Reset Tokens
    CREATE TABLE IF NOT EXISTS password_resets (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 5. Hospitals Directory & Onboarded Facilities (Covering all India)
    CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      state TEXT NOT NULL,
      city TEXT NOT NULL,
      area TEXT NOT NULL,
      address TEXT NOT NULL,
      pincode TEXT DEFAULT '',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      phone TEXT NOT NULL,
      emergency_phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      hospital_type TEXT DEFAULT 'Private', -- 'Government', 'Private', 'Autonomous Apex', 'Charitable / Trust', 'Municipal'
      is_onboarded INTEGER NOT NULL DEFAULT 0, -- 0: Directory only, 1: Onboarded on WaitEase with active consultation/queue
      accreditations TEXT DEFAULT '[]',     -- JSON array
      bed_capacity TEXT DEFAULT 'Information unavailable',
      timings TEXT DEFAULT 'Information unavailable',
      image TEXT DEFAULT 'assets/hospitals/hospital-interior.jpg',
      image_caption TEXT DEFAULT 'Illustrative facility image',
      overview TEXT DEFAULT '',
      facilities TEXT DEFAULT '[]',          -- JSON array of { name, verified, icon }
      consultation_modes TEXT DEFAULT '[]',  -- JSON array of { id, name, fee, badge }
      data_source TEXT DEFAULT 'Verified Registry',
      last_verified_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 6. Clinical Departments
    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      name TEXT NOT NULL,
      head_doctor TEXT DEFAULT '',
      floor TEXT DEFAULT '',
      avg_wait_range TEXT DEFAULT '15–30 min',
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE
    );

    -- 7. Clinicians & Doctors
    CREATE TABLE IF NOT EXISTS doctors (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      department_id TEXT DEFAULT NULL,
      name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      qualification TEXT NOT NULL,
      experience TEXT NOT NULL,
      room TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Available', -- 'Available', 'In consultation', 'On break', 'Unavailable'
      status_note TEXT DEFAULT '',
      status_updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      current_queue_token TEXT DEFAULT 'None',
      people_ahead INTEGER DEFAULT 0,
      estimated_wait TEXT DEFAULT '15–25 min',
      avatar TEXT DEFAULT 'assets/doctors/doc-male-1.jpg',
      bio TEXT DEFAULT '',
      slots TEXT DEFAULT '[]', -- JSON array of slots
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE
    );

    -- 8. Consultations & Queue Bookings
    CREATE TABLE IF NOT EXISTS consultations (
      id TEXT PRIMARY KEY,
      patient_id INTEGER NOT NULL,
      hospital_id TEXT NOT NULL,
      department_id TEXT DEFAULT NULL,
      doctor_id TEXT DEFAULT NULL,
      patient_name TEXT NOT NULL,
      patient_phone TEXT NOT NULL,
      patient_age INTEGER DEFAULT 34,
      patient_gender TEXT DEFAULT 'M',
      slot_date TEXT NOT NULL,
      slot_time TEXT NOT NULL,
      consultation_type TEXT NOT NULL DEFAULT 'In-Person OPD Consultation',
      consultation_fee TEXT DEFAULT '₹500',
      symptoms TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Requested', -- 'Requested', 'Confirmed', 'CheckedIn', 'InConsultation', 'Rescheduled', 'Cancelled', 'Completed'
      queue_token TEXT DEFAULT NULL,           -- e.g. 'A-24'
      token_number INTEGER DEFAULT NULL,       -- Sequential integer for queue ordering
      stage TEXT DEFAULT 'Booked',             -- 'Booked', 'Checked In', 'Vitals Recorded', 'Waiting in Line', 'In Consultation', 'Diagnostic Tests', 'Completed'
      vitals_summary TEXT DEFAULT '',
      delay_reason TEXT DEFAULT '',
      stepped_out INTEGER DEFAULT 0,
      step_out_hold_min INTEGER DEFAULT 20,
      step_out_return_by TEXT DEFAULT NULL,
      step_out_started_at INTEGER DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE
    );

    -- 9. In-App Notifications
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      consultation_id TEXT DEFAULT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info', -- 'success', 'warning', 'info', 'alert'
      read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 10. Queue & Audit Events (For staff analytics without exposing health records)
    CREATE TABLE IF NOT EXISTS queue_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hospital_id TEXT NOT NULL,
      doctor_id TEXT DEFAULT NULL,
      consultation_id TEXT NOT NULL,
      event_type TEXT NOT NULL, -- 'requested', 'confirmed', 'checked_in', 'vitals_done', 'in_consultation', 'completed', 'cancelled', 'step_out', 'rejoined', 'delayed'
      wait_duration_min INTEGER DEFAULT 0,
      consultation_duration_min INTEGER DEFAULT 0,
      hour_of_day INTEGER DEFAULT 10,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 11. Hospital Directory Update Audit Log
    CREATE TABLE IF NOT EXISTS hospital_updates_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hospital_id TEXT NOT NULL,
      action TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      details TEXT DEFAULT '',
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 12. Caregiver Shares (Feature 2)
    CREATE TABLE IF NOT EXISTS caregiver_shares (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL,
      patient_id INTEGER NOT NULL,
      caregiver_name TEXT DEFAULT '',
      caregiver_phone TEXT DEFAULT '',
      access_token TEXT UNIQUE NOT NULL,
      whatsapp_opt_in INTEGER DEFAULT 0,
      whatsapp_status TEXT DEFAULT 'delivered',
      last_event_notified TEXT DEFAULT '',
      expires_at INTEGER NOT NULL,
      revoked INTEGER DEFAULT 0,
      revoked_at DATETIME DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 13. WhatsApp Notifications Log (Feature 2)
    CREATE TABLE IF NOT EXISTS whatsapp_messages_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_phone TEXT NOT NULL,
      consultation_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      idempotency_key TEXT UNIQUE NOT NULL,
      message_body TEXT NOT NULL,
      provider TEXT DEFAULT 'whatsapp_business_sandbox',
      status TEXT DEFAULT 'delivered',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 14. ABDM Scan & Queue Logs (Feature 5)
    CREATE TABLE IF NOT EXISTS abdm_scan_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hospital_id TEXT NOT NULL,
      abha_address TEXT NOT NULL,
      abha_number TEXT DEFAULT '',
      patient_name TEXT NOT NULL,
      gender TEXT NOT NULL,
      year_of_birth INTEGER NOT NULL,
      mobile TEXT NOT NULL,
      consultation_id TEXT NOT NULL,
      queue_token TEXT NOT NULL,
      scan_idempotency_key TEXT UNIQUE NOT NULL,
      matched_existing INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Indexes for high-speed lookup
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);
    CREATE INDEX IF NOT EXISTS idx_hospitals_state_city ON hospitals(state, city);
    CREATE INDEX IF NOT EXISTS idx_consultations_patient ON consultations(patient_id);
    CREATE INDEX IF NOT EXISTS idx_consultations_hosp_doc ON consultations(hospital_id, doctor_id, slot_date, slot_time);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
    CREATE INDEX IF NOT EXISTS idx_caregiver_token ON caregiver_shares(access_token);
    CREATE INDEX IF NOT EXISTS idx_abdm_idempotency ON abdm_scan_logs(scan_idempotency_key);
  `);

  // Run dynamic column additions for existing installations
  ensureColumn('users', 'preferred_language', "TEXT DEFAULT 'en'");
  ensureColumn('hospitals', 'triage_buffer_min', "INTEGER DEFAULT 20");
  ensureColumn('hospitals', 'campus_zones', "TEXT DEFAULT '[{\"id\":\"cafeteria\",\"name\":\"Cafeteria / Food Court\",\"walk_min\":5},{\"id\":\"pharmacy\",\"name\":\"Ground Floor Pharmacy\",\"walk_min\":3},{\"id\":\"parking\",\"name\":\"Main Parking Area\",\"walk_min\":7},{\"id\":\"radiology\",\"name\":\"1st Floor Diagnostic Wing\",\"walk_min\":4}]'");
  ensureColumn('hospitals', 'abdm_facility_id', "TEXT DEFAULT 'IN240001'");
  ensureColumn('hospitals', 'abdm_counter_id', "TEXT DEFAULT 'COUNTER-01'");
  ensureColumn('departments', 'triage_buffer_min', "INTEGER DEFAULT 20");
  ensureColumn('consultations', 'patient_travel_time_min', "INTEGER DEFAULT NULL");
  ensureColumn('consultations', 'patient_departure_lat', "REAL DEFAULT NULL");
  ensureColumn('consultations', 'patient_departure_lng', "REAL DEFAULT NULL");
  ensureColumn('consultations', 'patient_departure_address', "TEXT DEFAULT NULL");
  ensureColumn('consultations', 'recommended_departure_time', "TEXT DEFAULT NULL");
  ensureColumn('consultations', 'departure_timing_basis', "TEXT DEFAULT NULL");
  ensureColumn('consultations', 'departure_alert_sent', "INTEGER DEFAULT 0");
  ensureColumn('consultations', 'selected_campus_zone', "TEXT DEFAULT NULL");
  ensureColumn('consultations', 'walk_back_min', "INTEGER DEFAULT 0");
  ensureColumn('consultations', 'dynamic_safe_window_min', "INTEGER DEFAULT 20");
  ensureColumn('consultations', 'safe_window_status', "TEXT DEFAULT 'normal'");
  ensureColumn('consultations', 'abdm_abha_address', "TEXT DEFAULT NULL");
  ensureColumn('consultations', 'abdm_scan_id', "INTEGER DEFAULT NULL");
}

function ensureColumn(table, column, definition) {
  try {
    const info = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!info.some(c => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  } catch (e) {
    console.warn(`Could not add column ${column} to ${table}:`, e.message);
  }
}

initSchema();

module.exports = {
  db,
  initSchema
};
