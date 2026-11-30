/**
 * WaitEase — Hospital Discovery & Directory Routes
 * Handles hospital search, state/city filters, distance calculations (Haversine),
 * and comprehensive coverage reports across all 36 States & UTs.
 */

const { db } = require('../db');
const { getCoverageReport } = require('../importHospitals');

/**
 * Calculate Haversine distance in kilometers between two lat/lng coordinates
 */
function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10; // Round to 1 decimal place
}

/**
 * Parse JSON columns safely
 */
function safeJsonParse(jsonStr, fallback = []) {
  if (!jsonStr) return fallback;
  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    return fallback;
  }
}

/**
 * Handle Hospital routes
 */
function handleHospitalRoutes(req, res, pathname, query) {
  // 1. GET /api/coverage — Summary report of database coverage
  if (req.method === 'GET' && pathname === '/api/coverage') {
    try {
      const report = getCoverageReport();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, coverage: report }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to generate coverage report' }));
    }
    return true;
  }

  // 2. GET /api/hospitals/:id — Single Hospital Details
  const singleMatch = pathname.match(/^\/api\/hospitals\/([^/]+)$/);
  if (req.method === 'GET' && singleMatch) {
    const hospitalId = decodeURIComponent(singleMatch[1]);
    try {
      const stmt = db.prepare('SELECT * FROM hospitals WHERE id = ?');
      const hospital = stmt.get(hospitalId);

      if (!hospital) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Hospital not found' }));
        return true;
      }

      // Format JSON fields
      hospital.accreditations = safeJsonParse(hospital.accreditations);
      hospital.facilities = safeJsonParse(hospital.facilities);
      hospital.consultation_modes = safeJsonParse(hospital.consultation_modes);
      hospital.directions_url = `https://www.google.com/maps/dir/?api=1&destination=${hospital.lat},${hospital.lng}`;

      // Fetch clinical departments
      const deptStmt = db.prepare('SELECT * FROM departments WHERE hospital_id = ? ORDER BY name ASC');
      hospital.departments = deptStmt.all(hospitalId);

      // Fetch clinicians / doctors
      const docStmt = db.prepare('SELECT * FROM doctors WHERE hospital_id = ? ORDER BY name ASC');
      const doctors = docStmt.all(hospitalId);
      hospital.doctors = doctors.map(doc => ({
        ...doc,
        slots: safeJsonParse(doc.slots)
      }));

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, hospital }));
    } catch (err) {
      console.error('Error fetching hospital:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to fetch hospital details' }));
    }
    return true;
  }

  // 3. GET /api/hospitals — List & Filter Hospitals
  if (req.method === 'GET' && pathname === '/api/hospitals') {
    try {
      const q = (query.q || '').trim().toLowerCase();
      const state = (query.state || '').trim();
      const city = (query.city || '').trim();
      const area = (query.area || '').trim();
      const specialty = (query.specialty || '').trim().toLowerCase();
      const hospitalType = (query.type || '').trim();
      const emergencyOnly = query.emergency === 'true' || query.emergency === '1';
      const onboardedOnly = query.onboarded === 'true' || query.onboarded === '1';
      const userLat = query.lat ? parseFloat(query.lat) : null;
      const userLng = query.lng ? parseFloat(query.lng) : null;
      const radiusKm = query.radius ? parseFloat(query.radius) : null;
      const sort = query.sort || (userLat && userLng ? 'distance' : 'name');

      // Fetch all hospitals
      let sql = 'SELECT * FROM hospitals WHERE 1=1';
      const params = [];

      if (city && city !== 'All Cities') {
        // Resilient city matching (exact, substring, or compound names like 'Guntur / Vijayawada')
        sql += ' AND (LOWER(city) = LOWER(?) OR LOWER(city) LIKE ? OR LOWER(?) LIKE \'%\' || LOWER(city) || \'%\')';
        params.push(city, `%${city}%`, city);

        // If state is also provided, enforce state match unless stale state param conflicts with valid city
        if (state && state !== 'All States') {
          const cleanState = state.replace(/\s*\(NCT\)/i, '').trim();
          sql += ' AND (LOWER(state) = LOWER(?) OR LOWER(state) LIKE ? OR LOWER(?) LIKE \'%\' || LOWER(state) || \'%\' OR NOT EXISTS (SELECT 1 FROM hospitals WHERE (LOWER(city) = LOWER(?) OR LOWER(city) LIKE ?) AND (LOWER(state) = LOWER(?) OR LOWER(state) LIKE ?)))';
          params.push(cleanState, `%${cleanState}%`, cleanState, city, `%${city}%`, cleanState, `%${cleanState}%`);
        }
      } else if (state && state !== 'All States') {
        const cleanState = state.replace(/\s*\(NCT\)/i, '').trim();
        sql += ' AND (LOWER(state) = LOWER(?) OR LOWER(state) LIKE ? OR LOWER(?) LIKE \'%\' || LOWER(state) || \'%\')';
        params.push(cleanState, `%${cleanState}%`, cleanState);
      }

      if (area) {
        sql += ' AND LOWER(area) LIKE LOWER(?)';
        params.push(`%${area}%`);
      }
      if (hospitalType) {
        sql += ' AND LOWER(hospital_type) = LOWER(?)';
        params.push(hospitalType);
      }
      if (onboardedOnly) {
        sql += ' AND is_onboarded = 1';
      }

      const stmt = db.prepare(sql);
      let rows = stmt.all(...params);

      // In-memory enrichment & fine filtering
      const enriched = [];
      const deptStmt = db.prepare('SELECT name FROM departments WHERE hospital_id = ?');
      const docStmt = db.prepare('SELECT specialty FROM doctors WHERE hospital_id = ?');

      for (const h of rows) {
        const facilities = safeJsonParse(h.facilities);
        const accreditations = safeJsonParse(h.accreditations);
        const consultation_modes = safeJsonParse(h.consultation_modes);

        // Filter emergency
        if (emergencyOnly) {
          const hasEmergency = facilities.some(f =>
            (f.name && f.name.toLowerCase().includes('emergency')) ||
            (f.name && f.name.toLowerCase().includes('trauma'))
          );
          if (!hasEmergency && !h.emergency_phone) continue;
        }

        // Fetch specialties for keyword search
        const depts = deptStmt.all(h.id).map(d => d.name);
        const specs = docStmt.all(h.id).map(d => d.specialty);
        const allSpecialties = Array.from(new Set([...depts, ...specs]));

        // Filter by specialty
        if (specialty) {
          const matchSpec = allSpecialties.some(s => s.toLowerCase().includes(specialty));
          if (!matchSpec) continue;
        }

        // Search keyword filter (name, area, city, state, or specialty)
        if (q) {
          const nameMatch = h.name.toLowerCase().includes(q);
          const areaMatch = h.area.toLowerCase().includes(q);
          const cityMatch = h.city.toLowerCase().includes(q);
          const stateMatch = h.state.toLowerCase().includes(q);
          const specMatch = allSpecialties.some(s => s.toLowerCase().includes(q));
          if (!nameMatch && !areaMatch && !cityMatch && !stateMatch && !specMatch) {
            continue;
          }
        }

        // Compute distance
        let distanceKm = null;
        if (userLat !== null && userLng !== null && !isNaN(userLat) && !isNaN(userLng)) {
          distanceKm = calculateHaversineDistance(userLat, userLng, h.lat, h.lng);
          if (radiusKm && distanceKm > radiusKm) {
            continue;
          }
        }

        enriched.push({
          ...h,
          distance_km: distanceKm,
          estimated_travel_min: distanceKm !== null ? Math.round(distanceKm * 2.5 + 5) : null,
          directions_url: `https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`,
          facilities,
          accreditations,
          consultation_modes,
          specialties: allSpecialties
        });
      }

      // Sorting
      if (sort === 'distance' && userLat !== null) {
        enriched.sort((a, b) => (a.distance_km || 99999) - (b.distance_km || 99999));
      } else if (sort === 'onboarded') {
        enriched.sort((a, b) => b.is_onboarded - a.is_onboarded || a.name.localeCompare(b.name));
      } else {
        enriched.sort((a, b) => a.name.localeCompare(b.name));
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        count: enriched.length,
        user_coordinates: userLat !== null && userLng !== null ? { lat: userLat, lng: userLng } : null,
        hospitals: enriched
      }));
    } catch (err) {
      console.error('Error listing hospitals:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to retrieve hospitals' }));
    }
    return true;
  }

  return false;
}

module.exports = {
  handleHospitalRoutes,
  calculateHaversineDistance
};
