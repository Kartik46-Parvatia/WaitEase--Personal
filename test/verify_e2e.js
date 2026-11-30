/**
 * WaitEase — End-to-End Verification Test Suite
 * Tests all core backend and database operations:
 * 1. 36 States & UTs Hospital Database Coverage & Importer Idempotency
 * 2. Scrypt Authentication, Password Hashing & RBAC
 * 3. Confidential Health Profile Isolation & CRUD
 * 4. Geolocation & Haversine Distance Search
 * 5. Consultation Lifecycle & Anti-Double-Booking Protection
 * 6. Live Queue Check-In, Token Allocation & Step-Out Timers
 * 7. Staff Clinic Status Controls & Privacy-Preserving Analytics
 * 8. Admin Onboarding Management & Audit Logging
 */

const http = require('node:http');
const { db } = require('../server/db');
const { server, PORT } = require('../server/server');
const { getCoverageReport, importHospitals } = require('../server/importHospitals');

let BASE_URL = `http://127.0.0.1:${PORT}`;

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };

  const fetchOptions = {
    method: options.method || 'GET',
    headers
  };
  if (options.body) {
    fetchOptions.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }

  const res = await fetch(url, fetchOptions);
  let data = {};
  try {
    data = await res.json();
  } catch (e) {}

  return { status: res.status, ok: res.ok, headers: res.headers, data };
}

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ Assertion Failed: ${message}`);
    process.exit(1);
  } else {
    console.log(`  ✓ ${message}`);
  }
}

async function runTestSuite() {
  console.log('===============================================================');
  console.log('       WaitEase E2E Test Suite — Full-Stack Verification        ');
  console.log('===============================================================\n');

  // Start HTTP Server
  await new Promise(resolve => server.listen(PORT, resolve));
  console.log(`Server listening on port ${PORT}\n`);

  try {
    // -------------------------------------------------------------
    // TEST 1: Database Coverage across all 36 States & UTs
    // -------------------------------------------------------------
    console.log('▶ TEST 1: All-India Hospital Coverage Verification');
    const coverage = getCoverageReport();
    assert(coverage.total_hospitals >= 45, `Total hospitals in DB: ${coverage.total_hospitals} (>= 45)`);
    assert(coverage.states_count === 36, `All 36 States & UTs covered: ${coverage.states_count} states`);
    assert(coverage.onboarded_count >= 8, `Onboarded facilities: ${coverage.onboarded_count}`);
    assert(coverage.directory_only_count >= 10, `Directory-only listings: ${coverage.directory_only_count}`);

    // Verify Importer Idempotency
    const seedPath = require('node:path').join(__dirname, '..', 'data', 'hospitals_seed.json');
    const reimportResult = importHospitals(seedPath, 'e2e_test');
    assert(reimportResult.inserted === 0, `Repeatable import inserted 0 duplicates (deduplicated cleanly)`);

    // -------------------------------------------------------------
    // TEST 2: Patient Registration & Scrypt Authentication
    // -------------------------------------------------------------
    console.log('\n▶ TEST 2: Patient Registration & Authentication');
    const testEmail = `priyanshu.${Date.now()}@corporate-domain.co.in`;
    const testPhone = `9825${Math.floor(100000 + Math.random() * 900000)}`;

    const regRes = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Priyanshu Mehta',
        email: testEmail,
        phone: testPhone,
        password: 'securePassword123!',
        preferred_state: 'Gujarat',
        preferred_city: 'Ahmedabad'
      }
    });

    assert(regRes.status === 201, `Registration returned HTTP 201`);
    assert(regRes.data.user && regRes.data.user.email === testEmail, `User email preserved in profile`);
    assert(regRes.data.session_token, `Session token returned on registration`);
    const patientToken = regRes.data.session_token;
    const patientHeaders = { 'Authorization': `Bearer ${patientToken}` };

    // Login with Phone + Password
    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: {
        contact: testPhone,
        password: 'securePassword123!'
      }
    });
    assert(loginRes.status === 200, `Login with phone number successful`);
    assert(loginRes.data.user.role === 'patient', `Role identified as patient`);

    // -------------------------------------------------------------
    // TEST 3: Confidential Health Profile Isolation & CRUD
    // -------------------------------------------------------------
    console.log('\n▶ TEST 3: Confidential Health Profile Isolation & CRUD');
    const hpSaveRes = await request('/api/user/health-profile', {
      method: 'PUT',
      headers: patientHeaders,
      body: {
        known_conditions: 'Mild Asthma',
        allergies: 'Penicillin, Peanuts',
        medications: 'Salbutamol Inhaler PRN',
        blood_group: 'B+',
        emergency_contact_name: 'Anjali Mehta',
        emergency_contact_phone: '+91 9825001122',
        notes: 'Needs wheelchair assistance if walking long corridors'
      }
    });
    assert(hpSaveRes.status === 200, `Health profile saved`);

    const hpGetRes = await request('/api/user/health-profile', {
      method: 'GET',
      headers: patientHeaders
    });
    assert(hpGetRes.data.health_profile.allergies === 'Penicillin, Peanuts', `Confidential allergies retrieved`);
    assert(hpGetRes.data.health_profile.blood_group === 'B+', `Blood group matches`);

    // Verify health profile is isolated and not in users table
    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(testEmail);
    assert(userRow.allergies === undefined, `Sensitive health info strictly excluded from users table`);

    // -------------------------------------------------------------
    // TEST 4: Geolocation Search & Haversine Distance Calculation
    // -------------------------------------------------------------
    console.log('\n▶ TEST 4: Geolocation Search & Haversine Distance');
    // Ahmedabad coordinates: 23.05, 72.53
    const geoRes = await request('/api/hospitals?lat=23.0528&lng=72.5312&sort=distance');
    assert(geoRes.status === 200, `Hospitals query returned 200`);
    const nearestHosp = geoRes.data.hospitals[0];
    assert(nearestHosp.distance_km !== null, `Haversine distance computed: ${nearestHosp.distance_km} km`);
    assert(nearestHosp.directions_url.includes('google.com/maps'), `Google Maps directions link generated`);

    // Query national hospital in Mumbai
    const mumbaiRes = await request('/api/hospitals?city=Mumbai');
    assert(mumbaiRes.data.hospitals.length >= 1, `Found ${mumbaiRes.data.hospitals.length} hospitals in Mumbai`);

    // -------------------------------------------------------------
    // TEST 5: Consultation Booking & Anti-Double-Booking Protection
    // -------------------------------------------------------------
    console.log('\n▶ TEST 5: Consultation Booking & Anti-Double-Booking');
    const slotDate = `2026-12-${Math.floor(Math.random() * 20 + 1).toString().padStart(2, '0')}`;
    const slotTime = `${Math.floor(Math.random() * 10 + 1)}:${Math.floor(Math.random() * 50 + 10)} AM`;
    const docId = 'doc-zydus-1';

    const consultRes = await request('/api/consultations', {
      method: 'POST',
      headers: patientHeaders,
      body: {
        hospital_id: 'zydus-ahmedabad',
        department_id: 'dept-zydus-cardio',
        doctor_id: docId,
        slot_date: slotDate,
        slot_time: slotTime,
        consultation_type: 'In-Person OPD Consultation',
        symptoms: 'Persistent dry cough and wheezing',
        patient_name: 'Priyanshu Mehta',
        patient_phone: testPhone,
        patient_age: 32,
        patient_gender: 'M'
      }
    });

    assert(consultRes.status === 201, `Consultation created (HTTP 201)`);
    const visitId = consultRes.data.consultation.id;
    assert(visitId.startsWith('vis_'), `Visit ID allocated: ${visitId}`);

    // Check-in to confirm the slot
    const checkInRes = await request(`/api/consultations/${visitId}/check-in`, {
      method: 'POST',
      headers: patientHeaders
    });
    assert(checkInRes.status === 200, `Patient checked in successfully`);
    assert(checkInRes.data.queue_token, `Queue token generated: ${checkInRes.data.queue_token}`);

    // Attempt double booking on the SAME doctor, SAME date, and SAME slot
    const duplicateRes = await request('/api/consultations', {
      method: 'POST',
      headers: patientHeaders,
      body: {
        hospital_id: 'zydus-ahmedabad',
        doctor_id: docId,
        slot_date: slotDate,
        slot_time: slotTime,
        patient_name: 'Another Patient',
        patient_phone: '9999999999'
      }
    });

    assert(duplicateRes.status === 409, `Anti-double-booking triggered (HTTP 409 Conflict)`);
    assert(duplicateRes.data.error.includes('already been booked'), `Helpful double-booking conflict error returned`);

    // -------------------------------------------------------------
    // TEST 6: Step-Out Hold Timers & Queue Progression
    // -------------------------------------------------------------
    console.log('\n▶ TEST 6: Step-Out Hold Timers & Queue Rejoin');
    const stepOutRes = await request(`/api/consultations/${visitId}/step-out`, {
      method: 'POST',
      headers: patientHeaders,
      body: { hold_minutes: 20 }
    });
    assert(stepOutRes.status === 200, `Step-out hold recorded`);
    assert(stepOutRes.data.stepped_out === 1, `Patient state set to stepped out`);
    assert(stepOutRes.data.step_out_return_by, `Return-by time calculated: ${stepOutRes.data.step_out_return_by}`);

    // Rejoin Queue
    const rejoinRes = await request(`/api/consultations/${visitId}/rejoin`, {
      method: 'POST',
      headers: patientHeaders
    });
    assert(rejoinRes.status === 200, `Rejoined queue`);
    assert(rejoinRes.data.stepped_out === 0, `Stepped out flag cleared`);

    // Verify Notification History
    const notifRes = await request('/api/notifications', {
      headers: patientHeaders
    });
    assert(notifRes.status === 200, `Notifications fetched`);
    assert(notifRes.data.notifications.length >= 2, `Notifications generated for booking, check-in, and step-out`);

    // -------------------------------------------------------------
    // TEST 7: Staff Management & Delay Broadcast
    // -------------------------------------------------------------
    console.log('\n▶ TEST 7: Staff Reception Management & Delay Broadcast');
    const staffLogin = await request('/api/auth/login', {
      method: 'POST',
      body: {
        contact: 'staff.zydus@waitease.org',
        password: 'staff123'
      }
    });
    assert(staffLogin.status === 200, `Staff login successful`);
    const staffHeaders = { 'Authorization': `Bearer ${staffLogin.data.session_token}` };

    // Update Doctor Status
    const docStatusRes = await request(`/api/staff/doctors/${docId}/status`, {
      method: 'PATCH',
      headers: staffHeaders,
      body: { status: 'In consultation', status_note: 'Reviewing ECG' }
    });
    assert(docStatusRes.status === 200, `Staff updated doctor status to 'In consultation'`);

    // Broadcast Delay Notice
    const delayRes = await request('/api/staff/broadcast-delay', {
      method: 'POST',
      headers: staffHeaders,
      body: {
        doctor_id: docId,
        delay_minutes: 20,
        reason: 'Emergency acute trauma case prioritized'
      }
    });
    assert(delayRes.status === 200, `Delay broadcast sent`);
    assert(delayRes.data.notified_count >= 1, `Waiting patient notified of delay`);

    // Verify Staff Analytics (no health information exposed)
    const analyticsRes = await request('/api/staff/analytics', {
      headers: staffHeaders
    });
    assert(analyticsRes.status === 200, `Staff analytics fetched`);
    assert(analyticsRes.data.metrics.total_visits >= 1, `Total visits reported in metrics`);
    assert(analyticsRes.data.metrics.allergies === undefined, `Patient health info strictly excluded from analytics`);

    // -------------------------------------------------------------
    // TEST 8: Admin Controls & Onboarding Toggle
    // -------------------------------------------------------------
    console.log('\n▶ TEST 8: Platform Admin Controls');
    const adminLogin = await request('/api/auth/login', {
      method: 'POST',
      body: {
        contact: 'admin@waitease.org',
        password: 'admin123'
      }
    });
    assert(adminLogin.status === 200, `Admin authenticated`);
    const adminHeaders = { 'Authorization': `Bearer ${adminLogin.data.session_token}` };

    // Toggle onboarding
    const toggleRes = await request('/api/admin/hospitals/apollo-ahmedabad/onboard', {
      method: 'PATCH',
      headers: adminHeaders,
      body: { is_onboarded: 0 }
    });
    assert(toggleRes.status === 200, `Admin toggled Apollo Hospital onboarding to 0`);

    const toggleBack = await request('/api/admin/hospitals/apollo-ahmedabad/onboard', {
      method: 'PATCH',
      headers: adminHeaders,
      body: { is_onboarded: 1 }
    });
    assert(toggleBack.status === 200, `Admin restored Apollo Hospital onboarding to 1`);

    // -------------------------------------------------------------
    // TEST 9: City Selection Switching & Hospital Directory Regression
    // -------------------------------------------------------------
    console.log('\n▶ TEST 9: City Selection Switching & Directory Precision');
    
    // 1. Select Ahmedabad
    const ahmedabadRes1 = await request('/api/hospitals?city=Ahmedabad');
    assert(ahmedabadRes1.status === 200, `Ahmedabad query HTTP 200`);
    assert(ahmedabadRes1.data.hospitals.length === 8, `Ahmedabad returned exactly 8 hospitals (found: ${ahmedabadRes1.data.hospitals.length})`);
    assert(ahmedabadRes1.data.hospitals.every(h => h.city === 'Ahmedabad'), `Every hospital in result belongs strictly to Ahmedabad`);

    // 2. Switch to Mumbai
    const mumbaiRes1 = await request('/api/hospitals?city=Mumbai');
    assert(mumbaiRes1.status === 200, `Mumbai query HTTP 200`);
    assert(mumbaiRes1.data.hospitals.length === 2, `Mumbai returned exactly 2 hospitals (found: ${mumbaiRes1.data.hospitals.length})`);
    assert(mumbaiRes1.data.hospitals.every(h => h.city === 'Mumbai'), `Every hospital in result belongs strictly to Mumbai`);

    // 3. Switch to New Delhi
    const delhiRes = await request('/api/hospitals?city=New Delhi');
    assert(delhiRes.status === 200, `New Delhi query HTTP 200`);
    assert(delhiRes.data.hospitals.length === 2, `New Delhi returned exactly 2 hospitals (found: ${delhiRes.data.hospitals.length})`);
    assert(delhiRes.data.hospitals.every(h => h.city === 'New Delhi'), `Every hospital in result belongs strictly to New Delhi`);

    // 4. Switch back to Ahmedabad
    const ahmedabadRes2 = await request('/api/hospitals?city=Ahmedabad');
    assert(ahmedabadRes2.status === 200, `Switch back to Ahmedabad HTTP 200`);
    assert(ahmedabadRes2.data.hospitals.length === 8, `Ahmedabad returned exactly 8 hospitals on switchback`);
    assert(ahmedabadRes2.data.hospitals.every(h => h.city === 'Ahmedabad'), `All switchback hospitals belong to Ahmedabad`);

    // 5. Test city without records (e.g. Surat)
    const suratRes = await request('/api/hospitals?city=Surat');
    assert(suratRes.status === 200, `Surat query HTTP 200`);
    assert(suratRes.data.hospitals.length === 0, `Surat cleanly returns 0 records (coverage honesty)`);

    // 6. Test another city without records (e.g. Pune)
    const puneRes = await request('/api/hospitals?city=Pune');
    assert(puneRes.status === 200, `Pune query HTTP 200`);
    assert(puneRes.data.hospitals.length === 0, `Pune cleanly returns 0 records`);

    // 7. Compound city name matching (Vijayawada -> 'Guntur / Vijayawada')
    const vijayawadaRes = await request('/api/hospitals?city=Vijayawada');
    assert(vijayawadaRes.status === 200, `Vijayawada query HTTP 200`);
    assert(vijayawadaRes.data.hospitals.length === 1, `Compound city matched: ${vijayawadaRes.data.hospitals[0]?.name}`);

    // 8. Stale state resilience (city=Mumbai with stale state=Gujarat)
    const staleStateRes = await request('/api/hospitals?city=Mumbai&state=Gujarat');
    assert(staleStateRes.status === 200, `Stale state query HTTP 200`);
    assert(staleStateRes.data.hospitals.length === 2, `Stale state correctly ignored: found ${staleStateRes.data.hospitals.length} Mumbai hospitals`);
    assert(staleStateRes.data.hospitals.every(h => h.city === 'Mumbai'), `All results belong to selected city Mumbai`);

    // 9. Search and specialty filtering applied strictly within selected city
    const zydusInAhd = await request('/api/hospitals?city=Ahmedabad&q=Zydus');
    assert(zydusInAhd.data.hospitals.length === 1, `Search 'Zydus' in Ahmedabad returned 1 hospital`);
    assert(zydusInAhd.data.hospitals[0].name.includes('Zydus'), `Found Zydus Hospital in Ahmedabad`);

    const tataInAhd = await request('/api/hospitals?city=Ahmedabad&q=Tata');
    assert(tataInAhd.data.hospitals.length === 0, `Search 'Tata' (Mumbai hospital) in Ahmedabad returned 0 results`);

    const tataInMumbai = await request('/api/hospitals?city=Mumbai&q=Tata');
    assert(tataInMumbai.data.hospitals.length === 1, `Search 'Tata' in Mumbai returned Tata Memorial Hospital`);

    // 10. Rapid parallel requests (race condition verification)
    const [fastAhd, fastMumbai, fastDelhi] = await Promise.all([
      request('/api/hospitals?city=Ahmedabad'),
      request('/api/hospitals?city=Mumbai'),
      request('/api/hospitals?city=New Delhi')
    ]);
    assert(fastAhd.data.hospitals.length === 8, `Concurrent Ahmedabad returned 8 hospitals`);
    assert(fastMumbai.data.hospitals.length === 2, `Concurrent Mumbai returned 2 hospitals`);
    assert(fastDelhi.data.hospitals.length === 2, `Concurrent New Delhi returned 2 hospitals`);

    // -------------------------------------------------------------
    // TEST 10: Feature 1 — “Leave Now” Departure Planner & Triage Buffer
    // -------------------------------------------------------------
    console.log('\n▶ TEST 10: Feature 1 — Departure Planner & Triage Buffer');
    const depPlanInit = await request(`/api/consultations/${visitId}/departure-plan`, {
      headers: patientHeaders
    });
    assert(depPlanInit.status === 200, `Departure plan retrieved (HTTP 200)`);
    assert(depPlanInit.data.departure_plan.consultation_id === visitId, `Plan corresponds to consultation ${visitId}`);
    assert(typeof depPlanInit.data.departure_plan.triage_buffer_min === 'number', `Intake triage buffer included: ${depPlanInit.data.departure_plan.triage_buffer_min} mins`);

    // Save customized departure assumptions (25 min travel from Satellite area)
    const saveDepRes = await request(`/api/consultations/${visitId}/departure-plan`, {
      method: 'POST',
      headers: patientHeaders,
      body: {
        custom_travel_min: 25,
        departure_lat: 23.0304,
        departure_lng: 72.5178,
        departure_address: 'Satellite, Ahmedabad'
      }
    });
    assert(saveDepRes.status === 200, `Saved customized departure inputs`);
    assert(saveDepRes.data.departure_plan.travel_time_min === 25, `Stored travel time of 25 min`);
    assert(saveDepRes.data.departure_plan.recommended_departure_time, `Calculated departure time: ${saveDepRes.data.departure_plan.recommended_departure_time}`);

    // Staff updates department triage buffer
    const bufferUpdateRes = await request(`/api/staff/departments/dept-zydus-cardio/triage-buffer`, {
      method: 'PATCH',
      headers: staffHeaders,
      body: { triage_buffer_min: 20 }
    });
    assert(bufferUpdateRes.status === 200, `Staff updated department triage buffer to 20m`);
    assert(bufferUpdateRes.data.triage_buffer_min === 20, `Triage buffer confirmed at 20 min`);

    // Re-verify departure plan reflects updated buffer and clinical delay offset
    const depPlanUpdated = await request(`/api/consultations/${visitId}/departure-plan`, {
      headers: patientHeaders
    });
    assert(depPlanUpdated.data.departure_plan.triage_buffer_min === 20, `Updated triage buffer reflected in patient departure plan`);
    assert(depPlanUpdated.data.departure_plan.delay_adjustment_min >= 0, `Clinical delay offset accounted for in timing basis`);

    // -------------------------------------------------------------
    // TEST 11: Feature 2 — Caregiver Companion Link & WhatsApp Queue Mirror
    // -------------------------------------------------------------
    console.log('\n▶ TEST 11: Feature 2 — Caregiver Companion Link & WhatsApp Updates');
    const createShareRes = await request(`/api/consultations/${visitId}/caregiver-share`, {
      method: 'POST',
      headers: patientHeaders,
      body: {
        caregiver_name: 'Anjali Mehta',
        caregiver_phone: '+919876543210',
        whatsapp_opt_in: true,
        duration_hours: 6
      }
    });
    assert(createShareRes.status === 201, `Caregiver companion link created`);
    assert(createShareRes.data.access_token, `Secure token generated: ${createShareRes.data.access_token}`);
    assert(createShareRes.data.companion_url.includes('companion.html?token='), `Companion URL formatted correctly`);
    const accessToken = createShareRes.data.access_token;
    const shareId = createShareRes.data.share_id;

    // Public access to companion view without authorization header
    const companionViewRes = await request(`/api/caregiver-shares/${accessToken}`);
    assert(companionViewRes.status === 200, `Companion view accessible publicly with valid token`);
    assert(companionViewRes.data.companion_view.queue_token, `Token displayed: ${companionViewRes.data.companion_view.queue_token}`);
    assert(companionViewRes.data.companion_view.hospital_name, `Hospital name displayed: ${companionViewRes.data.companion_view.hospital_name}`);
    // Strict privacy shield verification
    assert(companionViewRes.data.companion_view.symptoms === undefined, `Patient symptoms strictly omitted from companion view`);
    assert(companionViewRes.data.companion_view.diagnosis === undefined, `Medical diagnosis strictly omitted from companion view`);
    assert(companionViewRes.data.companion_view.confidential_records === undefined, `Confidential records strictly omitted`);

    // Caregiver revocation
    const revokeRes = await request(`/api/consultations/${visitId}/caregiver-share/${shareId}`, {
      method: 'DELETE',
      headers: patientHeaders
    });
    assert(revokeRes.status === 200, `Caregiver companion share revoked`);

    // Public access after revocation must be denied
    const postRevokeRes = await request(`/api/caregiver-shares/${accessToken}`);
    assert(postRevokeRes.status === 410, `Revoked companion view rejected (HTTP ${postRevokeRes.status})`);

    // -------------------------------------------------------------
    // TEST 12: Feature 3 — Dynamic Step-Out “Safe Window” & Velocity Alerts
    // -------------------------------------------------------------
    console.log('\n▶ TEST 12: Feature 3 — Dynamic Step-Out & Campus Velocity Alerts');
    const safeWindowRes = await request(`/api/consultations/${visitId}/safe-window`, {
      headers: patientHeaders
    });
    assert(safeWindowRes.status === 200, `Dynamic safe window calculated`);
    assert(typeof safeWindowRes.data.safe_window_min === 'number', `Safe window minutes: ${safeWindowRes.data.safe_window_min}m`);
    assert(['normal', 'warning_return_soon', 'urgent_return_now'].includes(safeWindowRes.data.safe_window_status), `Status categorized properly: ${safeWindowRes.data.safe_window_status}`);
    assert(Array.isArray(safeWindowRes.data.campus_zones), `Campus zones available with walk-back estimates`);

    // Dynamic step-out to hospital cafeteria (5 min walk back buffer)
    const stepOutCafeteria = await request(`/api/consultations/${visitId}/dynamic-step-out`, {
      method: 'POST',
      headers: patientHeaders,
      body: {
        campus_zone_id: 'Hospital Cafeteria (Ground Floor)',
        walk_min: 5
      }
    });
    assert(stepOutCafeteria.status === 200, `Dynamic step-out to cafeteria registered`);
    assert(stepOutCafeteria.data.campus_zone === 'Hospital Cafeteria (Ground Floor)', `Zone registered: ${stepOutCafeteria.data.campus_zone}`);
    assert(stepOutCafeteria.data.walk_back_min === 5, `Walk-back buffer set to 5m`);

    // -------------------------------------------------------------
    // TEST 13: Feature 5 — ABDM “Scan & Queue” Fast-Track Registration
    // -------------------------------------------------------------
    console.log('\n▶ TEST 13: Feature 5 — ABDM Fast-Track Scan & Queue Integration');
    const abdmQrRes = await request(`/api/abdm/facility-qr/zydus-ahmedabad`);
    assert(abdmQrRes.status === 200, `ABDM facility QR payload retrieved`);
    assert(abdmQrRes.data.abdm_facility.abdm_facility_id, `ABDM facility ID verified: ${abdmQrRes.data.abdm_facility.abdm_facility_id}`);
    assert(abdmQrRes.data.abdm_facility.standard.includes('ABDM'), `ABDM M2 standard QR protocol payload verified`);

    const scanKey = `scan_test_${Date.now()}`;
    const scanData = {
      hospital_id: 'zydus-ahmedabad',
      counter_id: 'OPD-COUNTER-01',
      department_id: 'dept-zydus-cardio',
      doctor_id: docId,
      abha_id: '91-1234-5678-9012',
      abha_address: 'priyanshu.mehta@abdm',
      patient_name: 'Priyanshu Mehta',
      gender: 'M',
      year_of_birth: 1994,
      mobile: testPhone,
      scan_idempotency_key: scanKey
    };

    const firstScan = await request('/api/abdm/scan-and-queue', {
      method: 'POST',
      headers: patientHeaders,
      body: scanData
    });
    assert(firstScan.status === 200 || firstScan.status === 201, `ABDM Scan & Queue processed`);
    assert(firstScan.data.queue_token, `Token generated via ABDM profile: ${firstScan.data.queue_token}`);
    assert(firstScan.data.idempotent_replay === undefined || firstScan.data.idempotent_replay === false, `Flagged as fresh scan`);
    const abdmConsultId = firstScan.data.consultation_id;

    // Idempotent Repeat Scan (simulate patient scanning QR twice in lobby)
    const repeatScan = await request('/api/abdm/scan-and-queue', {
      method: 'POST',
      headers: patientHeaders,
      body: scanData
    });
    assert(repeatScan.status === 200, `Repeat scan handled gracefully without error`);
    assert(repeatScan.data.idempotent_replay === true, `Identified as repeat scan via idempotency key`);
    assert(repeatScan.data.consultation_id === abdmConsultId, `Reused existing consultation ID: ${abdmConsultId} (0 duplicate rows)`);

    // -------------------------------------------------------------
    // TEST 14: Feature 7 — Multilingual Low-Bandwidth Lite View & Audio Chime
    // -------------------------------------------------------------
    console.log('\n▶ TEST 14: Feature 7 — Multilingual Lite View & Audio Calls');
    
    // Set user language to Hindi ('hi')
    const langHiRes = await request('/api/user/language', {
      method: 'PUT',
      headers: patientHeaders,
      body: { language: 'hi' }
    });
    assert(langHiRes.status === 200, `Updated user preferred language to Hindi`);
    assert(langHiRes.data.preferred_language === 'hi', `Language preference persisted as 'hi'`);

    // Fetch Lite View payload
    const liteRes = await request(`/api/consultations/${visitId}/lite`);
    assert(liteRes.status === 200, `Lite View payload fetched`);
    assert(liteRes.data.token, `Queue token present in lite view`);
    assert(liteRes.data.audio_phrases.hi.approaching.includes('टोकन'), `Audio announcement contains Hindi token prompt`);
    assert(liteRes.data.audio_phrases.gu.approaching.includes('ટોકન'), `Audio announcement contains Gujarati token prompt`);
    // Verify audio privacy: does not say patient's private diagnosis
    assert(!liteRes.data.audio_phrases.hi.approaching.includes('cough'), `Audio announcement omits symptoms/diagnosis`);

    // Check payload compactness (< 20 KB)
    const payloadSize = Buffer.byteLength(JSON.stringify(liteRes.data), 'utf8');
    assert(payloadSize < 20480, `Lite View response is lightweight: ${payloadSize} bytes (< 20 KB limit)`);

    console.log('\n===============================================================');
    console.log('  🎉 ALL 14 TEST SUITES PASSED: Full-Stack Platform & 5 Advanced Features Verified!   ');
    console.log('===============================================================\n');

  } catch (error) {
    console.error('Test failed with unhandled exception:', error);
    process.exit(1);
  } finally {
    server.close();
    process.exit(0);
  }
}

runTestSuite();
