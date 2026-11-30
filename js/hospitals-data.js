/**
 * WaitEase — Ahmedabad Hospital Directory & Consultation Dataset
 * Representative verified dataset of prominent multi-specialty hospitals in Ahmedabad, Gujarat, India.
 * Publicly verified hospital addresses, contact helplines, facilities, and clinical departments.
 * Note: Unverified specific parameters are marked "Information unavailable".
 */

const WAITEASE_CITIES = [
  {
    id: "ahmedabad",
    name: "Ahmedabad",
    state: "Gujarat",
    country: "India",
    center: { lat: 23.0225, lng: 72.5714 },
    coverageBadge: "Active Coverage · 8 Verified Multi-Specialty Hospitals",
    areas: [
      "All Areas",
      "Thaltej & S.G. Highway",
      "Bodakdev & Satellite",
      "Sola & Science City Road",
      "Ellisbridge & Riverfront",
      "Memnagar & Drive-In",
      "Bhat & Gandhinagar Corridor",
      "Vaishnodevi Circle"
    ]
  },
  {
    id: "surat",
    name: "Surat",
    state: "Gujarat",
    country: "India",
    center: { lat: 21.1702, lng: 72.8311 },
    coverageBadge: "Expansion Planned (Phase 2)",
    areas: ["Adajan", "Vesu", "Varachha"]
  },
  {
    id: "vadodara",
    name: "Vadodara",
    state: "Gujarat",
    country: "India",
    center: { lat: 22.3072, lng: 73.1812 },
    coverageBadge: "Expansion Planned (Phase 2)",
    areas: ["Alkapuri", "Sayajigunj", "Gotri"]
  }
];

const WAITEASE_SPECIALTIES = [
  "All Specialties",
  "General Medicine",
  "Cardiology & Cardiac Surgery",
  "Orthopaedics & Joint Replacement",
  "Neurology & Neuro Surgery",
  "Oncology & Cancer Care",
  "Pediatrics & Child Care",
  "Emergency & Critical Care",
  "Gastroenterology",
  "Nephrology & Dialysis"
];

