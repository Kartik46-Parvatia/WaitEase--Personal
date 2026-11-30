/**
 * WaitEase — Consultation & Queue Management Routes
 * Handles consultation requests, anti-double-booking checks, check-in,
 * live queue token allocation, step-out hold timers, and patient cancellation.
 */

const { db } = require('../db');
const { requireAuth } = require('../auth');

/**
 * Handle Consultation Routes
 */
function handleConsultationRoutes(req, res, pathname, query) {
  // 1. POST /api/consultations — Request a consultation
  if (req.method === 'POST' && pathname === '/api/consultations') {
    requireAuth(req, res, () => {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const data = JSON.parse(body || '{}');
          const {
            hospital_id,
            department_id,
            doctor_id,
            slot_date,
            slot_time,
            consultation_type,
            consultation_fee,
            symptoms,
            patient_name,
            patient_phone,
            patient_age,
            patient_gender,
            priority
          } = data;

          if (!hospital_id || !slot_date || !slot_time) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Hospital, date, and slot time are required' }));
            return;
          }

          // Verify hospital exists
          const hospStmt = db.prepare('SELECT id, name, is_onboarded FROM hospitals WHERE id = ?');
          const hospital = hospStmt.get(hospital_id);
          if (!hospital) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Hospital not found' }));
            return;
          }

          // Anti-double-booking check: If slot is already confirmed/checked-in for this doctor
          if (doctor_id) {
            const conflictStmt = db.prepare(`
              SELECT id FROM consultations 
              WHERE doctor_id = ? AND slot_date = ? AND slot_time = ? 
              AND status IN ('Confirmed', 'CheckedIn', 'InConsultation')
            `);
            const conflict = conflictStmt.get(doctor_id, slot_date, slot_time);
            if (conflict) {
              res.writeHead(409, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                error: 'This consultation slot has already been booked. Please choose another time.'
              }));
              return;
            }
          }

          // Generate stable visit ID
          const visitId = 'vis_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
          const initialStatus = 'Requested';

          // Insert consultation
          const insertStmt = db.prepare(`
            INSERT INTO consultations (
              id, patient_id, hospital_id, department_id, doctor_id,
              patient_name, patient_phone, patient_age, patient_gender,
              slot_date, slot_time, consultation_type, consultation_fee,
              symptoms, status, stage
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);

          insertStmt.run(
            visitId,
            req.user.id,
            hospital_id,
            department_id || null,
            doctor_id || null,
            patient_name || req.user.name,
            patient_phone || req.user.phone,
            patient_age ? parseInt(patient_age, 10) : 34,
            patient_gender || 'M',
            slot_date,
            slot_time,
            consultation_type || 'In-Person OPD Consultation',
            consultation_fee || '₹500',
            symptoms || '',
            initialStatus,
            'Booked'
          );

          // Log queue event
          const eventStmt = db.prepare(`
            INSERT INTO queue_events (hospital_id, doctor_id, consultation_id, event_type)
            VALUES (?, ?, ?, 'requested')
          `);
          eventStmt.run(hospital_id, doctor_id || null, visitId);

          // Create notification for user
          let docName = 'Specialist Doctor';
          if (doctor_id) {
            const docRow = db.prepare('SELECT name FROM doctors WHERE id = ?').get(doctor_id);
            if (docRow) docName = docRow.name;
          }

          const notifStmt = db.prepare(`
            INSERT INTO notifications (user_id, consultation_id, title, message, type)
            VALUES (?, ?, ?, ?, 'info')
          `);
          notifStmt.run(
            req.user.id,
            visitId,
            'Consultation Requested',
            `Your consultation request for ${docName} at ${hospital.name} on ${slot_date} at ${slot_time} has been submitted.`
          );

          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            consultation: {
              id: visitId,
              status: initialStatus,
              hospital_name: hospital.name,
              slot_date,
              slot_time
            }
          }));
        } catch (err) {
          console.error('Error creating consultation:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to create consultation request' }));
        }
      });
    });
    return true;
  }

  // 2. GET /api/consultations/my — List patient's visits
  if (req.method === 'GET' && pathname === '/api/consultations/my') {
    requireAuth(req, res, () => {
      try {
        const stmt = db.prepare(`
          SELECT 
            c.*,
            h.name as hospital_name,
            h.address as hospital_address,
            h.phone as hospital_phone,
            h.lat as hospital_lat,
            h.lng as hospital_lng,
            d.name as department_name,
            doc.name as doctor_name,
            doc.specialty as doctor_specialty,
            doc.room as doctor_room,
            doc.status as doctor_status,
            doc.status_updated_at as doctor_status_updated_at,
            doc.avatar as doctor_avatar
          FROM consultations c
          JOIN hospitals h ON c.hospital_id = h.id
          LEFT JOIN departments d ON c.department_id = d.id
          LEFT JOIN doctors doc ON c.doctor_id = doc.id
          WHERE c.patient_id = ?
          ORDER BY c.created_at DESC
        `);
        const consultations = stmt.all(req.user.id);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, consultations }));
      } catch (err) {
        console.error('Error fetching visits:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to fetch visits' }));
      }
    });
    return true;
  }

  // 3. GET /api/consultations/:id — Visit & Queue details
  const visitMatch = pathname.match(/^\/api\/consultations\/([^/]+)$/);
  if (req.method === 'GET' && visitMatch) {
    requireAuth(req, res, () => {
      const visitId = decodeURIComponent(visitMatch[1]);
      try {
        const stmt = db.prepare(`
          SELECT 
            c.*,
            h.name as hospital_name,
            h.address as hospital_address,
            h.phone as hospital_phone,
            h.emergency_phone as hospital_emergency_phone,
            h.lat as hospital_lat,
            h.lng as hospital_lng,
            d.name as department_name,
            doc.name as doctor_name,
            doc.specialty as doctor_specialty,
            doc.qualification as doctor_qualification,
            doc.room as doctor_room,
            doc.status as doctor_status,
            doc.status_updated_at as doctor_status_updated_at,
            doc.avatar as doctor_avatar
          FROM consultations c
          JOIN hospitals h ON c.hospital_id = h.id
          LEFT JOIN departments d ON c.department_id = d.id
          LEFT JOIN doctors doc ON c.doctor_id = doc.id
          WHERE c.id = ?
        `);
        const consultation = stmt.get(visitId);

        if (!consultation) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Consultation not found' }));
          return;
        }

        // Authorization check: patient owns it OR staff belongs to that hospital OR user is admin
        if (req.user.role === 'patient' && consultation.patient_id !== req.user.id) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Forbidden: Access to this consultation is denied' }));
          return;
        }
        if (req.user.role === 'staff' && req.user.hospital_id !== consultation.hospital_id) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Forbidden: You can only view consultations for your hospital' }));
          return;
        }

        // Compute dynamic queue metrics
        let peopleAhead = 0;
        let estimatedWaitMin = 15;

        if (consultation.token_number && consultation.status === 'CheckedIn') {
          const aheadStmt = db.prepare(`
            SELECT COUNT(*) as count FROM consultations
            WHERE hospital_id = ? AND doctor_id = ?
            AND status = 'CheckedIn'
            AND token_number < ?
          `);
          const aheadRow = aheadStmt.get(consultation.hospital_id, consultation.doctor_id, consultation.token_number);
          peopleAhead = aheadRow ? aheadRow.count : 0;
          estimatedWaitMin = Math.max(5, peopleAhead * 12);
        }

        consultation.people_ahead = peopleAhead;
        consultation.estimated_wait_min = estimatedWaitMin;
        consultation.directions_url = `https://www.google.com/maps/dir/?api=1&destination=${consultation.hospital_lat},${consultation.hospital_lng}`;

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, consultation }));
      } catch (err) {
        console.error('Error fetching consultation details:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to retrieve consultation' }));
      }
    });
    return true;
  }

  // 4. POST /api/consultations/:id/check-in — Patient Check-In
  const checkInMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/check-in$/);
  if (req.method === 'POST' && checkInMatch) {
    requireAuth(req, res, () => {
      const visitId = decodeURIComponent(checkInMatch[1]);
      try {
        const stmt = db.prepare('SELECT * FROM consultations WHERE id = ?');
        const consultation = stmt.get(visitId);

        if (!consultation) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Consultation not found' }));
          return;
        }

        if (req.user.role === 'patient' && consultation.patient_id !== req.user.id) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Forbidden' }));
          return;
        }

        // Allocate sequential queue token if not already assigned
        let tokenNumber = consultation.token_number;
        let queueToken = consultation.queue_token;

        if (!tokenNumber) {
          const countStmt = db.prepare(`
            SELECT MAX(token_number) as max_tok FROM consultations
            WHERE hospital_id = ? AND slot_date = ?
          `);
          const countRow = countStmt.get(consultation.hospital_id, consultation.slot_date);
          tokenNumber = (countRow && countRow.max_tok ? countRow.max_tok : 10) + 1;
          queueToken = 'A-' + tokenNumber;
        }

        const updateStmt = db.prepare(`
          UPDATE consultations
          SET status = 'CheckedIn', stage = 'Waiting in Line',
              token_number = ?, queue_token = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `);
        updateStmt.run(tokenNumber, queueToken, visitId);

        // Record queue event
        db.prepare(`
          INSERT INTO queue_events (hospital_id, doctor_id, consultation_id, event_type)
          VALUES (?, ?, ?, 'checked_in')
        `).run(consultation.hospital_id, consultation.doctor_id, visitId);

        // Add notification
        db.prepare(`
          INSERT INTO notifications (user_id, consultation_id, title, message, type)
          VALUES (?, ?, ?, ?, 'success')
        `).run(
          consultation.patient_id,
          visitId,
          'Checked In Successfully',
          `You are checked in! Your queue token is ${queueToken}. Please take a seat in the waiting area.`
        );

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          queue_token: queueToken,
          token_number: tokenNumber,
          status: 'CheckedIn',
          stage: 'Waiting in Line'
        }));
      } catch (err) {
        console.error('Error during check-in:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Check-in failed' }));
      }
    });
    return true;
  }

  // 5. POST /api/consultations/:id/step-out — Step Out with 20-min hold timer
  const stepOutMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/step-out$/);
  if (req.method === 'POST' && stepOutMatch) {
    requireAuth(req, res, () => {
      const visitId = decodeURIComponent(stepOutMatch[1]);
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const data = JSON.parse(body || '{}');
          const holdMin = data.hold_minutes ? parseInt(data.hold_minutes, 10) : 20;

          const consultation = db.prepare('SELECT * FROM consultations WHERE id = ?').get(visitId);
          if (!consultation) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Consultation not found' }));
            return;
          }

          if (req.user.role === 'patient' && consultation.patient_id !== req.user.id) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Forbidden' }));
            return;
          }

          const now = Date.now();
          const returnByDate = new Date(now + holdMin * 60 * 1000);
          const returnByStr = returnByDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

          db.prepare(`
            UPDATE consultations
            SET stepped_out = 1, step_out_hold_min = ?, step_out_started_at = ?,
                step_out_return_by = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(holdMin, now, returnByStr, visitId);

          db.prepare(`
            INSERT INTO queue_events (hospital_id, doctor_id, consultation_id, event_type)
            VALUES (?, ?, ?, 'step_out')
          `).run(consultation.hospital_id, consultation.doctor_id, visitId);

          db.prepare(`
            INSERT INTO notifications (user_id, consultation_id, title, message, type)
            VALUES (?, ?, ?, ?, 'warning')
          `).run(
            consultation.patient_id,
            visitId,
            'Step-Out Timer Active',
            `You have stepped out. Please return by ${returnByStr} to hold your queue place.`
          );

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            stepped_out: 1,
            step_out_hold_min: holdMin,
            step_out_return_by: returnByStr
          }));
        } catch (err) {
          console.error('Error stepping out:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to record step-out' }));
        }
      });
    });
    return true;
  }

  // 6. POST /api/consultations/:id/rejoin — Rejoin Queue after Step Out
  const rejoinMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/rejoin$/);
  if (req.method === 'POST' && rejoinMatch) {
    requireAuth(req, res, () => {
      const visitId = decodeURIComponent(rejoinMatch[1]);
      try {
        const consultation = db.prepare('SELECT * FROM consultations WHERE id = ?').get(visitId);
        if (!consultation) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Consultation not found' }));
          return;
        }

        if (req.user.role === 'patient' && consultation.patient_id !== req.user.id) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Forbidden' }));
          return;
        }

        db.prepare(`
          UPDATE consultations
          SET stepped_out = 0, step_out_return_by = NULL, step_out_started_at = NULL,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(visitId);

        db.prepare(`
          INSERT INTO queue_events (hospital_id, doctor_id, consultation_id, event_type)
          VALUES (?, ?, ?, 'rejoined')
        `).run(consultation.hospital_id, consultation.doctor_id, visitId);

        db.prepare(`
          INSERT INTO notifications (user_id, consultation_id, title, message, type)
          VALUES (?, ?, ?, ?, 'info')
        `).run(
          consultation.patient_id,
          visitId,
          'Returned to Queue',
          'Welcome back! Your position has been resumed in the active queue line.'
        );

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, stepped_out: 0 }));
      } catch (err) {
        console.error('Error rejoining queue:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to rejoin queue' }));
      }
    });
    return true;
  }

  // 7. POST /api/consultations/:id/cancel — Cancel consultation
  const cancelMatch = pathname.match(/^\/api\/consultations\/([^/]+)\/cancel$/);
  if (req.method === 'POST' && cancelMatch) {
    requireAuth(req, res, () => {
      const visitId = decodeURIComponent(cancelMatch[1]);
      try {
        const consultation = db.prepare('SELECT * FROM consultations WHERE id = ?').get(visitId);
        if (!consultation) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Consultation not found' }));
          return;
        }

        if (req.user.role === 'patient' && consultation.patient_id !== req.user.id) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Forbidden' }));
          return;
        }

        db.prepare(`
          UPDATE consultations
          SET status = 'Cancelled', stage = 'Cancelled', updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(visitId);

        db.prepare(`
          INSERT INTO queue_events (hospital_id, doctor_id, consultation_id, event_type)
          VALUES (?, ?, ?, 'cancelled')
        `).run(consultation.hospital_id, consultation.doctor_id, visitId);

        db.prepare(`
          INSERT INTO notifications (user_id, consultation_id, title, message, type)
          VALUES (?, ?, ?, ?, 'alert')
        `).run(
          consultation.patient_id,
          visitId,
          'Consultation Cancelled',
          `Your appointment scheduled for ${consultation.slot_date} at ${consultation.slot_time} has been cancelled.`
        );

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, status: 'Cancelled' }));
      } catch (err) {
        console.error('Error cancelling consultation:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to cancel consultation' }));
      }
    });
    return true;
  }

  return false;
}

module.exports = {
  handleConsultationRoutes
};
