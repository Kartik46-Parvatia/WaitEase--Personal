/**
 * WaitEase — State Management & Persistence Layer
 * Handles user location, active hospital selection, draft bookings, confirmed visits,
 * simulated authentication, and queue synchronisation across all WaitEase pages.
 */

const WaitEaseState = (function () {
  const STORAGE_KEYS = {
    USER_LOC: "waitease_user_location",
    SELECTED_CITY: "waitease_selected_city",
    SELECTED_AREA: "waitease_selected_area",
    ACTIVE_HOSPITAL_ID: "waitease_active_hospital_id",
    DRAFT_BOOKING: "waitease_draft_booking",
    ACTIVE_VISIT: "waitease_active_visit",
    AUTH_USER: "waitease_auth_user",
    NOTIFICATIONS: "waitease_notifications"
  };

  // Haversine formula to compute distance in km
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
    return (R * c).toFixed(1);
  }

  // Initial default visit state (matches original case study Token A-24, Dr. Mehta, Zydus Hospital)
  const DEFAULT_VISIT = {
    id: "VISIT-8024",
    hospitalId: "zydus-ahmedabad",
    hospitalName: "Zydus Hospital",
    hospitalLocality: "Thaltej, S.G. Highway, Ahmedabad",
    departmentName: "General Medicine",
    doctorId: "doc-anand-mehta",
    doctorName: "Dr. Anand Mehta",
    room: "Room 204, Floor 2",
    doctorStatus: "In Consultation",
    doctorStatusBadge: "Active · Room 204",
    token: "A-24",
    peopleAhead: 8,
    estimatedWaitMin: 18,
    estimatedWaitMax: 25,
    patientName: "Rahul Sharma",
    patientAge: 34,
    patientGender: "M",
    patientPhone: "+91 98765 43210",
    slotTime: "10:15 AM",
    slotDate: "Today",
    consultationType: "In-Person OPD Consultation",
    consultationFee: "₹900",
    status: "checked_in", // 'booked', 'checked_in', 'vitals_done', 'waiting', 'stepped_out', 'in_consult', 'done'
    checkInTime: "09:42 AM",
    steppedOut: false,
    stepOutReturnBy: null,
    stepOutHoldMin: 20,
    delayReason: "3 complex elder cases required extended review. Line moving steadily.",
    simulated: true
  };

  return {
    // City & Area
    getSelectedCity: function () {
      return localStorage.getItem(STORAGE_KEYS.SELECTED_CITY) || "ahmedabad";
    },
    setSelectedCity: function (cityId) {
      localStorage.setItem(STORAGE_KEYS.SELECTED_CITY, cityId);
    },
    getSelectedArea: function () {
      return localStorage.getItem(STORAGE_KEYS.SELECTED_AREA) || "All Areas";
    },
    setSelectedArea: function (area) {
      localStorage.setItem(STORAGE_KEYS.SELECTED_AREA, area);
    },

    // User Location
    getUserLocation: function () {
      try {
        const stored = localStorage.getItem(STORAGE_KEYS.USER_LOC);
        return stored ? JSON.parse(stored) : null;
      } catch (e) {
        return null;
      }
    },
    setUserLocation: function (coords) {
      localStorage.setItem(STORAGE_KEYS.USER_LOC, JSON.stringify(coords));
    },
    clearUserLocation: function () {
      localStorage.removeItem(STORAGE_KEYS.USER_LOC);
    },
    getDistanceToHospital: function (hospitalCoords) {
      const userLoc = this.getUserLocation();
      if (!userLoc || !userLoc.lat || !userLoc.lng || !hospitalCoords) return null;
      return calculateDistanceKm(userLoc.lat, userLoc.lng, hospitalCoords.lat, hospitalCoords.lng);
    },

    // Hospitals & Doctors
    getAllHospitals: function () {
      return window.WAITEASE_HOSPITALS || [];
    },
    getHospital: function (id) {
      const hospitals = this.getAllHospitals();
      if (!id) return hospitals[0] || null;
      return hospitals.find(h => h.id === id) || hospitals[0] || null;
    },
    getActiveHospitalId: function () {
      return localStorage.getItem(STORAGE_KEYS.ACTIVE_HOSPITAL_ID) || "zydus-ahmedabad";
    },
    setActiveHospitalId: function (id) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_HOSPITAL_ID, id);
    },
    getDoctor: function (hospitalId, doctorId) {
      const hospital = this.getHospital(hospitalId);
      if (!hospital || !hospital.doctors) return null;
      return hospital.doctors.find(d => d.id === doctorId) || hospital.doctors[0] || null;
    },

    // Draft Booking
    getDraftBooking: function () {
      try {
        const draft = localStorage.getItem(STORAGE_KEYS.DRAFT_BOOKING);
        return draft ? JSON.parse(draft) : null;
      } catch (e) {
        return null;
      }
    },
    setDraftBooking: function (data) {
      localStorage.setItem(STORAGE_KEYS.DRAFT_BOOKING, JSON.stringify(data));
    },
    clearDraftBooking: function () {
      localStorage.removeItem(STORAGE_KEYS.DRAFT_BOOKING);
    },

    // Confirmed Visit / Active Queue
    getActiveVisit: function () {
      try {
        const visit = localStorage.getItem(STORAGE_KEYS.ACTIVE_VISIT);
        if (visit) return JSON.parse(visit);
      } catch (e) {
        // Fall back to default
      }
      return DEFAULT_VISIT;
    },
    setActiveVisit: function (visit) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_VISIT, JSON.stringify(visit));
    },
    createVisitFromBooking: function (bookingData) {
      const hospital = this.getHospital(bookingData.hospitalId);
      const doctor = this.getDoctor(bookingData.hospitalId, bookingData.doctorId);

      const tokenLetter = hospital.name.charAt(0).toUpperCase();
      const randomNum = Math.floor(Math.random() * 40) + 10;
      const token = `${tokenLetter}-${randomNum}`;

      const newVisit = {
        id: "VISIT-" + Math.floor(1000 + Math.random() * 9000),
        hospitalId: hospital.id,
        hospitalName: hospital.name,
        hospitalLocality: hospital.locality,
        departmentName: bookingData.departmentName || (doctor ? doctor.specialty : "General Medicine"),
        doctorId: doctor ? doctor.id : "doc-gen",
        doctorName: doctor ? doctor.name : "Consulting Doctor",
        room: doctor ? doctor.room : "Room 101, Floor 1",
        doctorStatus: doctor ? doctor.status : "In Consultation",
        doctorStatusBadge: doctor ? doctor.statusBadge : "Active",
        token: token,
        peopleAhead: doctor ? doctor.peopleAhead : 5,
        estimatedWaitMin: 15,
        estimatedWaitMax: 30,
        patientName: bookingData.patientName || "Rahul Sharma",
        patientAge: bookingData.patientAge || 34,
        patientGender: bookingData.patientGender || "M",
        patientPhone: bookingData.patientPhone || "+91 98765 43210",
        slotTime: bookingData.slotTime || "11:00 AM",
        slotDate: bookingData.slotDate || "Today",
        consultationType: bookingData.consultationType || "In-Person OPD Consultation",
        consultationFee: bookingData.consultationFee || "₹900",
        status: "checked_in",
        checkInTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        steppedOut: false,
        stepOutReturnBy: null,
        stepOutHoldMin: 20,
        delayReason: "Standard patient evaluations in progress. Line moving on schedule.",
        simulated: true,
        createdTimestamp: Date.now()
      };

      this.setActiveVisit(newVisit);
      this.clearDraftBooking();
      return newVisit;
    },

    // Step-Out & Return Management
    stepOutPatient: function (holdMinutes) {
      const visit = this.getActiveVisit();
      const returnTime = new Date(Date.now() + (holdMinutes || 20) * 60000);
      visit.steppedOut = true;
      visit.stepOutHoldMin = holdMinutes || 20;
      visit.stepOutReturnBy = returnTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      visit.status = "stepped_out";
      this.setActiveVisit(visit);
      return visit;
    },
    rejoinPatient: function () {
      const visit = this.getActiveVisit();
      visit.steppedOut = false;
      visit.stepOutReturnBy = null;
      visit.status = "waiting";
      this.setActiveVisit(visit);
      return visit;
    },

    // Simulated Auth User
    getAuthUser: function () {
      try {
        const u = localStorage.getItem(STORAGE_KEYS.AUTH_USER);
        return u ? JSON.parse(u) : null;
      } catch (e) {
        return null;
      }
    },
    setAuthUser: function (user) {
      localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify(user));
    },
    signOutUser: function () {
      localStorage.removeItem(STORAGE_KEYS.AUTH_USER);
    }
  };
})();

if (typeof window !== "undefined") {
  window.WaitEaseState = WaitEaseState;
}
