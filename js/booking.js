/**
 * WaitEase — Consultation Booking & Patient Flow Engine
 * Manages hospital selection, department & doctor filtering, slot availability,
 * draft state persistence, field validation, review step, and simulated token confirmation.
 */

document.addEventListener("DOMContentLoaded", function () {
  initBookingEngine();
});

function initBookingEngine() {
  const form = document.getElementById("consultationBookingForm");
  if (!form) return;

  const urlParams = new URLSearchParams(window.location.search);
  const paramHospitalId = urlParams.get("hospital") || urlParams.get("id");
  const paramDoctorId = urlParams.get("doctor");
  const paramDeptId = urlParams.get("dept");

  // Determine active hospital
  let hospital = null;
  if (paramHospitalId) {
    hospital = WaitEaseState.getHospital(paramHospitalId);
    WaitEaseState.setActiveHospitalId(hospital.id);
  } else {
    hospital = WaitEaseState.getHospital(WaitEaseState.getActiveHospitalId());
  }

  // Restore draft booking if user just logged in or registered
  const draftBooking = WaitEaseState.getDraftBooking();

  // Populate Hospital Context Banner
  renderBookingHospitalHeader(hospital);

  // Populate Form Selectors
  populateHospitalSelector(hospital ? hospital.id : null);
  populateDepartmentSelector(hospital, draftBooking ? draftBooking.departmentId : paramDeptId);
  populateDoctorSelector(hospital, draftBooking ? draftBooking.doctorId : paramDoctorId);

  // Set default date options
  initDateOptions(draftBooking ? draftBooking.slotDate : null);
  initSlotSelector(hospital, draftBooking ? draftBooking.doctorId || paramDoctorId : null, draftBooking ? draftBooking.slotTime : null);

  // Restore patient fields if available
  const authUser = WaitEaseState.getAuthUser();
  const nameInput = document.getElementById("patientFullName");
  const phoneInput = document.getElementById("patientPhone");
  const ageInput = document.getElementById("patientAge");

  if (nameInput) {
    nameInput.value = (draftBooking && draftBooking.patientName) || (authUser && authUser.name) || "Rahul Sharma";
  }
  if (phoneInput) {
    phoneInput.value = (draftBooking && draftBooking.patientPhone) || (authUser && authUser.phone) || "+91 98765 43210";
  }
  if (ageInput) {
    ageInput.value = (draftBooking && draftBooking.patientAge) || "34";
  }

  // Event Listeners for Dynamic Updates
  const hospitalSelect = document.getElementById("bookingHospitalSelect");
  if (hospitalSelect) {
    hospitalSelect.addEventListener("change", function (e) {
      const selectedHosp = WaitEaseState.getHospital(e.target.value);
      WaitEaseState.setActiveHospitalId(selectedHosp.id);
      renderBookingHospitalHeader(selectedHosp);
      populateDepartmentSelector(selectedHosp);
      populateDoctorSelector(selectedHosp);
      updateDoctorPreview(selectedHosp);
    });
  }

  const deptSelect = document.getElementById("bookingDeptSelect");
  if (deptSelect) {
    deptSelect.addEventListener("change", function (e) {
      const currentHosp = WaitEaseState.getHospital(document.getElementById("bookingHospitalSelect").value);
      populateDoctorSelector(currentHosp, null, e.target.value);
      updateDoctorPreview(currentHosp);
    });
  }

  const docSelect = document.getElementById("bookingDoctorSelect");
  if (docSelect) {
    docSelect.addEventListener("change", function () {
      const currentHosp = WaitEaseState.getHospital(document.getElementById("bookingHospitalSelect").value);
      updateDoctorPreview(currentHosp);
      initSlotSelector(currentHosp, docSelect.value);
    });
  }

  // Step Review & Submission Handling
  const proceedToReviewBtn = document.getElementById("proceedToReviewBtn");
  const backToEditBtn = document.getElementById("backToEditBtn");
  const confirmBookingBtn = document.getElementById("confirmBookingBtn");

  if (proceedToReviewBtn) {
    proceedToReviewBtn.addEventListener("click", function (e) {
      e.preventDefault();
      if (validateBookingForm()) {
        showReviewStep();
      }
    });
  }

  if (backToEditBtn) {
    backToEditBtn.addEventListener("click", function (e) {
      e.preventDefault();
      document.getElementById("bookingStepForm").style.display = "block";
      document.getElementById("bookingStepReview").style.display = "none";
    });
  }

  if (confirmBookingBtn) {
    confirmBookingBtn.addEventListener("click", function (e) {
      e.preventDefault();
      submitConfirmedBooking();
    });
  }

  // Initial doctor preview update
  updateDoctorPreview(hospital);
}

