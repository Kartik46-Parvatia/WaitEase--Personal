/**
 * WaitEase — Real-Time Queue Simulation & Visit Synchronization Engine
 * Keeps My Visit, Queue, Step-Out, Return, Progress, and Simple View synchronized
 * with the patient's active booking and hospital context.
 */

document.addEventListener("DOMContentLoaded", function () {
  initQueueSynchronizer();
});

function initQueueSynchronizer() {
  const visit = WaitEaseState.getActiveVisit();
  if (!visit) return;

  // 1. Populate All Common Placeholders Across Screens
  syncElementsText(".val-token", visit.token);
  syncElementsText(".val-doctor", visit.doctorName);
  syncElementsText(".val-hospital", visit.hospitalName);
  syncElementsText(".val-hospital-locality", visit.hospitalLocality || "Ahmedabad, Gujarat");
  syncElementsText(".val-dept", visit.departmentName);
  syncElementsText(".val-room", visit.room);
  syncElementsText(".val-people-ahead", visit.peopleAhead);
  syncElementsText(".val-wait-range", `${visit.estimatedWaitMin}–${visit.estimatedWaitMax} min`);
  syncElementsText(".val-patient-name", visit.patientName);
  syncElementsText(".val-patient-meta", `${visit.patientName} (${visit.patientAge || 34} ${visit.patientGender || 'M'})`);
  syncElementsText(".val-doctor-status", visit.doctorStatus);
  syncElementsText(".val-delay-reason", visit.delayReason);

  // 2. Step-Out Banner & Timer Logic
  const stepOutCard = document.getElementById("activeStepOutNotice");
  if (stepOutCard) {
    if (visit.steppedOut && visit.stepOutReturnBy) {
      stepOutCard.style.display = "block";
      const timerEl = document.getElementById("stepOutReturnTimer");
      if (timerEl) {
        timerEl.textContent = `Return by ${visit.stepOutReturnBy} (Hold active)`;
      }
    } else {
      stepOutCard.style.display = "none";
    }
  }

  // 3. Step-Out Action Binding (on step-out.html)
  const confirmStepOutBtn = document.getElementById("confirmStepOutBtn");
  if (confirmStepOutBtn) {
    confirmStepOutBtn.addEventListener("click", function (e) {
      e.preventDefault();
      const holdRadio = document.querySelector('input[name="holdDuration"]:checked');
      const holdMins = holdRadio ? parseInt(holdRadio.value, 10) : 20;
      WaitEaseState.stepOutPatient(holdMins);
      window.location.href = "return.html";
    });
  }

  // 4. Return / Rejoin Queue Action Binding (on return.html)
  const rejoinQueueBtn = document.getElementById("rejoinQueueBtn");
  if (rejoinQueueBtn) {
    rejoinQueueBtn.addEventListener("click", function (e) {
      e.preventDefault();
      WaitEaseState.rejoinPatient();
      window.location.href = "my-visit.html?rejoined=true";
    });
  }

  // 5. Staff Reception Hospital Switcher Sync (on staff.html & staff-analytics.html)
  initStaffHospitalSwitcher();
}

function syncElementsText(selector, text) {
  if (text === undefined || text === null) return;
  document.querySelectorAll(selector).forEach(el => {
    el.textContent = text;
  });
}

function initStaffHospitalSwitcher() {
  const switcher = document.getElementById("staffHospitalSelector");
  if (!switcher) return;

  const hospitals = WaitEaseState.getAllHospitals();
  const currentHospId = WaitEaseState.getActiveHospitalId();

  switcher.innerHTML = hospitals.map(h => `
    <option value="${h.id}" ${h.id === currentHospId ? "selected" : ""}>
      ${h.name} — ${h.locality.split(",")[0]}
    </option>
  `).join("");

  switcher.addEventListener("change", function (e) {
    WaitEaseState.setActiveHospitalId(e.target.value);
    const selectedH = WaitEaseState.getHospital(e.target.value);
    const labelEl = document.getElementById("staffHospitalHeaderName");
    if (labelEl) labelEl.textContent = selectedH.name;
    const addrEl = document.getElementById("staffHospitalHeaderLocality");
    if (addrEl) addrEl.textContent = selectedH.address;
  });
}
