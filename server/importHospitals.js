/**
 * WaitEase — Hospital Data Importer & Reusable Update Tool
 * Ingests, validates, deduplicates, and logs hospital records across Indian States & UTs.
 * Supports source attribution and admin corrections.
 */

const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./db');

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return parseFloat((R * c).toFixed(1));
}

/**
 * Import hospitals from a JSON array or file
 */
function importHospitalsDataset(filePathOrArray, changedBy = 'system_importer') {
  let records = [];
  if (typeof filePathOrArray === 'string') {
    const raw = fs.readFileSync(filePathOrArray, 'utf-8');
    records = JSON.parse(raw);
  } else if (Array.isArray(filePathOrArray)) {
    records = filePathOrArray;
  }

  const stats = {
    totalRead: records.length,
    inserted: 0,
    updated: 0,
    skipped: 0
  };

  const insertHospital = db.prepare(`
    INSERT INTO hospitals (
      id, name, state, city, area, address, pincode, lat, lng,
      phone, emergency_phone, email, hospital_type, is_onboarded,
      accreditations, bed_capacity, timings, image, image_caption,
      overview, facilities, consultation_modes, data_source, last_verified_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, CURRENT_TIMESTAMP
    )
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      state = excluded.state,
      city = excluded.city,
      area = excluded.area,
      address = excluded.address,
      pincode = excluded.pincode,
      lat = excluded.lat,
      lng = excluded.lng,
      phone = excluded.phone,
      emergency_phone = excluded.emergency_phone,
      email = excluded.email,
      hospital_type = excluded.hospital_type,
      is_onboarded = excluded.is_onboarded,
      accreditations = excluded.accreditations,
      bed_capacity = excluded.bed_capacity,
      timings = excluded.timings,
      image = excluded.image,
      image_caption = excluded.image_caption,
      overview = excluded.overview,
      facilities = excluded.facilities,
      consultation_modes = excluded.consultation_modes,
      data_source = excluded.data_source,
      last_verified_at = CURRENT_TIMESTAMP
  `);

  const insertDept = db.prepare(`
    INSERT OR REPLACE INTO departments (id, hospital_id, name, head_doctor, floor, avg_wait_range)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertDoctor = db.prepare(`
    INSERT OR REPLACE INTO doctors (
      id, hospital_id, department_id, name, specialty, qualification, experience,
      room, status, status_note, current_queue_token, people_ahead, estimated_wait,
      avatar, bio, slots
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?
    )
  `);

  const logUpdate = db.prepare(`
    INSERT INTO hospital_updates_log (hospital_id, action, changed_by, details)
    VALUES (?, ?, ?, ?)
  `);

  for (const h of records) {
    if (!h.id || !h.name || !h.state || !h.city || h.lat == null || h.lng == null) {
      stats.skipped++;
      continue;
    }

    const accreditationsJson = JSON.stringify(h.accreditations || []);
    const facilitiesJson = JSON.stringify(h.facilities || []);
    const modesJson = JSON.stringify(h.consultation_modes || []);

    const existing = db.prepare(`SELECT id FROM hospitals WHERE id = ?`).get(h.id);

    insertHospital.run(
      h.id,
      h.name,
      h.state,
      h.city,
      h.area || h.city,
      h.address || `${h.name}, ${h.city}, ${h.state}`,
      h.pincode || '',
      h.lat,
      h.lng,
      h.phone || 'Information unavailable',
      h.emergency_phone || 'Information unavailable',
      h.email || '',
      h.hospital_type || 'Private',
      h.is_onboarded ? 1 : 0,
      accreditationsJson,
      h.bed_capacity || 'Information unavailable',
      h.timings || 'Information unavailable',
      h.image || 'assets/hospitals/hospital-interior.jpg',
      h.image_caption || 'Illustrative facility image',
      h.overview || `${h.name} is a healthcare institution serving ${h.city}, ${h.state}.`,
      facilitiesJson,
      modesJson,
      h.data_source || 'Verified Public Registry'
    );

    if (existing) {
      stats.updated++;
      logUpdate.run(h.id, 'update', changedBy, 'Record refreshed with latest verified dataset');
    } else {
      stats.inserted++;
      logUpdate.run(h.id, 'import', changedBy, 'Initial verified import');
    }

    // Import Departments if present
    if (Array.isArray(h.departments)) {
      for (const d of h.departments) {
        insertDept.run(
          d.id || `${h.id}-${d.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          h.id,
          d.name,
          d.head || '',
          d.floor || 'Floor 1',
          d.waitRange || '15–30 min'
        );
      }
    }

    // Import Doctors if present
    if (Array.isArray(h.doctors)) {
      for (const doc of h.doctors) {
        insertDoctor.run(
          doc.id,
          h.id,
          doc.department_id || null,
          doc.name,
          doc.specialty,
          doc.qualification || 'MBBS, MD',
          doc.experience || '10+ years',
          doc.room || 'Room 101',
          doc.status || 'Available',
          doc.status_note || '',
          doc.currentQueueToken || 'None',
          doc.peopleAhead || 0,
          doc.estimatedWait || '15–25 min',
          doc.avatar || 'assets/doctors/doc-male-1.jpg',
          doc.bio || '',
          JSON.stringify(doc.slots || ["09:30 AM", "11:00 AM", "02:30 PM", "04:00 PM"])
        );
      }
    }
  }

  return stats;
}

/**
 * Report geographical coverage by state & city
 */
function getCoverageReport() {
  const stateSummary = db.prepare(`
    SELECT state, COUNT(*) as count,
           SUM(CASE WHEN is_onboarded = 1 THEN 1 ELSE 0 END) as onboarded_count,
           GROUP_CONCAT(DISTINCT city) as cities
    FROM hospitals
    GROUP BY state
    ORDER BY count DESC
  `).all();

  const totalHospitals = db.prepare(`SELECT COUNT(*) as count FROM hospitals`).get().count;
  const totalOnboarded = db.prepare(`SELECT COUNT(*) as count FROM hospitals WHERE is_onboarded = 1`).get().count;
  const totalStates = db.prepare(`SELECT COUNT(DISTINCT state) as count FROM hospitals`).get().count;
  const totalCities = db.prepare(`SELECT COUNT(DISTINCT city) as count FROM hospitals`).get().count;

  return {
    totalHospitals,
    totalOnboarded,
    totalStates,
    totalCities,
    total_hospitals: totalHospitals,
    total_onboarded: totalOnboarded,
    states_count: totalStates,
    cities_count: totalCities,
    onboarded_count: totalOnboarded,
    directory_only_count: totalHospitals - totalOnboarded,
    states: stateSummary
  };
}

module.exports = {
  importHospitalsDataset,
  importHospitals: importHospitalsDataset,
  getCoverageReport,
  calculateDistanceKm
};

// If run from command line directly: node server/importHospitals.js
if (require.main === module) {
  const seedFile = path.join(__dirname, '..', 'data', 'hospitals_seed.json');
  if (fs.existsSync(seedFile)) {
    console.log(`Importing hospital seed dataset from ${seedFile}...`);
    const res = importHospitalsDataset(seedFile, 'cli_seed');
    console.log('Import results:', res);
    console.log('Coverage summary:', getCoverageReport());
  } else {
    console.log(`Seed file not found at ${seedFile}`);
  }
}