// 1. Hospital Header in Booking
function renderBookingHospitalHeader(hospital) {
  const container = document.getElementById("bookingHospitalSummary");
  if (!container || !hospital) return;

  container.innerHTML = `
    <div class="booking-hosp-banner">
      <img src="${hospital.image}" alt="${hospital.name}" class="booking-hosp-thumb">
      <div class="booking-hosp-info">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="badge badge-ok">${hospital.accreditations[0] || "NABH Verified"}</span>
          <span class="badge badge-wait">Ahmedabad, Gujarat</span>
        </div>
        <h2 style="margin:4px 0 2px;font-size:1.35rem">${hospital.name}</h2>
        <p class="slate" style="font-size:13px;margin:0">📍 ${hospital.address}</p>
        <div style="display:flex;gap:12px;margin-top:6px;font-size:12.5px;color:var(--ink-700)">
          <span>📞 Verified: <strong>${hospital.phone}</strong></span>
          <span>🚨 24x7 Emergency: <strong>${hospital.emergencyPhone}</strong></span>
        </div>
      </div>
    </div>
  `;
}

// 2. Form Selectors Population
function populateHospitalSelector(selectedId) {
  const el = document.getElementById("bookingHospitalSelect");
  if (!el) return;
  const hospitals = WaitEaseState.getAllHospitals();
  el.innerHTML = hospitals.map(h => `
    <option value="${h.id}" ${h.id === selectedId ? "selected" : ""}>${h.name} (${h.locality.split(",")[0]})</option>
  `).join("");
}

function populateDepartmentSelector(hospital, selectedDeptId) {
  const el = document.getElementById("bookingDeptSelect");
  if (!el || !hospital) return;
  const depts = hospital.departments || [];
  el.innerHTML = `<option value="">-- All Departments --</option>` + depts.map(d => `
    <option value="${d.name}" ${d.name === selectedDeptId || d.id === selectedDeptId ? "selected" : ""}>${d.name} (${d.floor})</option>
  `).join("");
}

function populateDoctorSelector(hospital, selectedDoctorId, filterDeptName) {
  const el = document.getElementById("bookingDoctorSelect");
  if (!el || !hospital) return;

  let docs = hospital.doctors || [];
  if (filterDeptName && filterDeptName !== "") {
    docs = docs.filter(d => d.specialty.toLowerCase().includes(filterDeptName.toLowerCase()) || filterDeptName.toLowerCase().includes(d.specialty.toLowerCase()));
    if (docs.length === 0) docs = hospital.doctors; // fallback if general
  }

  el.innerHTML = docs.map(d => `
    <option value="${d.id}" ${d.id === selectedDoctorId ? "selected" : ""}>
      ${d.name} — ${d.specialty} (${d.room})
    </option>
  `).join("");
}

