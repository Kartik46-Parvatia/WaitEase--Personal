/**
 * WaitEase — Main Discovery & Full-Stack UI Engine
 * Controls location geolocation, national hospital search, API data rendering,
 * and live authentication state reflection.
 */

let currentUserLocation = null;
let currentAuthUser = null;
let isManualLocation = true; // Manual selection takes precedence over detected location
let activeAbortController = null;
let currentFetchSeq = 0;
let currentPage = 1;

// Dynamic state/city selector mapping across all 36 States & UTs
const CITIES_BY_STATE = {
  "Gujarat": ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar", "All Cities"],
  "Maharashtra": ["Mumbai", "Pune", "Nagpur", "Nashik", "All Cities"],
  "Delhi": ["New Delhi", "Central Delhi", "South Delhi", "All Cities"],
  "Karnataka": ["Bengaluru", "Mysuru", "Mangaluru", "All Cities"],
  "Tamil Nadu": ["Vellore", "Chennai", "Coimbatore", "Madurai", "All Cities"],
  "Telangana": ["Hyderabad", "Warangal", "All Cities"],
  "West Bengal": ["Kolkata", "Siliguri", "Durgapur", "All Cities"],
  "Uttar Pradesh": ["Lucknow", "Noida", "Varanasi", "Kanpur", "All Cities"],
  "Rajasthan": ["Jaipur", "Jodhpur", "Udaipur", "All Cities"],
  "Kerala": ["Kochi", "Thiruvananthapuram", "Kozhikode", "All Cities"],
  "Chandigarh": ["Chandigarh", "All Cities"],
  "Odisha": ["Bhubaneswar", "Cuttack", "Rourkela", "All Cities"],
  "Madhya Pradesh": ["Bhopal", "Indore", "Gwalior", "All Cities"],
  "Bihar": ["Patna", "Gaya", "Muzaffarpur", "All Cities"],
  "Assam": ["Guwahati", "Dibrugarh", "Silchar", "All Cities"],
  "Goa": ["Bambolim", "Panaji", "Margao", "All Cities"],
  "Jammu & Kashmir": ["Srinagar", "Jammu", "All Cities"],
  "Puducherry": ["Puducherry", "All Cities"],
  "Uttarakhand": ["Rishikesh", "Dehradun", "Haridwar", "All Cities"],
  "Jharkhand": ["Ranchi", "Jamshedpur", "Dhanbad", "All Cities"],
  "Chhattisgarh": ["Raipur", "Bhilai", "Bilaspur", "All Cities"],
  "Himachal Pradesh": ["Shimla", "Dharamshala", "All Cities"],
  "Andhra Pradesh": ["Vijayawada", "Guntur", "Visakhapatnam", "All Cities"],
  "Meghalaya": ["Shillong", "All Cities"],
  "Tripura": ["Agartala", "All Cities"],
  "Manipur": ["Imphal", "All Cities"],
  "Mizoram": ["Aizawl", "All Cities"],
  "Nagaland": ["Kohima", "Dimapur", "All Cities"],
  "Sikkim": ["Gangtok", "All Cities"],
  "Arunachal Pradesh": ["Naharlagun", "Itanagar", "All Cities"],
  "Andaman & Nicobar Islands": ["Port Blair", "All Cities"],
  "Ladakh": ["Leh", "All Cities"],
  "Dadra & Nagar Haveli and Daman & Diu": ["Silvassa", "Daman", "Diu", "All Cities"],
  "Lakshadweep": ["Kavaratti", "All Cities"],
  "Haryana": ["Gurugram", "Faridabad", "Panipat", "All Cities"],
  "Punjab": ["Mohali", "Amritsar", "Ludhiana", "All Cities"],
  "All States": [
    "All Cities",
    "Ahmedabad", "Mumbai", "New Delhi", "Bengaluru", "Vellore", "Hyderabad",
    "Kolkata", "Lucknow", "Jaipur", "Kochi", "Chandigarh", "Bhubaneswar",
    "Bhopal", "Patna", "Guwahati", "Bambolim", "Srinagar", "Puducherry",
    "Rishikesh", "Ranchi", "Raipur", "Shimla", "Vijayawada", "Guntur",
    "Shillong", "Agartala", "Imphal", "Aizawl", "Kohima", "Gangtok",
    "Naharlagun", "Port Blair", "Leh", "Silvassa", "Kavaratti", "Gurugram", "Mohali",
    "Surat", "Vadodara", "Rajkot", "Pune", "Chennai", "Noida", "Indore"
  ]
};

