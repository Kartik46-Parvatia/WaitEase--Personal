/**
 * WaitEase — Feature Extensions Route Handler
 * Implements:
 * 1. "Leave Now" Visit Departure Planner & Triage Buffer
 * 2. Caregiver Companion Link & WhatsApp Updates (Idempotent Provider Mock)
 * 3. Dynamic Step-Out "Safe Window" & Campus Velocity Alerts
 * 4. ABDM "Scan & Queue" Quick Registration (ABHA QR Integration)
 * 5. Multilingual Low-Bandwidth "Lite View" & Speech Synthesizer Payloads
 */

const crypto = require('node:crypto');
const { db } = require('../db');
const { requireAuth } = require('../auth');
const { calculateHaversineDistance } = require('./hospitalRoutes');

function safeJsonParse(str, fallback = {}) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 600; // 10:00 AM fallback
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  if (!match) return 600;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = (match[3] || '').toUpperCase();

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function formatMinutesToTime(totalMin) {
  let normalized = Math.max(0, totalMin);
  let hours = Math.floor(normalized / 60) % 24;
  const minutes = normalized % 60;
  const meridiem = hours >= 12 ? 'PM' : 'AM';
  let displayHours = hours % 12;
  if (displayHours === 0) displayHours = 12;
  return `${displayHours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')} ${meridiem}`;
}

/**
 * Helper: Calculate departure plan
 */
function computeDeparturePlan(consultation, hospital, department, customTravelMin, departureCoords) {
  const slotMin = parseTimeToMinutes(consultation.slot_time);
  
  // Intake / Triage buffer configured by hospital or department
  const triageBufferMin = (department && department.triage_buffer_min) || (hospital && hospital.triage_buffer_min) || 20;

  // Travel time estimate
  let travelMin = 25;
  let timingBasis = 'Standard regional estimate';

  if (customTravelMin !== undefined && customTravelMin !== null && !isNaN(customTravelMin) && customTravelMin > 0) {
    travelMin = parseInt(customTravelMin, 10);
    timingBasis = 'Patient-customized transit time';
  } else if (departureCoords && departureCoords.lat && departureCoords.lng && hospital && hospital.lat && hospital.lng) {
    const distKm = calculateHaversineDistance(departureCoords.lat, departureCoords.lng, hospital.lat, hospital.lng);
    travelMin = Math.max(10, Math.round(distKm * 2.5 + 5));
    timingBasis = `Calculated from coordinates (~${distKm} km at city transit speed)`;
  } else if (consultation.patient_travel_time_min) {
    travelMin = consultation.patient_travel_time_min;
    timingBasis = consultation.departure_timing_basis || 'Saved patient transit time';
  }

  // Doctor status / Delay adjustment
  let delayAdjustmentMin = 0;
  let delayExplanation = '';
  if (consultation.delay_reason) {
    delayAdjustmentMin = 30; // standard broadcast hold
    delayExplanation = `Adjusted +30 mins: ${consultation.delay_reason}`;
  }

  // Required arrival time at hospital = Slot Time - Triage Buffer
  const arrivalMin = slotMin - triageBufferMin + delayAdjustmentMin;
  // Recommended departure time from home = Arrival Time - Travel Time
  const departureMin = arrivalMin - travelMin;

  const recommendedDepartureTime = formatMinutesToTime(departureMin);
  const requiredArrivalTime = formatMinutesToTime(arrivalMin);

  // Determine current status relative to now
  const now = new Date();
  const currentMin = now.getHours() * 60 + now.getMinutes();

  let departureStatus = 'SCHEDULED';
  if (currentMin >= departureMin) {
    departureStatus = 'LEAVE_NOW';
  } else if (departureMin - currentMin <= 15) {
    departureStatus = 'LEAVING_SOON';
  }

  return {
    consultation_id: consultation.id,
    slot_time: consultation.slot_time,
    travel_time_min: travelMin,
    triage_buffer_min: triageBufferMin,
    delay_adjustment_min: delayAdjustmentMin,
    delay_explanation: delayExplanation,
    total_lead_time_min: travelMin + triageBufferMin - delayAdjustmentMin,
    required_arrival_time: requiredArrivalTime,
    recommended_departure_time: recommendedDepartureTime,
    departure_status: departureStatus,
    timing_basis: timingBasis,
    assumptions: [
      `Dedicated hospital intake buffer: ${triageBufferMin} min for pre-consultation vitals & verification`,
      `Estimated transit duration: ${travelMin} min (${timingBasis})`,
      delayExplanation ? delayExplanation : 'No doctor delays reported currently'
    ]
  };
}