// 3. Doctor Details Preview Widget
function updateDoctorPreview(hospital) {
  const previewBox = document.getElementById("bookingDoctorPreview");
  const docSelect = document.getElementById("bookingDoctorSelect");
  if (!previewBox || !docSelect || !hospital) return;

  const doctorId = docSelect.value;
  const doctor = WaitEaseState.getDoctor(hospital.id, doctorId);
  if (!doctor) return;

  previewBox.innerHTML = `
    <div class="doc-preview-card">
      <img src="${doctor.avatar}" alt="${doctor.name}" class="doc-preview-avatar">
      <div class="doc-preview-meta">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px">
          <div>
            <strong style="font-size:1.1rem;color:var(--ink-900)">${doctor.name}</strong>
            <p style="color:var(--lavender-700);font-weight:700;font-size:13px;margin:2px 0">${doctor.specialty}</p>
            <p class="slate" style="font-size:12px;margin:0">${doctor.qualification} · ${doctor.experience}</p>
          </div>
          <span class="badge ${doctor.status.includes('OT') ? 'badge-wait' : 'badge-ok'}">
            ${doctor.statusBadge}
          </span>
        </div>
        <div class="doc-preview-stats">
          <div class="stat-pill">
            <span class="label">Consultation Room</span>
            <strong>${doctor.room}</strong>
          </div>
          <div class="stat-pill">
            <span class="label">Live Token Now</span>
            <strong>${doctor.currentQueueToken}</strong>
          </div>
          <div class="stat-pill">
            <span class="label">Patients Waiting</span>
            <strong>${doctor.peopleAhead} ahead</strong>
          </div>
          <div class="stat-pill">
            <span class="label">Est. Wait Range</span>
            <strong>${doctor.estimatedWait}</strong>
          </div>
        </div>
      </div>
    </div>
  `;
}

// 4. Date & Slots
function initDateOptions(selectedDate) {
  const dateContainer = document.getElementById("bookingDateButtons");
  if (!dateContainer) return;

  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const dayAfter = new Date();
  dayAfter.setDate(today.getDate() + 2);

  const formatDate = d => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

  const dates = [
    { label: "Today", sub: formatDate(today), val: "Today" },
    { label: "Tomorrow", sub: formatDate(tomorrow), val: "Tomorrow" },
    { label: formatDate(dayAfter), sub: "Walk-in & OPD", val: formatDate(dayAfter) }
  ];

  dateContainer.innerHTML = dates.map((d, i) => `
    <label class="date-chip-label ${i === 0 ? 'selected' : ''}">
      <input type="radio" name="slotDate" value="${d.val}" ${i === 0 ? 'checked' : ''} style="display:none">
      <strong>${d.label}</strong>
      <small>${d.sub}</small>
    </label>
  `).join("");

  dateContainer.querySelectorAll(".date-chip-label").forEach(label => {
    label.addEventListener("click", function () {
      dateContainer.querySelectorAll(".date-chip-label").forEach(l => l.classList.remove("selected"));
      label.classList.add("selected");
    });
  });
}

function initSlotSelector(hospital, doctorId, selectedSlot) {
  const slotContainer = document.getElementById("bookingTimeSlots");
  if (!slotContainer) return;

  let slots = ["09:00 AM", "09:30 AM", "10:15 AM", "11:00 AM", "11:45 AM", "02:30 PM", "03:15 PM", "04:30 PM", "05:15 PM"];
  if (hospital && doctorId) {
    const doc = WaitEaseState.getDoctor(hospital.id, doctorId);
    if (doc && doc.slots) slots = doc.slots;
  }

  slotContainer.innerHTML = slots.map((s, idx) => `
    <label class="slot-pill ${(s === selectedSlot || idx === 0) ? 'selected' : ''}">
      <input type="radio" name="slotTime" value="${s}" ${(s === selectedSlot || idx === 0) ? 'checked' : ''} style="display:none">
      <span>${s}</span>
    </label>
  `).join("");

  slotContainer.querySelectorAll(".slot-pill").forEach(pill => {
    pill.addEventListener("click", function () {
      slotContainer.querySelectorAll(".slot-pill").forEach(p => p.classList.remove("selected"));
      pill.classList.add("selected");
    });
  });
}

// 5. Validation
function validateBookingForm() {
  let isValid = true;
  const nameInput = document.getElementById("patientFullName");
  const phoneInput = document.getElementById("patientPhone");

  // Reset errors
  document.querySelectorAll(".field-error").forEach(el => el.textContent = "");
  document.querySelectorAll(".input-error").forEach(el => el.classList.remove("input-error"));

  if (!nameInput || !nameInput.value.trim()) {
    showFieldError("patientFullName", "Please enter the patient's full name.");
    isValid = false;
  }

  if (!phoneInput || !phoneInput.value.trim() || phoneInput.value.trim().length < 10) {
    showFieldError("patientPhone", "Please enter a valid 10-digit mobile number for consultation alerts.");
    isValid = false;
  }

  return isValid;
}