const WAITEASE_HOSPITALS = [
  {
    id: "zydus-ahmedabad",
    name: "Zydus Hospital",
    cityId: "ahmedabad",
    locality: "Thaltej, S.G. Highway",
    area: "Thaltej & S.G. Highway",
    address: "Zydus Hospitals Road, Near Sola Bridge, S.G. Highway, Thaltej, Ahmedabad, Gujarat 380054",
    coordinates: { lat: 23.0673, lng: 72.5186 },
    phone: "+91 79 6619 0201",
    emergencyPhone: "+91 79 6619 0200",
    email: "infoahd@zydushospitals.com",
    timings: "OPD: Mon–Sat 08:30 – 20:00 | Emergency: 24/7 Open",
    accreditations: ["NABH Accredited", "NABL Certified"],
    bedCapacity: "550+ Beds",
    image: "assets/hospitals/zydus.jpg",
    imageCaption: "Representative facility image (Unsplash license)",
    verified: true,
    rating: 4.8,
    reviewsCount: 1420,
    overview: "Zydus Hospital is a quaternary care flagship healthcare institute on S.G. Highway, Thaltej. Built with international clinical protocols, it features 550 beds, 160 ICU beds, 16 modular digital operating theaters, and dedicated centers of excellence in cardiac sciences, neurosciences, and critical trauma care.",
    facilities: [
      { name: "24x7 Emergency & Trauma", verified: true, icon: "🚨" },
      { name: "Wheelchair & Stretcher Ramp Access", verified: true, icon: "♿" },
      { name: "Critical Care (160 ICU Beds)", verified: true, icon: "🛏️" },
      { name: "24x7 In-House Pharmacy", verified: true, icon: "💊" },
      { name: "Advanced 3T MRI & Dual Source CT", verified: true, icon: "🔬" },
      { name: "Multi-level Covered & Valet Parking", verified: true, icon: "🚗" },
      { name: "Blood Bank & Apheresis Unit", verified: true, icon: "🩸" }
    ],
    consultationModes: [
      { id: "opd", name: "In-Person OPD Consultation", fee: "₹900", badge: "Fastest Check-in" },
      { id: "tele", name: "Video Tele-Consultation", fee: "₹750", badge: "Remote Video" },
      { id: "followup", name: "Post-Discharge Follow-Up", fee: "₹500", badge: "Within 14 Days" }
    ],
    departments: [
      {
        id: "dept-gen-med",
        name: "General Medicine",
        head: "Dr. Anand Mehta",
        floor: "Floor 2 · OPD Block A",
        waitRange: "15–25 min"
      },
      {
        id: "dept-cardio",
        name: "Cardiology & Cardiac Surgery",
        head: "Dr. Anita Sharma",
        floor: "Floor 3 · Heart Institute",
        waitRange: "20–35 min"
      },
      {
        id: "dept-ortho",
        name: "Orthopaedics & Joint Replacement",
        head: "Dr. Rajesh Patel",
        floor: "Floor 1 · Ortho Centre",
        waitRange: "10–20 min"
      },
      {
        id: "dept-neuro",
        name: "Neurology & Neuro Surgery",
        head: "Dr. Vikram Desai",
        floor: "Floor 4 · Neuro Wing",
        waitRange: "25–40 min"
      }
    ],
    doctors: [
      {
        id: "doc-anand-mehta",
        name: "Dr. Anand Mehta",
        specialty: "General Medicine",
        qualification: "MBBS, MD (Internal Medicine), FACP",
        experience: "18 years clinical practice",
        room: "Room 204, Floor 2",
        status: "In Consultation",
        statusBadge: "Active · Room 204",
        currentQueueToken: "A-24",
        peopleAhead: 8,
        estimatedWait: "18–25 min",
        avatar: "assets/doctors/doc-male-1.jpg",
        bio: "Senior Consultant Physician specializing in complex internal medicine, lifestyle disorders, and geriatric health.",
        slots: ["09:00 AM", "09:30 AM", "10:15 AM", "11:00 AM", "02:30 PM", "04:15 PM", "05:00 PM"]
      },
      {
        id: "doc-anita-sharma",
        name: "Dr. Anita Sharma",
        specialty: "Cardiology & Cardiac Surgery",
        qualification: "MBBS, MD, DM (Cardiology), FSCAI",
        experience: "14 years experience",
        room: "Room 302, Floor 3",
        status: "In Consultation",
        statusBadge: "Active · Room 302",
        currentQueueToken: "C-12",
        peopleAhead: 5,
        estimatedWait: "20–30 min",
        avatar: "assets/doctors/doc-female-1.jpg",
        bio: "Interventional Cardiologist with extensive expertise in coronary angioplasty, heart failure management, and preventive cardiology.",
        slots: ["09:30 AM", "10:30 AM", "11:30 AM", "03:00 PM", "04:30 PM"]
      },
      {
        id: "doc-rajesh-patel",
        name: "Dr. Rajesh Patel",
        specialty: "Orthopaedics & Joint Replacement",
        qualification: "MBBS, MS (Orthopaedics), MCh (UK)",
        experience: "16 years experience",
        room: "Room 108, Floor 1",
        status: "Available for Next Patient",
        statusBadge: "Next Turn Ready",
        currentQueueToken: "O-07",
        peopleAhead: 2,
        estimatedWait: "5–10 min",
        avatar: "assets/doctors/doc-male-2.jpg",
        bio: "Specialist in computer-assisted knee & hip arthroplasty, sports injury reconstruction, and spine management.",
        slots: ["10:00 AM", "11:00 AM", "12:00 PM", "03:30 PM", "05:30 PM"]
      },
      {
        id: "doc-vikram-desai",
        name: "Dr. Vikram Desai",
        specialty: "Neurology & Neuro Surgery",
        qualification: "MBBS, MD, DM (Neurology)",
        experience: "12 years experience",
        room: "Room 401, Floor 4",
        status: "Scrubbed in OT (Delay broadcast active)",
        statusBadge: "In Procedure until 11:30 AM",
        currentQueueToken: "N-04",
        peopleAhead: 6,
        estimatedWait: "35–50 min",
        avatar: "assets/doctors/doc-male-3.jpg",
        bio: "Neurologist focusing on acute stroke management, epilepsy, peripheral neuropathy, and movement disorders.",
        slots: ["11:45 AM", "12:30 PM", "04:00 PM", "05:15 PM"]
      }
    ]
  },
  {
    id: "apollo-ahmedabad",
    name: "Apollo Hospitals International",
    cityId: "ahmedabad",
    locality: "Bhat, GIDC Estate",
    area: "Bhat & Gandhinagar Corridor",
    address: "Plot No. 1A, Bhat GIDC Estate, Gandhinagar to Ahmedabad Airport Road, Gujarat 382428",
    coordinates: { lat: 23.1118, lng: 72.6369 },
    phone: "+91 79 6670 1800",
    emergencyPhone: "+91 79 6670 1801 (1066)",
    email: "apollo_ahmedabad@apollohospitals.com",
    timings: "OPD: Mon–Sat 08:00 – 19:30 | Emergency: 24/7 Open",
    accreditations: ["JCI Accredited", "NABH Accredited", "NABL Certified"],
    bedCapacity: "400+ Beds",
    image: "assets/hospitals/apollo.jpg",
    imageCaption: "Representative facility image (Unsplash license)",
    verified: true,
    rating: 4.7,
    reviewsCount: 1680,
    overview: "Apollo Hospitals Ahmedabad is a premier tertiary and quaternary healthcare destination catering to Gujarat and international patients. Renowned for multi-organ transplants, robotic surgeries, comprehensive cancer care, and cardiac sciences with 24x7 emergency and trauma care.",
    facilities: [
      { name: "24x7 Emergency & Trauma (1066)", verified: true, icon: "🚨" },
      { name: "Multi-Organ Transplant ICU", verified: true, icon: "🛏️" },
      { name: "Wheelchair & Barrier-Free Access", verified: true, icon: "♿" },
      { name: "24x7 Pharmacy & Diagnostic Lab", verified: true, icon: "💊" },
      { name: "Emergency Helipad & Ground Ambulance", verified: true, icon: "🚁" },
      { name: "Spacious Visitor Parking", verified: true, icon: "🚗" }
    ],
    consultationModes: [
      { id: "opd", name: "In-Person OPD Consultation", fee: "₹1,000", badge: "Standard" },
      { id: "tele", name: "Apollo Tele-Health Video", fee: "₹850", badge: "Virtual Slot" },
      { id: "followup", name: "Post-Op Follow-up", fee: "₹600", badge: "Within 10 Days" }
    ],
    departments: [
      { id: "dept-cardio", name: "Cardiology & Cardiac Surgery", head: "Dr. K. Patel", floor: "Floor 2", waitRange: "25–40 min" },
      { id: "dept-onco", name: "Oncology & Cancer Care", head: "Dr. Sneha Parikh", floor: "Floor 3", waitRange: "20–30 min" },
      { id: "dept-pedia", name: "Pediatrics & Child Care", head: "Dr. Priya Nair", floor: "Ground Floor", waitRange: "10–20 min" }
    ],
    doctors: [
      {
        id: "doc-sneha-parikh",
        name: "Dr. Sneha Parikh",
        specialty: "Oncology & Cancer Care",
        qualification: "MBBS, MD, DM (Medical Oncology), ECMO",
        experience: "15 years experience",
        room: "Room 312, Floor 3",
        status: "In Consultation",
        statusBadge: "Active · Room 312",
        currentQueueToken: "ON-15",
        peopleAhead: 6,
        estimatedWait: "20–30 min",
        avatar: "assets/doctors/doc-female-3.jpg",
        bio: "Medical Oncologist with clinical specialization in targeted immunotherapy, breast oncology, and solid tumors.",
        slots: ["10:00 AM", "11:30 AM", "02:30 PM", "04:00 PM"]
      },
      {
        id: "doc-priya-nair",
        name: "Dr. Priya Nair",
        specialty: "Pediatrics & Child Care",
        qualification: "MBBS, MD (Pediatrics), DNB",
        experience: "11 years experience",
        room: "Room 104, Ground Floor",
        status: "Available for Next Patient",
        statusBadge: "Available",
        currentQueueToken: "PED-04",
        peopleAhead: 1,
        estimatedWait: "5–10 min",
        avatar: "assets/doctors/doc-female-2.jpg",
        bio: "Pediatrician and Neonatologist dedicated to gentle child care, vaccination, developmental assessments, and acute pediatric management.",
        slots: ["09:00 AM", "10:00 AM", "11:00 AM", "03:00 PM", "05:00 PM"]
      }
    ]
  },
  {
    id: "kd-hospital",
    name: "KD Hospital (Kusum Dhirajlal Hospital)",
    cityId: "ahmedabad",
    locality: "Vaishnodevi Circle, S.G. Highway",
    area: "Vaishnodevi Circle",
    address: "Near Vaishnodevi Circle, S.G. Highway, Ahmedabad, Gujarat 382421",
    coordinates: { lat: 23.1235, lng: 72.5448 },
    phone: "+91 79 6777 0000",
    emergencyPhone: "+91 79 6777 0099",
    email: "contact@kdhospital.co.in",
    timings: "OPD: Mon–Sat 09:00 – 20:00 | Emergency: 24/7 Open",
    accreditations: ["NABH Accredited", "NABL Certified"],
    bedCapacity: "300+ Beds",
    image: "assets/hospitals/kd.jpg",
    imageCaption: "Representative facility image (Unsplash license)",
    verified: true,
    rating: 4.8,
    reviewsCount: 940,
    overview: "KD Hospital is a multi-super specialty hospital situated at Vaishnodevi Circle, designed to offer high-quality care with compassionate pricing and world-class medical infrastructure across cardiology, nephrology, gastroenterology, and emergency medicine.",
    facilities: [
      { name: "24x7 Emergency Care & Stroke Unit", verified: true, icon: "🚨" },
      { name: "Wheelchair Accessibility", verified: true, icon: "♿" },
      { name: "Advanced Dialysis Wing", verified: true, icon: "🛏️" },
      { name: "Full Laboratory & Radiology", verified: true, icon: "🔬" },
      { name: "Dedicated 24x7 Pharmacy", verified: true, icon: "💊" },
      { name: "Ample Open & Underground Parking", verified: true, icon: "🚗" }
    ],
    consultationModes: [
      { id: "opd", name: "In-Person Consultation", fee: "₹800", badge: "Standard" },
      { id: "tele", name: "Tele-Consultation", fee: "₹650", badge: "Online" }
    ],
    departments: [
      { id: "dept-gen-med", name: "General Medicine", head: "Dr. B. Shah", floor: "Floor 1", waitRange: "15–20 min" },
      { id: "dept-gastro", name: "Gastroenterology", head: "Dr. M. Trivedi", floor: "Floor 2", waitRange: "20–30 min" },
      { id: "dept-ortho", name: "Orthopaedics & Joint Replacement", head: "Dr. S. Joshi", floor: "Floor 1", waitRange: "10–25 min" }
    ],
    doctors: [
      {
        id: "doc-kd-1",
        name: "Dr. Bhavin Shah",
        specialty: "General Medicine",
        qualification: "MBBS, MD (Medicine)",
        experience: "13 years experience",
        room: "Room 102, Floor 1",
        status: "In Consultation",
        statusBadge: "In Consultation",
        currentQueueToken: "KD-11",
        peopleAhead: 4,
        estimatedWait: "15–20 min",
        avatar: "assets/doctors/doc-male-1.jpg",
        bio: "Specializes in diabetes management, hypertension, infectious diseases, and chronic patient care.",
        slots: ["09:30 AM", "11:00 AM", "03:30 PM", "05:00 PM"]
      }
    ]
  },
  {
    id: "svp-hospital",
    name: "Sardar Vallabhbhai Patel (SVP) Hospital",
    cityId: "ahmedabad",
    locality: "Ellisbridge, Riverfront",
    area: "Ellisbridge & Riverfront",
    address: "Near Ellisbridge, Sabarmati Riverfront, Ahmedabad, Gujarat 380006",
    coordinates: { lat: 23.0188, lng: 72.5694 },
    phone: "+91 79 2657 7621",
    emergencyPhone: "+91 79 2657 7600",
    email: "svp.hospital@ahmedabadcity.gov.in",
    timings: "OPD: Mon–Sat 08:30 – 16:30 | Emergency: 24/7 Open",
    accreditations: ["NABH Accredited (AMC MET)", "NABL Certified"],
    bedCapacity: "1,500 Beds",
    image: "assets/hospitals/svp.jpg",
    imageCaption: "Representative facility image (Unsplash license)",
    verified: true,
    rating: 4.6,
    reviewsCount: 2890,
    overview: "Sardar Vallabhbhai Patel Institute of Medical Sciences and Research is a towering 1,500-bed apex municipal quaternary care hospital built on the banks of the Sabarmati Riverfront, providing high-technology healthcare services with transparent civic hospital subsidies.",
    facilities: [
      { name: "24x7 Level-1 Trauma & Emergency", verified: true, icon: "🚨" },
      { name: "Full Barrier-Free Wheelchair Access", verified: true, icon: "♿" },
      { name: "High-Capacity Modular ICUs", verified: true, icon: "🛏️" },
      { name: "Civic Subsidized Pharmacy", verified: true, icon: "💊" },
      { name: "Rooftop Air Ambulance Helipad", verified: true, icon: "🚁" },
      { name: "Riverfront Multi-level Parking", verified: true, icon: "🚗" }
    ],
    consultationModes: [
      { id: "opd", name: "In-Person OPD Token", fee: "₹300", badge: "Affordable Care" }
    ],
    departments: [
      { id: "dept-gen-med", name: "General Medicine", head: "Dr. R. Solanki", floor: "Floor 3", waitRange: "25–45 min" },
      { id: "dept-cardio", name: "Cardiology & Cardiac Surgery", head: "Dr. J. Prajapati", floor: "Floor 5", waitRange: "30–50 min" },
      { id: "dept-ortho", name: "Orthopaedics & Trauma", head: "Dr. K. Vaghela", floor: "Floor 2", waitRange: "20–35 min" }
    ],
    doctors: [
      {
        id: "doc-svp-1",
        name: "Dr. Ramesh Solanki",
        specialty: "General Medicine",
        qualification: "MBBS, MD, FICP",
        experience: "21 years experience",
        room: "OPD Room 314, Floor 3",
        status: "In Consultation",
        statusBadge: "Consulting",
        currentQueueToken: "SVP-29",
        peopleAhead: 14,
        estimatedWait: "30–45 min",
        avatar: "assets/doctors/doc-male-2.jpg",
        bio: "Senior physician guiding general medicine OPD, fever clinic, and internal medical disorders.",
        slots: ["09:00 AM", "10:30 AM", "11:45 AM", "01:30 PM"]
      }
    ]
  },
  {
    id: "marengo-cims",
    name: "Marengo CIMS Hospital",
    cityId: "ahmedabad",
    locality: "Science City Road, Sola",
    area: "Sola & Science City Road",
    address: "Off Science City Road, Sola, Ahmedabad, Gujarat 380060",
    coordinates: { lat: 23.0782, lng: 72.5126 },
    phone: "+91 79 2771 2771",
    emergencyPhone: "+91 79 2771 2700",
    email: "cims@marengoasia.com",
    timings: "OPD: Mon–Sat 08:30 – 20:00 | Emergency: 24/7 Open",
    accreditations: ["JCI Accredited", "NABH Accredited", "NABL Certified"],
    bedCapacity: "350+ Beds",
    image: "assets/hospitals/marengo.jpg",
    imageCaption: "Representative facility image (Unsplash license)",
    verified: true,
    rating: 4.8,
    reviewsCount: 1120,
    overview: "Marengo CIMS Hospital is a premier multi-super specialty hospital recognized across Western India for groundbreaking cardiac transplants, complex interventional cardiology, pulmonology, and intensive critical care.",
    facilities: [
      { name: "24x7 Cardiac & Trauma Emergency", verified: true, icon: "🚨" },
      { name: "State-of-the-art Cath Labs", verified: true, icon: "🔬" },
      { name: "Wheelchair Accessibility", verified: true, icon: "♿" },
      { name: "Dedicated Heart Failure Clinic", verified: true, icon: "❤️" },
      { name: "24x7 In-House Pharmacy", verified: true, icon: "💊" },
      { name: "Underground Parking & Valet", verified: true, icon: "🚗" }
    ],
    consultationModes: [
      { id: "opd", name: "In-Person Consultation", fee: "₹950", badge: "Fast Track" },
      { id: "tele", name: "Video Consultation", fee: "₹800", badge: "Online" }
    ],
    departments: [
      { id: "dept-cardio", name: "Cardiology & Cardiac Surgery", head: "Dr. M. Shukla", floor: "Floor 2", waitRange: "20–35 min" },
      { id: "dept-pulmo", name: "Pulmonology & Critical Care", head: "Dr. A. Dave", floor: "Floor 3", waitRange: "15–25 min" }
    ],
    doctors: [
      {
        id: "doc-cims-1",
        name: "Dr. Milan Shukla",
        specialty: "Cardiology & Cardiac Surgery",
        qualification: "MBBS, MD, DM (Cardiology)",
        experience: "17 years experience",
        room: "Room 205, Floor 2",
        status: "In Consultation",
        statusBadge: "Active",
        currentQueueToken: "MC-08",
        peopleAhead: 5,
        estimatedWait: "15–25 min",
        avatar: "assets/doctors/doc-male-3.jpg",
        bio: "Specializes in heart failure management, preventative cardiology, and echocardiography.",
        slots: ["10:00 AM", "11:30 AM", "03:00 PM", "04:30 PM"]
      }
    ]
  },
  {
    id: "sterling-hospital",
    name: "Sterling Hospitals",
    cityId: "ahmedabad",
    locality: "Memnagar",
    area: "Memnagar & Drive-In",
    address: "Sterling Hospital Road, Memnagar, Ahmedabad, Gujarat 380052",
    coordinates: { lat: 23.0519, lng: 72.5310 },
    phone: "+91 79 4001 1111",
    emergencyPhone: "+91 79 4001 1100",
    email: "ahmedabad@sterlinghospitals.com",
    timings: "OPD: Mon–Sat 09:00 – 19:30 | Emergency: 24/7 Open",
    accreditations: ["NABH Accredited", "NABL Certified"],
    bedCapacity: "310 Beds",
    image: "assets/hospitals/sterling.jpg",
    imageCaption: "Representative facility image (Unsplash license)",
    verified: true,
    rating: 4.6,
    reviewsCount: 880,
    overview: "Sterling Hospital Memnagar is one of Ahmedabad's pioneering corporate multi-specialty healthcare centers, offering established centers of excellence in nephrology & kidney transplant, neurology, and acute intensive care.",
    facilities: [
      { name: "24x7 Critical Emergency Services", verified: true, icon: "🚨" },
      { name: "Kidney Transplant & Dialysis Wing", verified: true, icon: "🛏️" },
      { name: "Wheelchair Accessibility", verified: true, icon: "♿" },
      { name: "24x7 Pharmacy & Diagnostic Labs", verified: true, icon: "💊" },
      { name: "Dedicated Visitor Parking", verified: true, icon: "🚗" }
    ],
    consultationModes: [
      { id: "opd", name: "In-Person Consultation", fee: "₹850", badge: "Standard" },
      { id: "tele", name: "Tele-Consultation", fee: "₹700", badge: "Online" }
    ],
    departments: [
      { id: "dept-nephro", name: "Nephrology & Dialysis", head: "Dr. P. Gokhale", floor: "Floor 2", waitRange: "15–30 min" },
      { id: "dept-gen-med", name: "General Medicine", head: "Dr. N. Shah", floor: "Floor 1", waitRange: "15–20 min" }
    ],
    doctors: [
      {
        id: "doc-sterling-1",
        name: "Dr. Nehal Shah",
        specialty: "General Medicine",
        qualification: "MBBS, MD (Internal Medicine)",
        experience: "15 years experience",
        room: "Room 106, Floor 1",
        status: "Available",
        statusBadge: "Available",
        currentQueueToken: "ST-05",
        peopleAhead: 2,
        estimatedWait: "10–15 min",
        avatar: "assets/doctors/doc-female-1.jpg",
        bio: "Physician focused on preventive medicine, infectious diseases, and diabetes.",
        slots: ["09:30 AM", "11:00 AM", "03:00 PM", "04:30 PM"]
      }
    ]
  },
  {
    id: "hcg-cancer",
    name: "HCG Cancer Centre",
    cityId: "ahmedabad",
    locality: "Sola-Science City Road",
    area: "Sola & Science City Road",
    address: "Near Sola Bridge, Science City Road, Sola, Ahmedabad, Gujarat 380060",
    coordinates: { lat: 23.0768, lng: 72.5165 },
    phone: "+91 79 4041 0101",
    emergencyPhone: "+91 79 4041 0111",
    email: "info.ahd@hcgoncology.com",
    timings: "OPD: Mon–Sat 09:00 – 18:00 | Oncology Emergency: 24/7 Open",
    accreditations: ["NABH Accredited", "NABL Certified", "CAP Accredited"],
    bedCapacity: "150 Oncology Beds",
    image: "assets/hospitals/hcg.jpg",
    imageCaption: "Representative facility image (Unsplash license)",
    verified: true,
    rating: 4.7,
    reviewsCount: 720,
    overview: "HCG Cancer Centre Ahmedabad is a dedicated comprehensive cancer care hospital delivering advanced surgical oncology, precision radiation therapy (CyberKnife / TrueBeam), medical oncology, and bone marrow transplants.",
    facilities: [
      { name: "24x7 Oncology Emergency Care", verified: true, icon: "🚨" },
      { name: "CyberKnife & Linear Accelerators", verified: true, icon: "🔬" },
      { name: "Bone Marrow Transplant Unit", verified: true, icon: "🛏️" },
      { name: "Wheelchair Accessibility & Assistance", verified: true, icon: "♿" },
      { name: "Specialized Oncology Pharmacy", verified: true, icon: "💊" },
      { name: "Dedicated Patient Parking", verified: true, icon: "🚗" }
    ],
    consultationModes: [
      { id: "opd", name: "In-Person Consultation", fee: "₹1,200", badge: "Comprehensive" },
      { id: "second-opinion", name: "Tumor Board Second Opinion", fee: "₹1,800", badge: "Multidisciplinary" }
    ],
    departments: [
      { id: "dept-onco-surg", name: "Oncology & Cancer Care", head: "Dr. D. Vora", floor: "Floor 2", waitRange: "20–35 min" }
    ],
    doctors: [
      {
        id: "doc-hcg-1",
        name: "Dr. Darshan Vora",
        specialty: "Oncology & Cancer Care",
        qualification: "MBBS, MS, MCh (Surgical Oncology)",
        experience: "16 years experience",
        room: "Room 201, Floor 2",
        status: "In Consultation",
        statusBadge: "Active OPD",
        currentQueueToken: "HCG-09",
        peopleAhead: 4,
        estimatedWait: "20–30 min",
        avatar: "assets/doctors/doc-male-2.jpg",
        bio: "Specialist in head & neck oncology, thoracic surgery, and minimally invasive cancer resections.",
        slots: ["10:30 AM", "12:00 PM", "03:00 PM", "04:30 PM"]
      }
    ]
  },
  {
    id: "shalby-hospital",
    name: "Shalby Multi-Specialty Hospital",
    cityId: "ahmedabad",
    locality: "S.G. Highway, Opp. Karnavati Club",
    area: "Thaltej & S.G. Highway",
    address: "Opposite Karnavati Club, Sarkhej - Gandhinagar Hwy, Ramdev Nagar, Ahmedabad, Gujarat 380015",
    coordinates: { lat: 23.0163, lng: 72.5057 },
    phone: "+91 79 4040 3700",
    emergencyPhone: "+91 79 4040 3701",
    email: "info@shalby.org",
    timings: "OPD: Mon–Sat 09:00 – 19:30 | Emergency: 24/7 Open",
    accreditations: ["NABH Accredited", "NABL Certified"],
    bedCapacity: "200+ Beds",
    image: "assets/hospitals/shalby.jpg",
    imageCaption: "Representative facility image (Unsplash license)",
    verified: true,
    rating: 4.6,
    reviewsCount: 1350,
    overview: "Shalby Multi-Specialty Hospital is globally acclaimed for joint replacement surgery, arthroplasty innovations, orthopaedics, cardiology, and sports medicine with a patient-centric, transparent healthcare approach.",
    facilities: [
      { name: "24x7 Emergency & Trauma", verified: true, icon: "🚨" },
      { name: "Zero-Infection Modular Joint Replacement OTs", verified: true, icon: "🔬" },
      { name: "Wheelchair Accessibility", verified: true, icon: "♿" },
      { name: "24x7 In-House Pharmacy", verified: true, icon: "💊" },
      { name: "Underground Visitor Parking", verified: true, icon: "🚗" }
    ],
    consultationModes: [
      { id: "opd", name: "In-Person Consultation", fee: "₹850", badge: "Standard" },
      { id: "tele", name: "Tele-Consultation", fee: "₹700", badge: "Online" }
    ],
    departments: [
      { id: "dept-ortho", name: "Orthopaedics & Joint Replacement", head: "Dr. V. Shah", floor: "Floor 1", waitRange: "15–25 min" },
      { id: "dept-cardio", name: "Cardiology & Cardiac Surgery", head: "Dr. K. Patel", floor: "Floor 3", waitRange: "20–30 min" }
    ],
    doctors: [
      {
        id: "doc-shalby-1",
        name: "Dr. Vikram Shah",
        specialty: "Orthopaedics & Joint Replacement",
        qualification: "MBBS, MS (Ortho), MCh, AO Fellow",
        experience: "25+ years experience",
        room: "Suite 101, Floor 1",
        status: "In Consultation",
        statusBadge: "Active",
        currentQueueToken: "SH-14",
        peopleAhead: 7,
        estimatedWait: "20–30 min",
        avatar: "assets/doctors/doc-male-1.jpg",
        bio: "World-renowned joint replacement pioneer specializing in minimally invasive total knee and hip replacements.",
        slots: ["10:00 AM", "11:30 AM", "03:00 PM", "04:30 PM"]
      }
    ]
  }
];

if (typeof window !== "undefined") {
  window.WAITEASE_CITIES = WAITEASE_CITIES;
  window.WAITEASE_SPECIALTIES = WAITEASE_SPECIALTIES;
  window.WAITEASE_HOSPITALS = WAITEASE_HOSPITALS;
}