/**
 * Helper: WhatsApp Provider Mock & Idempotency Engine
 */
function sendWhatsAppNotification({ phone, consultationId, eventType, messageBody, idempotencyKey }) {
  if (!idempotencyKey) {
    idempotencyKey = `wa_${consultationId}_${eventType}_${Date.now()}`;
  }

  // Check anti-duplicate idempotency
  const existing = db.prepare('SELECT id FROM whatsapp_messages_log WHERE idempotency_key = ?').get(idempotencyKey);
  if (existing) {
    return { success: true, duplicate: true, logged_id: existing.id, provider: 'whatsapp_business_sandbox' };
  }

  // Clean phone number (e.g. +91 98250 12345 -> 919825012345)
  const cleanPhone = (phone || '').replace(/[^0-9]/g, '');

  const stmt = db.prepare(`
    INSERT INTO whatsapp_messages_log (recipient_phone, consultation_id, event_type, idempotency_key, message_body, provider, status)
    VALUES (?, ?, ?, ?, ?, 'whatsapp_business_sandbox', 'delivered')
  `);
  const result = stmt.run(cleanPhone, consultationId, eventType, idempotencyKey, messageBody);

  const directWebIntentUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageBody)}`;

  return {
    success: true,
    duplicate: false,
    log_id: result.lastInsertRowid,
    recipient_phone: cleanPhone,
    direct_web_intent: directWebIntentUrl,
    provider: 'whatsapp_business_sandbox'
  };
}

/**
 * Main Feature Routes Dispatcher
 */
function handleFeatureRoutes(req, res, pathname, query) {
  // -------------------------------------------------------------
  // FEATURE 1: "Leave Now" Visit Departure Planner
  // -------------------------------------------------------------
  const depPlanMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/departure-plan$/);
  if (depPlanMatch) {
    const consultationId = depPlanMatch[1];

    if (req.method === 'GET') {
      try {
        const consult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultationId);
        if (!consult) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Consultation not found' }));
          return true;
        }

        const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(consult.hospital_id);
        const dept = consult.department_id ? db.prepare('SELECT * FROM departments WHERE id = ?').get(consult.department_id) : null;

        const coords = consult.patient_departure_lat && consult.patient_departure_lng 
          ? { lat: consult.patient_departure_lat, lng: consult.patient_departure_lng } 
          : null;

        const plan = computeDeparturePlan(consult, hospital, dept, consult.patient_travel_time_min, coords);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, departure_plan: plan }));
      } catch (err) {
        console.error('Error computing departure plan:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to compute departure plan' }));
      }
      return true;
    }

    if (req.method === 'POST') {
      requireAuth(req, res, () => {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          try {
            const data = JSON.parse(body || '{}');
            const { custom_travel_min, departure_lat, departure_lng, departure_address } = data;

            const consult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultationId);
            if (!consult) {
              res.writeHead(404, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Consultation not found' }));
              return;
            }

            const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(consult.hospital_id);
            const dept = consult.department_id ? db.prepare('SELECT * FROM departments WHERE id = ?').get(consult.department_id) : null;

            const coords = departure_lat && departure_lng ? { lat: departure_lat, lng: departure_lng } : null;
            const plan = computeDeparturePlan(consult, hospital, dept, custom_travel_min, coords);

            // Update consultation record
            db.prepare(`
              UPDATE consultations 
              SET patient_travel_time_min = ?,
                  patient_departure_lat = ?,
                  patient_departure_lng = ?,
                  patient_departure_address = ?,
                  recommended_departure_time = ?,
                  departure_timing_basis = ?
              WHERE id = ?
            `).run(
              plan.travel_time_min,
              departure_lat || null,
              departure_lng || null,
              departure_address || null,
              plan.recommended_departure_time,
              plan.timing_basis,
              consultationId
            );

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, departure_plan: plan }));
          } catch (err) {
            console.error('Error saving departure plan:', err);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Failed to save departure plan' }));
          }
        });
      });
      return true;
    }
  }

  // Hospital/Department Staff intake buffer configuration
  const triageBufferConfigMatch = pathname.match(/^\/api\/staff\/departments\/([^/]+)\/triage-buffer$/);
  if (req.method === 'PATCH' && triageBufferConfigMatch) {
    requireAuth(req, res, () => {
      const deptId = triageBufferConfigMatch[1];
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const { triage_buffer_min } = JSON.parse(body || '{}');
          if (!triage_buffer_min || isNaN(triage_buffer_min)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Valid triage buffer minutes required' }));
            return;
          }

          db.prepare('UPDATE departments SET triage_buffer_min = ? WHERE id = ?').run(parseInt(triage_buffer_min, 10), deptId);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, triage_buffer_min: parseInt(triage_buffer_min, 10) }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to update department buffer' }));
        }
      });
    });
    return true;
  }

  // -------------------------------------------------------------
  // FEATURE 2: Caregiver Companion Link & WhatsApp Updates
  // -------------------------------------------------------------
  const caregiverShareCreateMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/caregiver-share$/);
  if (req.method === 'POST' && caregiverShareCreateMatch) {
    requireAuth(req, res, () => {
      const consultationId = caregiverShareCreateMatch[1];
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const data = JSON.parse(body || '{}');
          const { caregiver_name, caregiver_phone, whatsapp_opt_in, duration_hours } = data;

          const consult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultationId);
          if (!consult) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Consultation not found' }));
            return;
          }

          const shareId = `csh_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
          const accessToken = `cg_${crypto.randomBytes(16).toString('hex')}`;
          const hours = duration_hours && !isNaN(duration_hours) ? parseInt(duration_hours, 10) : 24;
          const expiresAt = Date.now() + hours * 3600 * 1000;

          db.prepare(`
            INSERT INTO caregiver_shares (id, consultation_id, patient_id, caregiver_name, caregiver_phone, access_token, whatsapp_opt_in, expires_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            shareId,
            consultationId,
            consult.patient_id,
            caregiver_name || 'Caregiver',
            caregiver_phone || '',
            accessToken,
            whatsapp_opt_in ? 1 : 0,
            expiresAt
          );

          const hospital = db.prepare('SELECT name FROM hospitals WHERE id = ?').get(consult.hospital_id) || { name: 'Hospital' };
          const doc = (consult.doctor_id && db.prepare('SELECT name FROM doctors WHERE id = ?').get(consult.doctor_id)) || { name: 'OPD Doctor' };

          // Compose WhatsApp message preview & dispatch
          let waResult = null;
          const companionUrl = `companion.html?token=${accessToken}`;
          const cleanPhone = (caregiver_phone || '').replace(/[^0-9]/g, '');

          if (whatsapp_opt_in && cleanPhone) {
            const waBody = `WaitEase Live Tracker: Following ${consult.patient_name}'s OPD visit at ${hospital.name} (Dr. ${doc.name}). Queue Token: ${consult.queue_token || 'Awaiting check-in'}. Live status: ${companionUrl}`;
            waResult = sendWhatsAppNotification({
              phone: cleanPhone,
              consultationId,
              eventType: 'share_invitation',
              messageBody: waBody,
              idempotencyKey: `wa_invite_${shareId}`
            });
          }

          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            share_id: shareId,
            access_token: accessToken,
            companion_url: companionUrl,
            expires_at: expiresAt,
            whatsapp_status: waResult ? waResult.provider : 'unconfigured',
            direct_whatsapp_url: waResult ? waResult.direct_web_intent : `https://wa.me/?text=${encodeURIComponent(`WaitEase Live Tracker for ${consult.patient_name}: ${companionUrl}`)}`
          }));
        } catch (err) {
          console.error('Error creating caregiver share:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to create caregiver companion link' }));
        }
      });
    });
    return true;
  }

  // List patient's caregiver shares for a visit
  const listCaregiverSharesMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/caregiver-shares$/);
  if (req.method === 'GET' && listCaregiverSharesMatch) {
    requireAuth(req, res, () => {
      const consultationId = listCaregiverSharesMatch[1];
      const shares = db.prepare(`
        SELECT id, caregiver_name, caregiver_phone, access_token, whatsapp_opt_in, expires_at, revoked, created_at
        FROM caregiver_shares
        WHERE consultation_id = ?
        ORDER BY created_at DESC
      `).all(consultationId);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, shares }));
    });
    return true;
  }

  // Revoke caregiver companion link
  const revokeCaregiverShareMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/caregiver-share\/([^/]+)$/);
  if (req.method === 'DELETE' && revokeCaregiverShareMatch) {
    requireAuth(req, res, () => {
      const consultationId = revokeCaregiverShareMatch[1];
      const shareId = revokeCaregiverShareMatch[2];

      const resUpdate = db.prepare(`
        UPDATE caregiver_shares
        SET revoked = 1, revoked_at = CURRENT_TIMESTAMP
        WHERE id = ? AND consultation_id = ?
      `).run(shareId, consultationId);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, revoked: resUpdate.changes > 0 }));
    });
    return true;
  }

  // Public read-only Companion Link verification endpoint (No Auth Required)
  const companionViewMatch = pathname.match(/^\/api\/caregiver-shares\/([^/]+)$/);
  if (req.method === 'GET' && companionViewMatch) {
    try {
      const accessToken = companionViewMatch[1];
      const share = db.prepare('SELECT * FROM caregiver_shares WHERE access_token = ?').get(accessToken);

      if (!share) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Companion link not found or invalid' }));
        return true;
      }

      if (share.revoked === 1) {
        res.writeHead(410, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'This caregiver access link was revoked by the patient.' }));
        return true;
      }

      if (Date.now() > share.expires_at) {
        res.writeHead(410, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'This caregiver companion link has expired.' }));
        return true;
      }

      const consult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(share.consultation_id);
      if (!consult) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Associated visit not found' }));
        return true;
      }

      const hospital = db.prepare('SELECT name, address, phone, emergency_phone FROM hospitals WHERE id = ?').get(consult.hospital_id) || { name: 'Hospital', address: 'Hospital Address', phone: '', emergency_phone: '' };
      const doc = (consult.doctor_id && db.prepare('SELECT name, specialty, room, status, estimated_wait FROM doctors WHERE id = ?').get(consult.doctor_id)) || { name: 'OPD Doctor', specialty: 'General', room: 'OPD Desk', status: 'Available', estimated_wait: '15-25 min' };
      const dept = (consult.department_id && db.prepare('SELECT name, floor FROM departments WHERE id = ?').get(consult.department_id)) || { name: 'Clinical OPD', floor: '1st Floor' };

      // Compute live queue position
      let peopleAhead = 0;
      if (consult.token_number && consult.status === 'CheckedIn') {
        const aheadStmt = db.prepare(`
          SELECT COUNT(*) as ahead 
          FROM consultations 
          WHERE hospital_id = ? AND doctor_id = ? AND status = 'CheckedIn' AND token_number < ?
        `);
        const aheadRes = aheadStmt.get(consult.hospital_id, consult.doctor_id, consult.token_number);
        peopleAhead = aheadRes ? aheadRes.ahead : 0;
      }

      // Sanitized output: Strictly omits health profiles, symptoms, medical history, billing details
      const sanitizedPayload = {
        patient_name: consult.patient_name,
        hospital_name: hospital.name,
        hospital_address: hospital.address,
        hospital_phone: hospital.phone,
        department_name: dept.name,
        department_floor: dept.floor,
        doctor_name: doc.name,
        doctor_specialty: doc.specialty,
        doctor_room: doc.room,
        doctor_status: doc.status,
        queue_token: consult.queue_token,
        token_number: consult.token_number,
        visit_stage: consult.stage,
        visit_status: consult.status,
        people_ahead: peopleAhead,
        estimated_wait: doc.estimated_wait,
        delay_reason: consult.delay_reason,
        stepped_out: consult.stepped_out === 1,
        step_out_return_by: consult.step_out_return_by,
        safe_window_status: consult.safe_window_status || 'normal',
        expires_at: share.expires_at,
        refreshed_at: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, companion_view: sanitizedPayload }));
    } catch (err) {
      console.error('Error fetching caregiver view:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to retrieve companion view' }));
    }
    return true;
  }

  // -------------------------------------------------------------
  // FEATURE 3: Dynamic Step-Out "Safe Window" & Campus Velocity
  // -------------------------------------------------------------
  const safeWindowMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/safe-window$/);
  if (req.method === 'GET' && safeWindowMatch) {
    try {
      const consultationId = safeWindowMatch[1];
      const consult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultationId);
      if (!consult) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Consultation not found' }));
        return true;
      }

      const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(consult.hospital_id);
      const doc = consult.doctor_id ? db.prepare('SELECT * FROM doctors WHERE id = ?').get(consult.doctor_id) : null;

      // Calculate queue velocity: average minutes per patient for this doctor today
      let avgPaceMin = 12;
      const completedEvents = db.prepare(`
        SELECT consultation_duration_min 
        FROM queue_events 
        WHERE doctor_id = ? AND event_type = 'completed' AND consultation_duration_min > 0
        ORDER BY id DESC LIMIT 5
      `).all(consult.doctor_id);

      if (completedEvents.length >= 2) {
        const sum = completedEvents.reduce((acc, curr) => acc + curr.consultation_duration_min, 0);
        avgPaceMin = Math.round(sum / completedEvents.length);
      }

      // Count people ahead
      let peopleAhead = 0;
      if (consult.token_number && consult.status === 'CheckedIn') {
        const aheadRes = db.prepare(`
          SELECT COUNT(*) as count 
          FROM consultations 
          WHERE hospital_id = ? AND doctor_id = ? AND status = 'CheckedIn' AND token_number < ?
        `).get(consult.hospital_id, consult.doctor_id, consult.token_number);
        peopleAhead = aheadRes ? aheadRes.count : 0;
      }

      const walkBackMin = consult.walk_back_min || 0;
      const reserveMarginMin = 5; // buffer margin for safety
      const timeRemainingMin = peopleAhead * avgPaceMin;
      const safeWindowMin = Math.max(0, timeRemainingMin - walkBackMin - reserveMarginMin);

      // Determine alert status
      let safeStatus = 'normal';
      let alertMessage = 'Step out is safe right now.';

      if (peopleAhead <= 1 || safeWindowMin <= 5) {
        safeStatus = 'urgent_return_now';
        alertMessage = 'Doctor is ready soon! Please return to the consultation area immediately.';
      } else if (peopleAhead <= 2 || safeWindowMin <= 12) {
        safeStatus = 'warning_return_soon';
        alertMessage = 'Queue is moving quickly. Only 2 patients ahead — start walking back now.';
      }

      const returnByTime = formatMinutesToTime(parseTimeToMinutes(new Date().toLocaleTimeString('en-US', { hour12: true })) + safeWindowMin);

      const campusZones = safeJsonParse(hospital ? hospital.campus_zones : '[]', [
        { id: 'cafeteria', name: 'Cafeteria / Food Court', walk_min: 5 },
        { id: 'pharmacy', name: 'Ground Floor Pharmacy', walk_min: 3 },
        { id: 'parking', name: 'Main Parking Area', walk_min: 7 },
        { id: 'radiology', name: '1st Floor Diagnostic Wing', walk_min: 4 }
      ]);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        people_ahead: peopleAhead,
        doctor_status: doc ? doc.status : 'Available',
        avg_pace_min: avgPaceMin,
        selected_zone: consult.selected_campus_zone,
        walk_back_min: walkBackMin,
        safe_window_min: safeWindowMin,
        return_by_time: returnByTime,
        safe_status: safeStatus,
        safe_window_status: safeStatus,
        alert_message: alertMessage,
        campus_zones: campusZones,
        hospital_hold_rule: 'Hospital holds your spot for up to 15 mins past return time before deferring one position.'
      }));
    } catch (err) {
      console.error('Error calculating safe window:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to calculate safe window' }));
    }
    return true;
  }

  // Dynamic Step Out Trigger with selected campus zone
  const dynStepOutMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/dynamic-step-out$/);
  if (req.method === 'POST' && dynStepOutMatch) {
    requireAuth(req, res, () => {
      const consultationId = dynStepOutMatch[1];
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const { campus_zone_id, walk_min } = JSON.parse(body || '{}');
          const consult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultationId);
          if (!consult) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Consultation not found' }));
            return;
          }

          const walkBack = walk_min && !isNaN(walk_min) ? parseInt(walk_min, 10) : 5;
          const returnBy = formatMinutesToTime(parseTimeToMinutes(new Date().toLocaleTimeString('en-US', { hour12: true })) + 20);

          db.prepare(`
            UPDATE consultations 
            SET stepped_out = 1,
                selected_campus_zone = ?,
                walk_back_min = ?,
                step_out_started_at = ?,
                step_out_return_by = ?,
                safe_window_status = 'normal'
            WHERE id = ?
          `).run(campus_zone_id || 'cafeteria', walkBack, Date.now(), returnBy, consultationId);

          // Add notification
          db.prepare(`
            INSERT INTO notifications (user_id, consultation_id, title, message, type)
            VALUES (?, ?, 'Stepped Out on Campus', ?, 'info')
          `).run(
            consult.patient_id,
            consultationId,
            `You stepped out to ${campus_zone_id || 'campus'}. Return-by time set to ${returnBy}. We will notify you when 2 patients remain.`
          );

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            stepped_out: true,
            selected_campus_zone: campus_zone_id,
            campus_zone: campus_zone_id,
            walk_back_min: walkBack,
            return_by: returnBy
          }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to record step out' }));
        }
      });
    });
    return true;
  }

  // -------------------------------------------------------------
  // FEATURE 5: ABDM "Scan & Queue" Quick Registration (ABHA QR)
  // -------------------------------------------------------------
  const abdmFacilityQrMatch = pathname.match(/^\/api\/abdm\/facility-qr\/([^/]+)$/);
  if (req.method === 'GET' && abdmFacilityQrMatch) {
    const hospitalId = abdmFacilityQrMatch[1];
    const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(hospitalId);

    if (!hospital) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Facility not found' }));
      return true;
    }

    const facilityPayload = {
      abdm_facility_id: hospital.abdm_facility_id || 'IN240001',
      facility_name: hospital.name,
      counter_id: hospital.abdm_counter_id || 'COUNTER-01',
      location: `${hospital.area}, ${hospital.city}`,
      sandbox_mode: true,
      standard: 'ABDM Scan & Share M2 / NHA Profile Sharing Protocol',
      qr_payload_string: JSON.stringify({
        f_id: hospital.abdm_facility_id || 'IN240001',
        f_name: hospital.name,
        c_id: hospital.abdm_counter_id || 'COUNTER-01',
        hip_code: 'IN240001'
      })
    };

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, abdm_facility: facilityPayload }));
    return true;
  }

  // ABDM Scan & Queue Check-in endpoint
  if (req.method === 'POST' && pathname === '/api/abdm/scan-and-queue') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const {
          hospital_id,
          abha_address,
          abha_number,
          patient_name,
          gender,
          year_of_birth,
          mobile,
          scan_idempotency_key
        } = data;

        if (!hospital_id || !patient_name || !mobile) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Hospital, patient name, and mobile are required for ABDM check-in' }));
          return;
        }

        const idempKey = scan_idempotency_key || `abdm_${mobile}_${hospital_id}_${new Date().toISOString().split('T')[0]}`;

        // Anti-duplicate repeat scan verification
        const existingScan = db.prepare('SELECT * FROM abdm_scan_logs WHERE scan_idempotency_key = ?').get(idempKey);
        if (existingScan) {
          const consult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(existingScan.consultation_id);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            idempotent_replay: true,
            message: 'Repeat scan detected: verified existing active queue token',
            consultation_id: existingScan.consultation_id,
            queue_token: existingScan.queue_token,
            patient_name: existingScan.patient_name,
            matched_existing: existingScan.matched_existing === 1,
            stage: consult ? consult.stage : 'Checked In'
          }));
          return;
        }

        const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(hospital_id);
        if (!hospital) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Hospital not found' }));
          return;
        }

        // 1. Try to match an existing scheduled appointment for today by mobile or name
        const todayDate = new Date().toISOString().split('T')[0];
        const matchConsultStmt = db.prepare(`
          SELECT * FROM consultations 
          WHERE hospital_id = ? AND (patient_phone = ? OR LOWER(patient_name) = LOWER(?)) 
          AND status IN ('Requested', 'Confirmed', 'CheckedIn')
          ORDER BY id DESC LIMIT 1
        `);
        const matched = matchConsultStmt.get(hospital_id, mobile, patient_name);

        let consultationId = '';
        let queueToken = '';
        let tokenNumber = 1;
        let matchedExisting = false;

        if (matched) {
          // Check in existing appointment
          matchedExisting = true;
          consultationId = matched.id;

          if (matched.queue_token) {
            queueToken = matched.queue_token;
            tokenNumber = matched.token_number;
          } else {
            // Allocate sequential token
            const maxToken = db.prepare('SELECT MAX(token_number) as max_tok FROM consultations WHERE hospital_id = ? AND doctor_id = ?').get(hospital_id, matched.doctor_id);
            tokenNumber = (maxToken && maxToken.max_tok) ? maxToken.max_tok + 1 : 1;
            queueToken = `A-${tokenNumber.toString().padStart(2, '0')}`;
          }

          db.prepare(`
            UPDATE consultations 
            SET status = 'CheckedIn', 
                stage = 'Checked In', 
                queue_token = ?, 
                token_number = ?,
                abdm_abha_address = ?
            WHERE id = ?
          `).run(queueToken, tokenNumber, abha_address || null, consultationId);
        } else {
          // Create instant ABDM Walk-in Registration
          matchedExisting = false;
          consultationId = `vis_abdm_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
          
          // Get default department and doctor
          const doc = db.prepare('SELECT id, department_id FROM doctors WHERE hospital_id = ? LIMIT 1').get(hospital_id) || { id: 'doc-zydus-1', department_id: 'dept-zydus-1' };
          
          const maxToken = db.prepare('SELECT MAX(token_number) as max_tok FROM consultations WHERE hospital_id = ? AND doctor_id = ?').get(hospital_id, doc.id);
          tokenNumber = (maxToken && maxToken.max_tok) ? maxToken.max_tok + 1 : 1;
          queueToken = `W-${tokenNumber.toString().padStart(2, '0')}`;

          // Find or create synthetic patient user
          let user = db.prepare('SELECT id FROM users WHERE phone = ?').get(mobile);
          let userId = user ? user.id : null;
          if (!userId) {
            const insUser = db.prepare(`
              INSERT INTO users (name, email, phone, password_hash, role)
              VALUES (?, ?, ?, 'abdm_managed_auth', 'patient')
            `).run(patient_name, `abdm.${Date.now()}@patient.abdm`, mobile);
            userId = insUser.lastInsertRowid;
          }

          db.prepare(`
            INSERT INTO consultations (
              id, patient_id, hospital_id, department_id, doctor_id, patient_name,
              patient_phone, patient_age, patient_gender, slot_date, slot_time,
              consultation_type, status, queue_token, token_number, stage, abdm_abha_address
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ABDM Fast-Track Walk-in', 'CheckedIn', ?, ?, 'Checked In', ?)
          `).run(
            consultationId,
            userId,
            hospital_id,
            doc.department_id,
            doc.id,
            patient_name,
            mobile,
            year_of_birth ? (new Date().getFullYear() - year_of_birth) : 35,
            gender || 'M',
            todayDate,
            new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
            queueToken,
            tokenNumber,
            abha_address || 'verified@abdm'
          );
        }

        // Record scan audit log
        db.prepare(`
          INSERT INTO abdm_scan_logs (
            hospital_id, abha_address, abha_number, patient_name, gender,
            year_of_birth, mobile, consultation_id, queue_token, scan_idempotency_key, matched_existing
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          hospital_id,
          abha_address || 'ABHA-PATIENT',
          abha_number || '',
          patient_name,
          gender || 'M',
          year_of_birth || 1990,
          mobile,
          consultationId,
          queueToken,
          idempKey,
          matchedExisting ? 1 : 0
        );

        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          consultation_id: consultationId,
          queue_token: queueToken,
          token_number: tokenNumber,
          matched_existing: matchedExisting,
          patient_name: patient_name,
          hospital_name: hospital.name,
          abdm_sandbox: true,
          message: matchedExisting 
            ? 'Matched scheduled appointment: checked in via ABDM QR' 
            : 'Created instant ABDM Fast-Track Walk-in Token'
        }));
      } catch (err) {
        console.error('Error processing ABDM scan:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to process ABDM scan & queue check-in' }));
      }
    });
    return true;
  }

  // -------------------------------------------------------------
  // FEATURE 7: Multilingual Low-Bandwidth "Lite View" & Audio Reminders
  // -------------------------------------------------------------
  // Save user language preference
  if (req.method === 'PUT' && pathname === '/api/user/language') {
    requireAuth(req, res, () => {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const { language } = JSON.parse(body || '{}');
          const validLang = ['en', 'hi', 'gu'].includes(language) ? language : 'en';

          db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(validLang, req.user.id);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, preferred_language: validLang }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to update language' }));
        }
      });
    });
    return true;
  }

  // Ultra-compact Lite View payload (<1 KB payload)
  const liteViewMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/lite$/);
  if (req.method === 'GET' && liteViewMatch) {
    try {
      const consultationId = liteViewMatch[1];
      const consult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultationId);
      if (!consult) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Visit not found' }));
        return true;
      }

      const hospital = db.prepare('SELECT name, phone FROM hospitals WHERE id = ?').get(consult.hospital_id) || { name: 'Hospital', phone: '' };
      const doc = (consult.doctor_id && db.prepare('SELECT name, room, status, estimated_wait FROM doctors WHERE id = ?').get(consult.doctor_id)) || { name: 'OPD Doctor', room: '101', status: 'Available', estimated_wait: '15 min' };

      let peopleAhead = 0;
      if (consult.token_number && consult.status === 'CheckedIn') {
        const aheadRes = db.prepare('SELECT COUNT(*) as count FROM consultations WHERE hospital_id = ? AND doctor_id = ? AND status = \'CheckedIn\' AND token_number < ?').get(consult.hospital_id, consult.doctor_id, consult.token_number);
        peopleAhead = aheadRes ? aheadRes.count : 0;
      }

      // Compute audio message for Web Speech API in all 3 languages
      const roomNumber = (doc.room || '101').replace(/[^0-9A-Za-z]/g, '');
      const audioMessages = {
        en: {
          approaching: `Token ${consult.queue_token || 'A-01'}, your turn is approaching. Please proceed to consultation room ${roomNumber}.`,
          return_now: `Token ${consult.queue_token || 'A-01'}, please return to the waiting area now. The doctor will see you next.`
        },
        hi: {
          approaching: `टोकन नंबर ${consult.queue_token || 'A-01'}, आपकी बारी नजदीक है। कृपया कमरा नंबर ${roomNumber} पर जाएं।`,
          return_now: `टोकन नंबर ${consult.queue_token || 'A-01'}, कृपया तुरंत प्रतीक्षा क्षेत्र में लौटें। डॉक्टर आपको अगले देखेंगे।`
        },
        gu: {
          approaching: `ટોકન નંબર ${consult.queue_token || 'A-01'}, તમારો વારો નજીક છે. કૃપા કરીને રૂમ નંબર ${roomNumber} પર જાઓ.`,
          return_now: `ટોકન નંબર ${consult.queue_token || 'A-01'}, કૃપા કરીને તરત જ પ્રતીક્ષા વિસ્તારમાં પાછા ફરો. ડૉક્ટર હવે તમને તપાસશે.`
        }
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        token: consult.queue_token,
        token_num: consult.token_number,
        hospital: hospital.name,
        doctor: doc.name,
        room: doc.room,
        ahead: peopleAhead,
        wait: doc.estimated_wait,
        status: consult.status,
        doc_status: doc.status,
        stepped_out: consult.stepped_out === 1,
        return_by: consult.step_out_return_by,
        delay: consult.delay_reason || '',
        audio_phrases: audioMessages,
        timestamp: Date.now(),
        time_str: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      }));
    } catch (err) {
      console.error('Error in lite view:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to fetch lite view' }));
    }
    return true;
  }

  return false;
}

module.exports = {
  handleFeatureRoutes,
  computeDeparturePlan,
  sendWhatsAppNotification
};