function showFieldError(fieldId, errorMsg) {
  const input = document.getElementById(fieldId);
  const errorEl = document.getElementById(fieldId + "Error");
  if (input) input.classList.add("input-error");
  if (errorEl) errorEl.textContent = errorMsg;
}

// 6. Review Step
function showReviewStep() {
  const currentHospId = document.getElementById("bookingHospitalSelect").value;
  const hospital = WaitEaseState.getHospital(currentHospId);
  const doctorId = document.getElementById("bookingDoctorSelect").value;
  const doctor = WaitEaseState.getDoctor(hospital.id, doctorId);
  const deptSelect = document.getElementById("bookingDeptSelect");
  const deptName = deptSelect.value || doctor.specialty;

  const dateRadio = document.querySelector('input[name="slotDate"]:checked');
  const slotDate = dateRadio ? dateRadio.value : "Today";

  const timeRadio = document.querySelector('input[name="slotTime"]:checked');
  const slotTime = timeRadio ? timeRadio.value : "10:15 AM";

  const modeRadio = document.querySelector('input[name="consultationType"]:checked');
  const consultationType = modeRadio ? modeRadio.value : "In-Person OPD Consultation";

  const patientName = document.getElementById("patientFullName").value.trim();
  const patientPhone = document.getElementById("patientPhone").value.trim();
  const patientAge = document.getElementById("patientAge").value.trim() || "34";
  const patientGender = document.getElementById("patientGender") ? document.getElementById("patientGender").value : "M";

  // Build draft payload
  const draftData = {
    hospitalId: hospital.id,
    hospitalName: hospital.name,
    doctorId: doctor.id,
    doctorName: doctor.name,
    departmentName: deptName,
    slotDate: slotDate,
    slotTime: slotTime,
    consultationType: consultationType,
    patientName: patientName,
    patientPhone: patientPhone,
    patientAge: patientAge,
    patientGender: patientGender,
    consultationFee: hospital.consultationModes && hospital.consultationModes[0] ? hospital.consultationModes[0].fee : "₹900"
  };

  WaitEaseState.setDraftBooking(draftData);

  // Populate Review Step UI
  const reviewContainer = document.getElementById("bookingReviewContent");
  if (reviewContainer) {
    reviewContainer.innerHTML = `
      <div class="review-box">
        <div class="review-section">
          <span class="kicker kicker-green">Selected Healthcare Facility</span>
          <h3 style="margin-top:4px">${hospital.name}</h3>
          <p class="slate" style="font-size:13px;margin:2px 0">📍 ${hospital.address}</p>
          <p style="font-size:12.5px;color:var(--lavender-700);font-weight:700">Verified Phone: ${hospital.phone}</p>
        </div>

        <div class="review-grid">
          <div class="review-item">
            <span class="review-label">Consulting Specialist</span>
            <strong>${doctor.name}</strong>
            <small class="text-muted">${doctor.specialty} · ${doctor.room}</small>
          </div>
          <div class="review-item">
            <span class="review-label">Appointment Time</span>
            <strong>${slotDate} at ${slotTime}</strong>
            <small class="badge badge-wait">Simulated Live Queue Slot</small>
          </div>
          <div class="review-item">
            <span class="review-label">Consultation Mode</span>
            <strong>${consultationType}</strong>
            <small class="text-muted">Estimated fee: ${draftData.consultationFee}</small>
          </div>
          <div class="review-item">
            <span class="review-label">Patient Details</span>
            <strong>${patientName} (${patientAge} / ${patientGender})</strong>
            <small class="text-muted">Mobile: ${patientPhone}</small>
          </div>
        </div>

        <div class="review-notice">
          ℹ️ <strong>Demo Phase Notice:</strong> Submitting this request will simulate a live consultation token, allocate your wait queue spot, and transition directly into My Visit.
        </div>
      </div>
    `;
  }

  document.getElementById("bookingStepForm").style.display = "none";
  document.getElementById("bookingStepReview").style.display = "block";
  window.scrollTo({ top: 100, behavior: "smooth" });
}