const CITY_TO_STATE = {
  "Ahmedabad": "Gujarat",
  "Surat": "Gujarat",
  "Vadodara": "Gujarat",
  "Rajkot": "Gujarat",
  "Gandhinagar": "Gujarat",
  "Mumbai": "Maharashtra",
  "Pune": "Maharashtra",
  "Nagpur": "Maharashtra",
  "Nashik": "Maharashtra",
  "New Delhi": "Delhi",
  "Central Delhi": "Delhi",
  "South Delhi": "Delhi",
  "Bengaluru": "Karnataka",
  "Mysuru": "Karnataka",
  "Mangaluru": "Karnataka",
  "Vellore": "Tamil Nadu",
  "Chennai": "Tamil Nadu",
  "Coimbatore": "Tamil Nadu",
  "Madurai": "Tamil Nadu",
  "Hyderabad": "Telangana",
  "Warangal": "Telangana",
  "Kolkata": "West Bengal",
  "Siliguri": "West Bengal",
  "Durgapur": "West Bengal",
  "Lucknow": "Uttar Pradesh",
  "Noida": "Uttar Pradesh",
  "Varanasi": "Uttar Pradesh",
  "Kanpur": "Uttar Pradesh",
  "Jaipur": "Rajasthan",
  "Jodhpur": "Rajasthan",
  "Udaipur": "Rajasthan",
  "Kochi": "Kerala",
  "Thiruvananthapuram": "Kerala",
  "Kozhikode": "Kerala",
  "Chandigarh": "Chandigarh",
  "Bhubaneswar": "Odisha",
  "Cuttack": "Odisha",
  "Rourkela": "Odisha",
  "Bhopal": "Madhya Pradesh",
  "Indore": "Madhya Pradesh",
  "Gwalior": "Madhya Pradesh",
  "Patna": "Bihar",
  "Gaya": "Bihar",
  "Muzaffarpur": "Bihar",
  "Guwahati": "Assam",
  "Dibrugarh": "Assam",
  "Silchar": "Assam",
  "Bambolim": "Goa",
  "Panaji": "Goa",
  "Margao": "Goa",
  "Srinagar": "Jammu & Kashmir",
  "Jammu": "Jammu & Kashmir",
  "Puducherry": "Puducherry",
  "Rishikesh": "Uttarakhand",
  "Dehradun": "Uttarakhand",
  "Haridwar": "Uttarakhand",
  "Ranchi": "Jharkhand",
  "Jamshedpur": "Jharkhand",
  "Dhanbad": "Jharkhand",
  "Raipur": "Chhattisgarh",
  "Bhilai": "Chhattisgarh",
  "Bilaspur": "Chhattisgarh",
  "Shimla": "Himachal Pradesh",
  "Dharamshala": "Himachal Pradesh",
  "Vijayawada": "Andhra Pradesh",
  "Guntur": "Andhra Pradesh",
  "Visakhapatnam": "Andhra Pradesh",
  "Shillong": "Meghalaya",
  "Agartala": "Tripura",
  "Imphal": "Manipur",
  "Aizawl": "Mizoram",
  "Kohima": "Nagaland",
  "Dimapur": "Nagaland",
  "Gangtok": "Sikkim",
  "Naharlagun": "Arunachal Pradesh",
  "Itanagar": "Arunachal Pradesh",
  "Port Blair": "Andaman & Nicobar Islands",
  "Leh": "Ladakh",
  "Silvassa": "Dadra & Nagar Haveli and Daman & Diu",
  "Daman": "Dadra & Nagar Haveli and Daman & Diu",
  "Diu": "Dadra & Nagar Haveli and Daman & Diu",
  "Kavaratti": "Lakshadweep",
  "Gurugram": "Haryana",
  "Faridabad": "Haryana",
  "Panipat": "Haryana",
  "Mohali": "Punjab",
  "Amritsar": "Punjab",
  "Ludhiana": "Punjab"
};

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

