/**
 * WaitEase — Seed Development Users & Demo Accounts
 * Clearly marks demo accounts with verifiable credentials.
 */

const { db } = require('./db');
const { hashPassword } = require('./auth');

function seedUsers() {
  const checkUser = db.prepare(`SELECT id FROM users WHERE email = ?`);
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, phone, password_hash, role, hospital_id, preferred_city, preferred_state)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertHealth = db.prepare(`
    INSERT OR REPLACE INTO health_profiles (user_id, known_conditions, allergies, medications, blood_group, emergency_contact_name, emergency_contact_phone)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  // 1. Admin Account
  if (!checkUser.get('admin@waitease.org')) {
    insertUser.run(
      'WaitEase Platform Administrator',
      'admin@waitease.org',
      '+91 90000 00001',
      hashPassword('admin123'),
      'admin',
      null,
      'New Delhi',
      'Delhi'
    );
  }

  // 2. Staff Account for Zydus Hospital Ahmedabad
  if (!checkUser.get('staff.zydus@waitease.org')) {
    insertUser.run(
      'Reception Officer (Zydus Hospital)',
      'staff.zydus@waitease.org',
      '+91 90000 00002',
      hashPassword('staff123'),
      'staff',
      'zydus-ahmedabad',
      'Ahmedabad',
      'Gujarat'
    );
  }

  // 3. Staff Account for Apollo Hospitals Ahmedabad
  if (!checkUser.get('staff.apollo@waitease.org')) {
    insertUser.run(
      'Reception Officer (Apollo Hospitals)',
      'staff.apollo@waitease.org',
      '+91 90000 00003',
      hashPassword('staff123'),
      'staff',
      'apollo-ahmedabad',
      'Ahmedabad',
      'Gujarat'
    );
  }

  // 4. Demo Patient Account: Rahul Sharma
  let patientUser = checkUser.get('rahul.sharma@example.com');
  if (!patientUser) {
    const result = insertUser.run(
      'Rahul Sharma',
      'rahul.sharma@example.com',
      '+91 98765 43210',
      hashPassword('patient123'),
      'patient',
      null,
      'Ahmedabad',
      'Gujarat'
    );
    patientUser = { id: Number(result.lastInsertRowid) };
  }

  // Populate optional health profile for demo patient
  insertHealth.run(
    patientUser.id,
    'Type 2 Diabetes Mellitus, Seasonal Allergic Rhinitis',
    'Penicillin, Dust Mites',
    'Metformin 500mg (Daily), Cetirizine 10mg (PRN)',
    'B+',
    'Pooja Sharma',
    '+91 98765 43219'
  );

  console.log('Demo users verified in database.');
}

module.exports = { seedUsers };

if (require.main === module) {
  seedUsers();
}