// 7. Submission & Confirmation
async function submitConfirmedBooking() {
  const draft = WaitEaseState.getDraftBooking();
  if (!draft) return;

  const confirmBtn = document.getElementById("confirmBookingBtn");
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = "Submitting Consultation Request...";
  }

  // Check authentication
  let user = null;
  if (typeof API !== "undefined") {
    try {
      user = await API.getMe();
    } catch (e) {}
  }

  if (!user) {
    // Preserve draft and redirect to sign in / register
    alert("Please sign in or create an account to submit your consultation request. Your selections will be preserved.");
    window.location.href = "login.html?returnTo=book-appointment.html";
    return;
  }

  const payload = {
    hospital_id: draft.hospitalId || "zydus-ahmedabad",
    department_id: draft.departmentId || null,
    doctor_id: draft.doctorId || null,
    slot_date: draft.slotDate,
    slot_time: draft.slotTime,
    consultation_type: draft.consultationType || "In-Person OPD Consultation",
    consultation_fee: draft.consultationFee || "₹500",
    symptoms: draft.symptoms || "",
    patient_name: draft.patientName || user.name,
    patient_phone: draft.patientPhone || user.phone,
    patient_age: draft.patientAge || 34,
    patient_gender: draft.patientGender || "M"
  };

  try {
    const res = await API.createConsultation(payload);
    const consultation = res.consultation;

    // Show Confirmation Modal / View
    const confirmContainer = document.getElementById("bookingStepConfirm");
    if (confirmContainer) {
      document.getElementById("bookingStepReview").style.display = "none";
      confirmContainer.style.display = "block";

      confirmContainer.innerHTML = `
        <div class="confirmation-card">
          <div class="confirmation-icon">✓</div>
          <span class="kicker kicker-green">Consultation Request Confirmed</span>
          <h2 style="font-size:1.8rem;margin:8px 0 4px">Status: <span class="token-highlight">${consultation.status}</span></h2>
          <p class="slate" style="font-size:14px;max-width:540px;margin:0 auto">
            Your consultation request has been saved for <strong>${consultation.hospital_name || 'Hospital'}</strong> on <strong>${consultation.slot_date} at ${consultation.slot_time}</strong>.
          </p>

          <div class="confirm-summary-pill" style="margin-top:20px">
            <div>
              <small class="text-muted">Visit ID</small>
              <div style="font-weight:800;color:var(--ink-800)">${consultation.id}</div>
            </div>
            <div>
              <small class="text-muted">Status</small>
              <div style="font-weight:800;color:var(--green-700)">${consultation.status}</div>
            </div>
            <div>
              <small class="text-muted">Queue Check-In</small>
              <div style="font-weight:800;color:var(--lavender-700)">Available upon arrival</div>
            </div>
          </div>

          <div class="confirm-actions" style="margin-top:24px">
            <a class="btn btn-primary btn-lg" href="my-visit.html?id=${encodeURIComponent(consultation.id)}">
              Proceed to My Visit (Check-In &amp; Queue) &rarr;
            </a>
            <a class="btn btn-secondary btn-lg" href="index.html#hospitals">
              Back to Hospitals Directory
            </a>
          </div>
        </div>
      `;
      window.scrollTo({ top: 100, behavior: "smooth" });
    } else {
      window.location.href = `my-visit.html?id=${encodeURIComponent(consultation.id)}`;
    }
  } catch (err) {
    alert("⚠️ " + (err.message || "Failed to book consultation. Please try again."));
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = "Confirm & Allocate Queue Token →";
    }
  }
}

if (typeof window !== "undefined") {
  window.submitConfirmedBooking = submitConfirmedBooking;
}