document.addEventListener("DOMContentLoaded", async function () {
  await initAuthState();
  initLocationBar();
  initHospitalDirectory();
  fetchHospitals();
});

// 1. Auth State Reflection
async function initAuthState() {
  try {
    currentAuthUser = await API.getMe();
  } catch (e) {
    currentAuthUser = null;
  }

  const welcomeBanner = document.getElementById("welcomeBanner");
  const locPromptBanner = document.getElementById("locationPromptBanner");
  const navAuthArea = document.getElementById("navAuthArea");
  const navNotifBadge = document.getElementById("navNotifBadge");

  if (!currentAuthUser) {
    // Visitor is signed out
    if (welcomeBanner) welcomeBanner.style.display = "block";
    if (navAuthArea) {
      navAuthArea.innerHTML = `
        <a class="btn btn-ghost" href="choose.html" title="Simplified view">Simple View</a>
        <a class="btn btn-secondary" href="login.html">Sign In</a>
        <a class="btn btn-primary" href="signup.html">Create Account</a>
      `;
    }
  } else {
    // Visitor is signed in
    if (welcomeBanner) welcomeBanner.style.display = "none";

    // Check if user has saved coordinates/city
    if (currentAuthUser.preferred_lat && currentAuthUser.preferred_lng) {
      currentUserLocation = {
        lat: currentAuthUser.preferred_lat,
        lng: currentAuthUser.preferred_lng
      };
      const locBtn = document.getElementById("useLocationBtn");
      if (locBtn) {
        locBtn.innerHTML = "📍 Location Saved";
        locBtn.classList.add("btn-active-loc");
      }
    } else if (locPromptBanner) {
      locPromptBanner.style.display = "block";
    }

    if (currentAuthUser.preferred_city) {
      const citySelect = document.getElementById("cityFilterSelect");
      if (citySelect) {
        let exists = Array.from(citySelect.options).some(o => o.value.toLowerCase() === currentAuthUser.preferred_city.toLowerCase());
        if (!exists) {
          citySelect.add(new Option(currentAuthUser.preferred_city, currentAuthUser.preferred_city, true, true));
        } else {
          citySelect.value = currentAuthUser.preferred_city;
        }
      }
    }

    // Set top navigation buttons for logged-in user
    if (navAuthArea) {
      let roleBadge = '';
      if (currentAuthUser.role === 'staff') {
        roleBadge = `<a class="btn btn-secondary" href="staff.html" style="font-size:12px;padding:6px 12px">Staff Desk</a>`;
      } else if (currentAuthUser.role === 'admin') {
        roleBadge = `<a class="btn btn-secondary" href="admin.html" style="font-size:12px;padding:6px 12px">Admin Panel</a>`;
      }

      navAuthArea.innerHTML = `
        ${roleBadge}
        <div style="font-size:13px;color:var(--ink-800);display:flex;align-items:center;gap:6px">
          <span style="font-weight:700">👋 ${currentAuthUser.name.split(' ')[0]}</span>
        </div>
        <button type="button" class="btn btn-ghost" id="signOutBtn" style="font-size:12px;padding:6px 12px">Sign Out</button>
      `;

      const signOutBtn = document.getElementById("signOutBtn");
      if (signOutBtn) {
        signOutBtn.addEventListener("click", () => API.logout());
      }
    }

    // Fetch unread notification count
    try {
      const notifRes = await API.getNotifications();
      if (notifRes && notifRes.unread_count > 0 && navNotifBadge) {
        navNotifBadge.textContent = notifRes.unread_count;
        navNotifBadge.style.display = "inline-block";
      }
    } catch (e) {}
  }
}

// 2. Location Bar & Geolocation Handling
function populateCities(selectedState, preselectedCity = null) {
  const citySelect = document.getElementById("cityFilterSelect");
  if (!citySelect) return;
  const cities = CITIES_BY_STATE[selectedState] || ["All Cities"];
  citySelect.innerHTML = cities.map(c => `<option value="${c}">${c}</option>`).join("");
  
  if (preselectedCity && cities.includes(preselectedCity)) {
    citySelect.value = preselectedCity;
  } else if (selectedState === "Gujarat") {
    citySelect.value = "Ahmedabad";
  } else if (selectedState === "Maharashtra") {
    citySelect.value = "Mumbai";
  } else if (selectedState === "Delhi") {
    citySelect.value = "New Delhi";
  } else if (selectedState === "Karnataka") {
    citySelect.value = "Bengaluru";
  } else if (cities.length > 0 && cities[0] !== "All Cities") {
    citySelect.value = cities[0];
  } else {
    citySelect.value = "All Cities";
  }
}

function initLocationBar() {
  const locBtn = document.getElementById("useLocationBtn");
  const bannerLocBtn = document.getElementById("bannerUseLocationBtn");
  const stateSelect = document.getElementById("stateFilterSelect");
  const citySelect = document.getElementById("cityFilterSelect");

  function triggerGeolocation() {
    if (!navigator.geolocation) {
      updateLocationStatus("Geolocation is not supported by your browser.", "error");
      return;
    }

    updateLocationStatus("Detecting your nearest location...", "loading");

    navigator.geolocation.getCurrentPosition(
      async function (position) {
        currentUserLocation = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        isManualLocation = false; // Geolocation detected
        currentPage = 1;

        updateLocationStatus("Location active · Distance & travel time calculated", "success");
        if (locBtn) {
          locBtn.innerHTML = "📍 Location Active";
          locBtn.classList.add("btn-active-loc");
        }

        const locPrompt = document.getElementById("locationPromptBanner");
        if (locPrompt) locPrompt.style.display = "none";

        // Save location to user profile if logged in
        if (currentAuthUser) {
          try {
            await API.updateLocation({
              lat: currentUserLocation.lat,
              lng: currentUserLocation.lng
            });
          } catch (e) {}
        }

        fetchHospitals();
      },
      function (error) {
        let msg = "Location permission denied. Showing directory listings.";
        if (error.code === error.TIMEOUT) msg = "Location request timed out. Showing directory listings.";
        updateLocationStatus(msg, "info");
        fetchHospitals();
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  }

  if (locBtn) locBtn.addEventListener("click", triggerGeolocation);
  if (bannerLocBtn) bannerLocBtn.addEventListener("click", triggerGeolocation);

  if (stateSelect) {
    stateSelect.addEventListener("change", function (e) {
      const selectedState = e.target.value;
      isManualLocation = true; // Manual city/state selection takes precedence over GPS
      currentPage = 1;

      if (locBtn) {
        locBtn.innerHTML = "📍 Use My Location";
        locBtn.classList.remove("btn-active-loc");
      }

      populateCities(selectedState);
      const chosenCity = citySelect ? citySelect.value : "";
      if (chosenCity && chosenCity !== "All Cities") {
        updateLocationStatus(`📍 Showing hospitals in ${chosenCity}, ${selectedState} (Manual Selection)`, "info");
      } else {
        updateLocationStatus(`📍 Showing hospitals in ${selectedState}`, "info");
      }
      fetchHospitals();
    });
  }

  if (citySelect) {
    citySelect.addEventListener("change", function (e) {
      const selectedCity = e.target.value;
      isManualLocation = true; // Manual city selection takes precedence over GPS
      currentPage = 1;

      if (locBtn) {
        locBtn.innerHTML = "📍 Use My Location";
        locBtn.classList.remove("btn-active-loc");
      }

      if (selectedCity && selectedCity !== "All Cities") {
        const mappedState = CITY_TO_STATE[selectedCity];
        if (mappedState && stateSelect && stateSelect.value !== mappedState) {
          stateSelect.value = mappedState;
        }
        updateLocationStatus(`📍 Showing hospitals in ${selectedCity}${mappedState ? ', ' + mappedState : ''} (Manual Selection)`, "info");
      } else {
        const currentState = stateSelect ? stateSelect.value : "All States";
        updateLocationStatus(`📍 Showing all hospitals in ${currentState}`, "info");
      }
      fetchHospitals();
    });
  }
}

function updateLocationStatus(message, type) {
  const el = document.getElementById("locationStatusText");
  if (!el) return;
  el.textContent = message;
  el.className = "location-status-text status-" + (type || "info");
}

function selectCityAndState(state, city) {
  const stateSelect = document.getElementById("stateFilterSelect");
  const citySelect = document.getElementById("cityFilterSelect");
  const locBtn = document.getElementById("useLocationBtn");

  if (locBtn) {
    locBtn.innerHTML = "📍 Use My Location";
    locBtn.classList.remove("btn-active-loc");
  }

  if (stateSelect && state) {
    stateSelect.value = state;
    populateCities(state, city);
  }
  if (citySelect && city) {
    citySelect.value = city;
  }

  isManualLocation = true;
  currentPage = 1;
  updateLocationStatus(`📍 Showing hospitals in ${city}${state && state !== 'All States' ? ', ' + state : ''} (Manual Selection)`, "info");
  fetchHospitals();
}

function resetAllFilters() {
  const searchInput = document.getElementById("hospitalSearchInput");
  const specialtyFilter = document.getElementById("specialtyFilterSelect");
  const emergencyCheck = document.getElementById("filterEmergencyOnly");
  const onboardedCheck = document.getElementById("filterOnboardedOnly");
  const sortBySelect = document.getElementById("sortHospitalsBy");

  if (searchInput) searchInput.value = "";
  if (specialtyFilter) specialtyFilter.value = "All Specialties";
  if (emergencyCheck) emergencyCheck.checked = false;
  if (onboardedCheck) onboardedCheck.checked = false;
  if (sortBySelect) sortBySelect.value = "distance";

  selectCityAndState("Gujarat", "Ahmedabad");
}

// 3. Hospital Directory Search & Filtering via Server API
function initHospitalDirectory() {
  const searchInput = document.getElementById("hospitalSearchInput");
  const specialtyFilter = document.getElementById("specialtyFilterSelect");
  const emergencyCheck = document.getElementById("filterEmergencyOnly");
  const onboardedCheck = document.getElementById("filterOnboardedOnly");
  const sortBySelect = document.getElementById("sortHospitalsBy");
  const searchSubmitBtn = document.getElementById("searchSubmitBtn");

  if (searchInput) {
    searchInput.addEventListener("input", debounce(() => {
      currentPage = 1;
      fetchHospitals();
    }, 300));
  }

  if (specialtyFilter) {
    specialtyFilter.addEventListener("change", () => {
      currentPage = 1;
      fetchHospitals();
    });
  }
  if (emergencyCheck) {
    emergencyCheck.addEventListener("change", () => {
      currentPage = 1;
      fetchHospitals();
    });
  }
  if (onboardedCheck) {
    onboardedCheck.addEventListener("change", () => {
      currentPage = 1;
      fetchHospitals();
    });
  }
  if (sortBySelect) {
    sortBySelect.addEventListener("change", () => {
      currentPage = 1;
      fetchHospitals();
    });
  }
  if (searchSubmitBtn) {
    searchSubmitBtn.addEventListener("click", () => {
      currentPage = 1;
      fetchHospitals();
    });
  }
}

async function fetchHospitals() {
  const container = document.getElementById("hospitalGrid");
  const countBadge = document.getElementById("hospitalResultsCount");
  const heading = document.getElementById("directoryHeading");
  if (!container) return;

  const searchInput = document.getElementById("hospitalSearchInput");
  const specialtyFilter = document.getElementById("specialtyFilterSelect");
  const stateSelect = document.getElementById("stateFilterSelect");
  const citySelect = document.getElementById("cityFilterSelect");
  const emergencyCheck = document.getElementById("filterEmergencyOnly");
  const onboardedCheck = document.getElementById("filterOnboardedOnly");
  const sortBySelect = document.getElementById("sortHospitalsBy");

  const q = searchInput ? searchInput.value.trim() : "";
  const specialty = specialtyFilter && specialtyFilter.value !== "All Specialties" ? specialtyFilter.value : "";
  const state = stateSelect && stateSelect.value !== "All States" ? stateSelect.value : "";
  const city = citySelect && citySelect.value !== "All Cities" ? citySelect.value : "";
  const emergency = emergencyCheck ? emergencyCheck.checked : false;
  const onboarded = onboardedCheck ? onboardedCheck.checked : false;
  const sort = sortBySelect ? sortBySelect.value : "distance";

  // Race condition management: sequence tracking & aborting stale requests
  const fetchSeq = ++currentFetchSeq;
  if (activeAbortController) {
    activeAbortController.abort();
  }
  activeAbortController = new AbortController();

  const params = {
    q,
    specialty,
    emergency: emergency ? '1' : '',
    onboarded: onboarded ? '1' : '',
    sort
  };

  // City and state parameter resolution
  if (city && city !== "All Cities") {
    params.city = city;
    if (state && state !== "All States") {
      params.state = state;
    } else if (CITY_TO_STATE[city]) {
      params.state = CITY_TO_STATE[city];
    }
  } else if (state && state !== "All States") {
    params.state = state;
  }

  // Only pass coordinates if detected by geolocation AND not overridden by manual city choice
  if (currentUserLocation && !isManualLocation) {
    params.lat = currentUserLocation.lat;
    params.lng = currentUserLocation.lng;
  }

  // Update directory heading
  if (heading) {
    if (city && city !== "All Cities") {
      heading.textContent = `Hospitals in ${city}`;
    } else if (state && state !== "All States") {
      heading.textContent = `Hospitals in ${state}`;
    } else {
      heading.textContent = "Hospitals in India";
    }
  }

  // Loading skeleton placeholder while request is in flight
  container.innerHTML = `
    <div class="loading-state-card" style="grid-column: 1 / -1; text-align:center; padding: 48px 24px;">
      <div style="font-size:2rem; animation: spin 1s linear infinite; display:inline-block; margin-bottom:12px;">⏳</div>
      <h3 style="font-size:1.15rem; font-weight:700; color:var(--text, #1e293b); margin-bottom:6px;">
        Loading hospitals in ${escapeHtml(city || state || "India")}...
      </h3>
      <p class="slate" style="font-size:0.9rem; color:var(--muted, #64748b);">Connecting to WaitEase National Hospital Directory</p>
    </div>
  `;

  try {
    const res = await API.getHospitals(params, { signal: activeAbortController.signal });
    
    // Discard outdated response if another request has since fired
    if (fetchSeq !== currentFetchSeq) {
      return;
    }

    const hospitals = res.hospitals || [];

    if (countBadge) {
      countBadge.textContent = `${hospitals.length} ${hospitals.length === 1 ? 'hospital' : 'hospitals'} found`;
    }

    renderHospitalCards(container, hospitals, { city, state, q, specialty });
  } catch (err) {
    if (err.name === 'AbortError') {
      // Expected when a stale request is cancelled by a newer city or filter selection
      return;
    }
    if (fetchSeq !== currentFetchSeq) {
      return;
    }
    renderErrorState(container, err);
  }
}

function renderErrorState(container, err) {
  const countBadge = document.getElementById("hospitalResultsCount");
  if (countBadge) {
    countBadge.textContent = "Error loading hospitals";
  }

  container.innerHTML = `
    <div class="empty-state-card error-card" style="grid-column: 1 / -1; border-top: 4px solid var(--coral-500, #ef4444);">
      <div class="empty-icon">⚠️</div>
      <h3>Could not load hospitals</h3>
      <p class="slate">${escapeHtml(err.message || 'Unable to connect to the hospital directory. Please check your network connection and try again.')}</p>
      <div class="empty-actions mt-3">
        <button type="button" class="btn btn-primary" id="retryFetchHospitalsBtn">🔄 Retry</button>
      </div>
    </div>
  `;

  document.getElementById("retryFetchHospitalsBtn")?.addEventListener("click", () => fetchHospitals());
}

function renderHospitalCards(container, hospitals, filterContext = {}) {
  const { city, state, q, specialty } = filterContext;

  if (hospitals.length === 0) {
    // City selected with no matching records
    if (city && city !== "All Cities") {
      const stateSuffix = state && state !== "All States" ? `, ${state}` : (CITY_TO_STATE[city] ? `, ${CITY_TO_STATE[city]}` : "");

      if (q || specialty) {
        container.innerHTML = `
          <div class="empty-state-card" style="grid-column: 1 / -1;">
            <div class="empty-icon">🔍</div>
            <h3>No hospitals match your search in ${escapeHtml(city)}</h3>
            <p class="slate">
              No hospital in <strong>${escapeHtml(city)}${escapeHtml(stateSuffix)}</strong> matched
              ${q ? `keyword "<strong>${escapeHtml(q)}</strong>"` : ''}
              ${q && specialty ? ' and ' : ''}
              ${specialty ? `specialty "<strong>${escapeHtml(specialty)}</strong>"` : ''}.
            </p>
            <div class="empty-actions mt-3" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
              <button type="button" class="btn btn-primary" id="clearCitySearchFiltersBtn">Clear Search &amp; Specialty</button>
              <button type="button" class="btn btn-secondary" id="browseAllCitiesBtn">Browse All Cities</button>
            </div>
          </div>
        `;

        document.getElementById("clearCitySearchFiltersBtn")?.addEventListener("click", () => {
          const searchInput = document.getElementById("hospitalSearchInput");
          const specialtyFilter = document.getElementById("specialtyFilterSelect");
          if (searchInput) searchInput.value = "";
          if (specialtyFilter) specialtyFilter.value = "All Specialties";
          currentPage = 1;
          fetchHospitals();
        });

        document.getElementById("browseAllCitiesBtn")?.addEventListener("click", () => {
          selectCityAndState("All States", "All Cities");
        });
        return;
      }

      container.innerHTML = `
        <div class="empty-state-card" style="grid-column: 1 / -1;">
          <div class="empty-icon">📍</div>
          <h3>Listings currently unavailable for ${escapeHtml(city)}</h3>
          <p class="slate">
            WaitEase currently does not have verified hospital listings in <strong>${escapeHtml(city)}${escapeHtml(stateSuffix)}</strong>.
            We are actively expanding coverage to accredited medical facilities in this city.
          </p>
          <div class="empty-actions mt-3" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary" id="viewAhmedabadBtn">View Ahmedabad Hospitals (8 Verified)</button>
            <button type="button" class="btn btn-secondary" id="viewMumbaiBtn">View Mumbai Hospitals (2 Verified)</button>
            <button type="button" class="btn btn-secondary" id="browseAllCitiesBtn">Browse All 36 States &amp; UTs</button>
          </div>
        </div>
      `;

      document.getElementById("viewAhmedabadBtn")?.addEventListener("click", () => {
        selectCityAndState("Gujarat", "Ahmedabad");
      });

      document.getElementById("viewMumbaiBtn")?.addEventListener("click", () => {
        selectCityAndState("Maharashtra", "Mumbai");
      });

      document.getElementById("browseAllCitiesBtn")?.addEventListener("click", () => {
        selectCityAndState("All States", "All Cities");
      });
      return;
    }

    // Generic empty state
    container.innerHTML = `
      <div class="empty-state-card" style="grid-column: 1 / -1;">
        <div class="empty-icon">🏥</div>
        <h3>No hospitals match your criteria</h3>
        <p class="slate">Try broadening your search term, clearing specialty filters, or selecting "All States".</p>
        <button type="button" class="btn btn-secondary mt-3" id="resetAllFiltersBtn">Reset All Filters</button>
      </div>
    `;
    document.getElementById("resetAllFiltersBtn")?.addEventListener("click", resetAllFilters);
    return;
  }

  container.innerHTML = hospitals.map(h => {
    const isOnboarded = h.is_onboarded === 1;

    // Distance & Travel Time Display
    let distanceBadge = `<span class="distance-pill distance-pill-muted">📍 ${h.area || h.city}</span>`;
    if (h.distance_km !== null && h.distance_km !== undefined) {
      const travelTimeStr = h.estimated_travel_min ? ` · ~${h.estimated_travel_min} min drive` : '';
      distanceBadge = `<span class="distance-pill"><span class="dot dot-pulse"></span> ${h.distance_km} km away${travelTimeStr}</span>`;
    }

    // Facilities Chips
    const facilities = (h.facilities || []).slice(0, 3).map(f => `
      <span class="facility-chip" title="${f.verified ? 'Verified facility' : ''}">
        <span>${f.icon || '✓'}</span> ${f.name}
      </span>
    `).join("");

    const specialtiesList = (h.specialties || []).slice(0, 3).join(" · ");

    return `
      <article class="hospital-card" data-hospital-id="${h.id}">
        <div class="hospital-card-img-wrap">
          <img src="${h.image || 'assets/hospitals/hospital-interior.jpg'}" alt="${h.name}" class="hospital-card-img" loading="lazy">
          ${isOnboarded 
            ? '<span class="hospital-verified-badge" style="background:#16a34a">✓ WaitEase Onboarded</span>' 
            : '<span class="hospital-verified-badge" style="background:#475569">Verified Directory Listing</span>'}
          <div class="hospital-img-overlay">
            <span class="img-caption-tag">${h.image_caption || 'Verified healthcare facility'}</span>
          </div>
        </div>

        <div class="hospital-card-body">
          <div class="hospital-card-header">
            <div>
              <div class="hospital-meta-row">
                ${distanceBadge}
                <span class="badge badge-ok">${h.hospital_type}</span>
                ${(h.accreditations || [])[0] ? `<span class="badge badge-wait">${h.accreditations[0]}</span>` : ''}
              </div>
              <h3 class="hospital-card-title">
                <a href="hospital.html?id=${encodeURIComponent(h.id)}">${h.name}</a>
              </h3>
              <p class="hospital-locality">📍 ${h.address}</p>
            </div>
          </div>

          <div class="hospital-specialties-strip">
            <span class="label">Specialties:</span>
            <span class="value">${specialtiesList || "Multi-Specialty Facility"}</span>
          </div>

          <div class="hospital-facilities-strip">
            ${facilities}
          </div>

          <div class="hospital-card-footer">
            <div class="hospital-opd-meta">
              <small class="text-muted">Emergency Line</small>
              <div class="opd-status-val" style="color:var(--coral-500);font-weight:700">${h.emergency_phone || '24x7 Available'}</div>
            </div>
            <div class="hospital-actions">
              <a class="btn btn-secondary" href="${h.directions_url}" target="_blank" rel="noopener" title="Get Directions">Directions ↗</a>
              <a class="btn btn-primary" href="hospital.html?id=${encodeURIComponent(h.id)}">
                ${isOnboarded ? 'View & Consult →' : 'View Facility →'}
              </a>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

function debounce(func, wait) {
  let timeout;
  return function () {
    const context = this, args = arguments;
    clearTimeout(timeout);
    timeout = setTimeout(function () {
      func.apply(context, args);
    }, wait);
  };
}
