import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import crypto from "crypto";
import { WebSocketServer, WebSocket } from "ws";
import dotenv from "dotenv";
import { getCmsConfig, hydrateFromHeadlessCms } from "./src/lib/cmsAdapter.js";
dotenv.config();
const PORT = Number(process.env.PORT) || 3e3;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
function normalizeOrigin(raw) {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}
function getConfiguredAllowedOrigins() {
  const origins = /* @__PURE__ */ new Set();
  const rawEntries = [
    process.env.FRONTEND_URL || "",
    ...(process.env.ALLOWED_ORIGINS || "").split(",")
  ];
  for (const entry of rawEntries) {
    const normalized = normalizeOrigin(entry);
    if (normalized) {
      origins.add(normalized);
    }
  }
  return origins;
}
function isOriginAllowed(originHeader, hostHeader) {
  if (!originHeader) {
    return true;
  }
  const normalizedOrigin = normalizeOrigin(originHeader);
  if (!normalizedOrigin) {
    return false;
  }
  if (hostHeader && (normalizedOrigin === `https://${hostHeader}` || normalizedOrigin === `http://${hostHeader}`)) {
    return true;
  }
  if (process.env.NODE_ENV !== "production") {
    try {
      const parsed = new URL(normalizedOrigin);
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        return true;
      }
    } catch {
      return false;
    }
  }
  return getConfiguredAllowedOrigins().has(normalizedOrigin);
}
let claimedStaffCredential = null;
function hashPasscode(passcode, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(passcode, salt, 64).toString("hex");
  return { salt, hash: derived };
}
function verifyPasscode(passcode) {
  const envPasscode = (process.env.STAFF_ACCESS_PASSCODE || "").trim();
  if (envPasscode.length > 0) {
    const a2 = Buffer.from(passcode, "utf8");
    const b2 = Buffer.from(envPasscode, "utf8");
    if (a2.length !== b2.length) return false;
    return crypto.timingSafeEqual(a2, b2);
  }
  if (!claimedStaffCredential) return false;
  const candidate = hashPasscode(passcode, claimedStaffCredential.salt);
  const a = Buffer.from(candidate.hash, "hex");
  const b = Buffer.from(claimedStaffCredential.hash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
function signToken(session) {
  const payloadObj = {
    ...session,
    exp: Date.now() + 1e3 * 60 * 60 * 12
  };
  const payload = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.role !== "staff" && parsed.role !== "mechanic" && parsed.role !== "management") {
      return null;
    }
    return {
      role: parsed.role,
      name: String(parsed.name),
      badgeId: String(parsed.badgeId)
    };
  } catch {
    return null;
  }
}
function extractSession(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return null;
  return verifyToken(auth.slice(7).trim());
}
const routes = [
  {
    id: "centre-island",
    name: "Centre Island Ferry",
    originTerminal: "Jack Layton Ferry Terminal (9 Queens Quay W)",
    destinationTerminal: "Centre Island Dock",
    pier: "Gates 1 & 2",
    crossingMinutes: 13,
    distanceKm: 1.8,
    frequencySummary: "Every 15\u201330 mins during peak service",
    wheelchairAccessible: true,
    bikeAllowed: true,
    vehicleFerry: false,
    highlights: [
      "Centreville Amusement Park",
      "William Meany Maze",
      "Pier Beach",
      "Franklin Children\u2019s Garden"
    ]
  },
  {
    id: "wards-island",
    name: "Ward's Island Ferry",
    originTerminal: "Jack Layton Ferry Terminal (9 Queens Quay W)",
    destinationTerminal: "Ward's Island Dock",
    pier: "Gate 3",
    crossingMinutes: 12,
    distanceKm: 1.6,
    frequencySummary: "Year-round service every 30\u201345 mins",
    wheelchairAccessible: true,
    bikeAllowed: true,
    vehicleFerry: true,
    highlights: [
      "Ward's Island Beach",
      "Residential Cottage Lanes",
      "Eastern Gap Boardwalk",
      "Island Cafe"
    ]
  },
  {
    id: "hanlans-point",
    name: "Hanlan's Point Ferry",
    originTerminal: "Jack Layton Ferry Terminal (9 Queens Quay W)",
    destinationTerminal: "Hanlan's Point Dock",
    pier: "Gate 4",
    crossingMinutes: 15,
    distanceKm: 2.3,
    frequencySummary: "Every 30 mins seasonal service",
    wheelchairAccessible: true,
    bikeAllowed: true,
    vehicleFerry: false,
    highlights: [
      "Hanlan's Point Beach",
      "Gibraltar Point Lighthouse",
      "Western Sand Dunes",
      "Tennis Courts"
    ]
  }
];
const vessels = [
  {
    id: "sam-mcbride",
    name: "MV Sam McBride",
    registration: "C-1939-SM",
    capacity: 915,
    status: "Active",
    assignedRouteId: "centre-island",
    heading: "Southbound",
    routeProgress: 0.64,
    speedKnots: 11.2,
    etaMinutes: 5,
    passengersOnBoard: 642,
    accessibilityNote: "Main deck step-free boarding & accessible washrooms",
    fuelType: "Clean Ultra-Low Sulfur Diesel (Hybrid Shore-Charge Ready)",
    lastInspectionDate: "2026-11-28"
  },
  {
    id: "thomas-rennie",
    name: "MV Thomas Rennie",
    registration: "C-1951-TR",
    capacity: 915,
    status: "Active",
    assignedRouteId: "centre-island",
    heading: "Northbound",
    routeProgress: 0.22,
    speedKnots: 10.9,
    etaMinutes: 3,
    passengersOnBoard: 210,
    accessibilityNote: "Main deck step-free boarding & priority mobility zone",
    fuelType: "Clean Ultra-Low Sulfur Diesel",
    lastInspectionDate: "2026-11-30"
  },
  {
    id: "ongiara",
    name: "MV Ongiara",
    registration: "C-1963-ON",
    capacity: 220,
    status: "Active",
    assignedRouteId: "wards-island",
    heading: "Southbound",
    routeProgress: 0.45,
    speedKnots: 9.8,
    etaMinutes: 7,
    passengersOnBoard: 168,
    accessibilityNote: "Roll-on hydraulic ramp for mobility devices & service vehicles",
    fuelType: "Bio-Diesel Blend B20",
    lastInspectionDate: "2026-12-01"
  },
  {
    id: "william-inglis",
    name: "MV William Inglis",
    registration: "C-1935-WI",
    capacity: 390,
    status: "Active",
    assignedRouteId: "hanlans-point",
    heading: "Northbound",
    routeProgress: 0.78,
    speedKnots: 10.4,
    etaMinutes: 12,
    passengersOnBoard: 118,
    accessibilityNote: "Level lower-deck entry with tactile gangway striping",
    fuelType: "Clean Ultra-Low Sulfur Diesel",
    lastInspectionDate: "2026-11-25"
  },
  {
    id: "trillium",
    name: "MV Trillium",
    registration: "C-1910-TRL",
    capacity: 850,
    status: "Standby",
    assignedRouteId: "centre-island",
    heading: "Docked",
    routeProgress: 0,
    speedKnots: 0,
    etaMinutes: 0,
    passengersOnBoard: 0,
    accessibilityNote: "Historic side-paddle steamer; lower saloon wheelchair accessible",
    fuelType: "Low-Emission Marine Distillate",
    lastInspectionDate: "2026-11-22"
  }
];
const schedules = [
  {
    id: "sch-ci-0845",
    routeId: "centre-island",
    vesselId: "sam-mcbride",
    vesselName: "MV Sam McBride",
    direction: "To Island",
    departureTime: "08:45",
    estimatedTime: "08:45",
    gate: "Gate 1",
    status: "Boarding",
    delayMinutes: 0,
    capacity: 915,
    bookedCount: 642,
    isPeak: false,
    notes: "Priority accessibility & stroller boarding opens 10 mins prior"
  },
  {
    id: "sch-ci-0915",
    routeId: "centre-island",
    vesselId: "thomas-rennie",
    vesselName: "MV Thomas Rennie",
    direction: "To Island",
    departureTime: "09:15",
    estimatedTime: "09:15",
    gate: "Gate 2",
    status: "On Time",
    delayMinutes: 0,
    capacity: 915,
    bookedCount: 418,
    isPeak: true,
    notes: "Peak morning crossing; arrive 20 mins before departure"
  },
  {
    id: "sch-ci-0945",
    routeId: "centre-island",
    vesselId: "sam-mcbride",
    vesselName: "MV Sam McBride",
    direction: "To Island",
    departureTime: "09:45",
    estimatedTime: "09:57",
    gate: "Gate 1",
    status: "Delayed",
    delayMinutes: 12,
    capacity: 915,
    bookedCount: 785,
    isPeak: true,
    notes: "Delayed 12 mins due to harbour commercial traffic clearance"
  },
  {
    id: "sch-ci-1030",
    routeId: "centre-island",
    vesselId: "thomas-rennie",
    vesselName: "MV Thomas Rennie",
    direction: "To Mainland",
    departureTime: "10:30",
    estimatedTime: "10:30",
    gate: "Centre Dock A",
    status: "On Time",
    delayMinutes: 0,
    capacity: 915,
    bookedCount: 210,
    isPeak: false,
    notes: "Return crossing from Centre Island Dock"
  },
  {
    id: "sch-wi-0900",
    routeId: "wards-island",
    vesselId: "ongiara",
    vesselName: "MV Ongiara",
    direction: "To Island",
    departureTime: "09:00",
    estimatedTime: "09:00",
    gate: "Gate 3",
    status: "Boarding",
    delayMinutes: 0,
    capacity: 220,
    bookedCount: 168,
    isPeak: false,
    notes: "Accepts bicycles, cargo carts, and municipal service vehicles"
  },
  {
    id: "sch-wi-0945",
    routeId: "wards-island",
    vesselId: "ongiara",
    vesselName: "MV Ongiara",
    direction: "To Island",
    departureTime: "09:45",
    estimatedTime: "09:45",
    gate: "Gate 3",
    status: "On Time",
    delayMinutes: 0,
    capacity: 220,
    bookedCount: 94,
    isPeak: false,
    notes: "Year-round residential & visitor ferry"
  },
  {
    id: "sch-wi-1015",
    routeId: "wards-island",
    vesselId: "ongiara",
    vesselName: "MV Ongiara",
    direction: "To Mainland",
    departureTime: "10:15",
    estimatedTime: "10:15",
    gate: "Ward's Dock",
    status: "On Time",
    delayMinutes: 0,
    capacity: 220,
    bookedCount: 72,
    isPeak: false,
    notes: "Direct return to Jack Layton Terminal"
  },
  {
    id: "sch-hp-0900",
    routeId: "hanlans-point",
    vesselId: "william-inglis",
    vesselName: "MV William Inglis",
    direction: "To Island",
    departureTime: "09:00",
    estimatedTime: "09:00",
    gate: "Gate 4",
    status: "On Time",
    delayMinutes: 0,
    capacity: 390,
    bookedCount: 245,
    isPeak: false,
    notes: "Direct service to Hanlan's Point Beach & Tennis Courts"
  },
  {
    id: "sch-hp-0930",
    routeId: "hanlans-point",
    vesselId: "william-inglis",
    vesselName: "MV William Inglis",
    direction: "To Island",
    departureTime: "09:30",
    estimatedTime: "09:30",
    gate: "Gate 4",
    status: "On Time",
    delayMinutes: 0,
    capacity: 390,
    bookedCount: 312,
    isPeak: true,
    notes: "High demand expected for western beach access"
  },
  {
    id: "sch-hp-1015",
    routeId: "hanlans-point",
    vesselId: "william-inglis",
    vesselName: "MV William Inglis",
    direction: "To Mainland",
    departureTime: "10:15",
    estimatedTime: "10:15",
    gate: "Hanlan's Dock",
    status: "On Time",
    delayMinutes: 0,
    capacity: 390,
    bookedCount: 118,
    isPeak: false,
    notes: "All bicycles board via stern gangway"
  }
];
const bookings = [
  {
    id: "bk-seed-1",
    ticketCode: "TOR-PFR-4812",
    scheduleId: "sch-ci-0845",
    routeId: "centre-island",
    routeName: "Centre Island Ferry",
    departureTime: "08:45",
    direction: "To Island",
    passengerName: "Maya Chen",
    email: "maya.chen@example.ca",
    passengerType: "Adult",
    passengerCount: 2,
    roundTrip: true,
    bicycleCount: 1,
    status: "Confirmed",
    totalCad: 18.22,
    createdAt: "2026-12-04T07:45:00Z"
  },
  {
    id: "bk-seed-2",
    ticketCode: "TOR-PFR-7390",
    scheduleId: "sch-wi-0900",
    routeId: "wards-island",
    routeName: "Ward's Island Ferry",
    departureTime: "09:00",
    direction: "To Island",
    passengerName: "Liam O\u2019Connor",
    email: "liam.oconnor@example.ca",
    passengerType: "Senior / Youth",
    passengerCount: 1,
    roundTrip: true,
    bicycleCount: 0,
    status: "Checked In",
    totalCad: 5.86,
    createdAt: "2026-12-04T08:05:00Z"
  }
];
const alerts = [
  {
    id: "al-1",
    title: "Harbour Traffic Advisory \u2014 Centre Island 09:45 Crossing",
    message: "MV Sam McBride 09:45 departure from Gate 1 is running 12 minutes behind schedule due to commercial vessel clearance in the Inner Harbour.",
    severity: "delay",
    routeId: "centre-island",
    active: true,
    createdBy: "Marine Dispatch Control",
    createdAt: "2026-12-04T08:12:00Z"
  },
  {
    id: "al-2",
    title: "Peak Hour Boarding Guidance (09:15 \u2013 12:30)",
    message: "Pre-booked QR tickets guarantee priority gate access at Jack Layton Ferry Terminal. Please arrive 20 minutes prior to departure with bicycles.",
    severity: "peak",
    routeId: "all",
    active: true,
    createdBy: "PF&R Passenger Operations",
    createdAt: "2026-12-04T07:30:00Z"
  },
  {
    id: "al-3",
    title: "Ward's Island Eastern Boardwalk Maintenance",
    message: "Sections between Channel Avenue and the Lighthouse path have temporary accessible detour ramps installed.",
    severity: "advisory",
    routeId: "wards-island",
    active: true,
    createdBy: "Parks Forestry Maintenance",
    createdAt: "2026-12-03T16:00:00Z"
  }
];
const maintenanceRequests = [
  {
    id: "mr-101",
    vesselId: "trillium",
    vesselName: "MV Trillium",
    issueTitle: "Starboard Paddlewheel Bearing Thermal Check",
    description: "Routine preventative inspection requested prior to weekend peak standby deployment. Verify lubrication pressure and shaft alignment.",
    priority: "Routine",
    status: "Requested",
    dockingImpact: "None",
    requestedBy: "Harbour Master Desk",
    assignedMechanic: null,
    mechanicNotes: "",
    createdAt: "2026-12-04T07:15:00Z",
    updatedAt: "2026-12-04T07:15:00Z"
  },
  {
    id: "mr-102",
    vesselId: "ongiara",
    vesselName: "MV Ongiara",
    issueTitle: "Hydraulic Bow Ramp Pressure Sensor Calibration",
    description: "Sensor reported minor pressure variance during morning vehicle ramp deployment at Gate 3. Vessel remains safe for passenger service pending calibration.",
    priority: "Urgent",
    status: "Accepted",
    dockingImpact: "None",
    requestedBy: "Capt. D. Mercer",
    assignedMechanic: "K. Patel (Marine Tech II)",
    mechanicNotes: "Parts staged at Pier 3 workshop; calibrating during 11:00 layover.",
    createdAt: "2026-12-04T06:50:00Z",
    updatedAt: "2026-12-04T07:40:00Z"
  }
];
const parks = [
  {
    id: "park-toronto-islands",
    name: "Toronto Islands Park",
    district: "Waterfront & Harbour",
    facilityType: "Waterfront Park",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "Jack Layton Ferry Terminal (9 Queens Quay W)",
    hours: "06:00 \u2013 23:30 Daily (Ferry Service)",
    amenities: [
      "Paved Bike Paths",
      "Accessible Washrooms",
      "Beaches",
      "Picnic Shelters",
      "Bike Rentals"
    ],
    trailLengthKm: 15.2,
    surfaceType: "Paved Asphalt & Timber Boardwalk",
    difficulty: "Easy (Flat)",
    washroomsOpen: true,
    parkingAvailable: false,
    citizenClearReports: 34,
    linkedFerryRouteId: "centre-island",
    description: "Car-free 230-hectare archipelago featuring 15 km of paved lakeside trails, Blue Flag beaches, heritage cottages, and unobstructed skyline views.",
    imageUrl: "/src/assets/images/park_toronto_islands_1796401277578.jpg",
    advisory: "Minor eastern boardwalk detour near Ward\u2019s Channel; accessible ramps open."
  },
  {
    id: "park-high-park",
    name: "High Park",
    district: "West End",
    facilityType: "Urban Park",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC Line 2 (High Park Station) & 506 Carlton",
    hours: "Open 24 Hours (Facilities 07:00 \u2013 22:00)",
    amenities: [
      "Black Oak Savannah",
      "Accessible Hillside Gardens",
      "Off-Leash Zones",
      "Tennis Courts",
      "Grenadier Pond"
    ],
    trailLengthKm: 11.8,
    surfaceType: "Paved Multi-Use Loop & Compacted Limestone",
    difficulty: "Moderate",
    washroomsOpen: true,
    parkingAvailable: true,
    citizenClearReports: 28,
    description: "Toronto\u2019s largest municipal park spanning 161 hectares of rare oak savannah ecology, formal gardens, sports fields, and accessible paved loops.",
    imageUrl: "/src/assets/images/park_high_park_1796401278126.jpg"
  },
  {
    id: "park-woodbine-ashbridges",
    name: "Woodbine Beach & Ashbridges Bay Park",
    district: "Eastern Beaches",
    facilityType: "Beach & Pool",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC 92 Woodbine South & 501 Queen",
    hours: "05:30 \u2013 23:30 Daily",
    amenities: [
      "Blue Flag Beach",
      "3 km Timber Boardwalk",
      "Beach Volleyball Courts",
      "Martin Goodman Trail",
      "Boat Launch"
    ],
    trailLengthKm: 6.4,
    surfaceType: "Paved Waterfront Trail & Accessible Beach Mats",
    difficulty: "Easy (Flat)",
    washroomsOpen: true,
    parkingAvailable: true,
    citizenClearReports: 22,
    description: "Premier eastern waterfront park combining a 3 km wooden boardwalk, sand volleyball courts, peninsula lookouts, and direct Martin Goodman Trail access.",
    imageUrl: "/src/assets/images/woodbine_beach_boardwalk_1796479567253.jpg"
  },
  {
    id: "park-humber-bay",
    name: "Humber Bay Park East & West",
    district: "Etobicoke Waterfront",
    facilityType: "Waterfront Park",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC 501 Queen & GO Mimico Station",
    hours: "06:00 \u2013 23:00 Daily",
    amenities: [
      "Humber Bay Arch Bridge",
      "Butterfly Habitat Meadow",
      "Paddling & Marina Basin",
      "Off-Leash Dog Area",
      "Fishing Piers"
    ],
    trailLengthKm: 7.8,
    surfaceType: "Paved Peninsula Loop & Crushed Stone",
    difficulty: "Easy (Flat)",
    washroomsOpen: true,
    parkingAvailable: true,
    citizenClearReports: 19,
    description: "Twin Lake Ontario peninsulas linked by the iconic Humber Bay Arch Bridge, offering skyline photography points, sheltered lagoons, and native meadows.",
    imageUrl: "/src/assets/images/humber_bay_bridge_1796479566105.jpg"
  },
  {
    id: "park-sunnyside",
    name: "Sunnyside Beach & Gus Ryder Pavilion",
    district: "West Waterfront",
    facilityType: "Beach & Pool",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC 501 Queen & 504 King (Roncesvalles)",
    hours: "06:00 \u2013 23:00 Daily",
    amenities: [
      "Heritage Bathing Pavilion",
      "Gus Ryder Outdoor Pool",
      "Breakwall Lagoon",
      "Bike Share Hub",
      "Accessible Washrooms"
    ],
    trailLengthKm: 4.9,
    surfaceType: "Paved Martin Goodman Promenade",
    difficulty: "Easy (Flat)",
    washroomsOpen: true,
    parkingAvailable: true,
    citizenClearReports: 15,
    description: "Historic 1922 waterfront promenade featuring protected flatwater rowing lanes, sandy shoreline, outdoor pool deck, and sunset dining terrace.",
    imageUrl: "/src/assets/images/recreation_kayak_harbour_1796401278063.jpg"
  },
  {
    id: "park-tommy-thompson",
    name: "Tommy Thompson Park",
    district: "Port Lands",
    facilityType: "Waterfront Park",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC 83 Jones Ave & Waterfront Trail",
    hours: "Weekdays 16:00 \u2013 21:00 \xB7 Weekends 05:30 \u2013 21:00",
    amenities: [
      "Migratory Bird Sanctuary",
      "5 km Paved Spine Trail",
      "Lighthouse Overlook",
      "Washrooms"
    ],
    trailLengthKm: 10.4,
    surfaceType: "Paved Peninsula Spine & Gravel Spurs",
    difficulty: "Easy (Flat)",
    washroomsOpen: true,
    parkingAvailable: true,
    citizenClearReports: 31,
    description: "Urban wilderness peninsula extending 5 km into Lake Ontario, stewarded for coastal ecology, cycling, and migratory bird observation.",
    imageUrl: "/src/assets/images/tommy_thompson_trail_1796479567303.jpg"
  },
  {
    id: "park-scarborough-bluffs",
    name: "Bluffer\u2019s Park & Scarborough Bluffs",
    district: "Scarborough Waterfront",
    facilityType: "Beach & Pool",
    trailStatus: "Caution",
    accessibleTrails: true,
    transitAccess: "TTC 175 Bluffer\u2019s Park (Seasonal) & GO Kingston Rd",
    hours: "06:00 \u2013 23:00 Daily",
    amenities: ["Sand Beach", "Boat Launch", "Lookout Trails", "Picnic Areas"],
    trailLengthKm: 6.1,
    surfaceType: "Paved Shoreline Path & Timber Decks",
    difficulty: "Moderate",
    washroomsOpen: true,
    parkingAvailable: true,
    citizenClearReports: 14,
    description: "Dramatic 90-metre lakefront escarpment with shoreline parkland, marina basin, and family picnic meadows.",
    imageUrl: "/src/assets/images/scarborough_bluffs_beach_1796479568554.jpg",
    advisory: "Stay inside fenced clifftop viewing paths due to seasonal erosion."
  },
  {
    id: "park-evergreen-don",
    name: "Evergreen Brick Works & Don Valley Trails",
    district: "Don Valley",
    facilityType: "Ravine & Trail",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC 28 Bayview South & Free Shuttle (Broadview)",
    hours: "07:00 \u2013 21:00 Daily",
    amenities: [
      "Kiln Heritage Pavilions",
      "Quarry Wetland Ponds",
      "Lookout Ridge Trail",
      "Bike Repair Station",
      "Accessible Washrooms"
    ],
    trailLengthKm: 9.6,
    surfaceType: "Paved Valley Spine & Boardwalk Loops",
    difficulty: "Moderate",
    washroomsOpen: true,
    parkingAvailable: true,
    citizenClearReports: 25,
    description: "Restored industrial heritage quarry and wetland sanctuary serving as the central trailhead for Toronto\u2019s Lower Don & Beltline ravine network.",
    imageUrl: "/src/assets/images/don_valley_ravine_1796479568558.jpg"
  },
  {
    id: "park-rouge-glen",
    name: "Rouge Beach & Glen Rouge Trailhead",
    district: "Scarborough East",
    facilityType: "Ravine & Trail",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "GO Rouge Hill Station & TTC 85 Sheppard East",
    hours: "06:00 \u2013 22:00 Daily",
    amenities: [
      "Rouge River Marsh Boardwalk",
      "Sandy Lakefront Beach",
      "Salmon Viewing Deck",
      "Picnic Pavilions"
    ],
    trailLengthKm: 8.7,
    surfaceType: "Cedar Boardwalk & Compacted Earth",
    difficulty: "Moderate",
    washroomsOpen: false,
    parkingAvailable: true,
    citizenClearReports: 11,
    description: "Eastern gateway connecting the Rouge River wetland boardwalks directly to Lake Ontario beaches and Carolinian forest ridges.",
    imageUrl: "/src/assets/images/woodbine_beach_boardwalk_1796479567253.jpg",
    advisory: "Seasonal winter washrooms closed; portable accessible units open at parking lot."
  },
  {
    id: "park-edwards-gardens",
    name: "Edwards Gardens & Wilket Creek Trail",
    district: "North York",
    facilityType: "Ravine & Trail",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC 54 Lawrence East & 51 Leslie",
    hours: "07:00 \u2013 21:00 Daily",
    amenities: [
      "Terraced Perennial Gardens",
      "Wilket Creek Bridges",
      "Toronto Botanical Garden",
      "Accessible Washrooms"
    ],
    trailLengthKm: 7.2,
    surfaceType: "Paved Ravine Path & Stone Walkways",
    difficulty: "Easy (Flat)",
    washroomsOpen: true,
    parkingAvailable: true,
    citizenClearReports: 20,
    description: "Manicured botanical hillside cascading into the shaded Wilket Creek ravine trail network with smooth paved cycling bridges.",
    imageUrl: "/src/assets/images/edwards_gardens_creek_1796479572361.jpg"
  },
  {
    id: "park-trinity-bellwoods",
    name: "Trinity Bellwoods Park",
    district: "Downtown West",
    facilityType: "Urban Park",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC 501 Queen & 505 Dundas",
    hours: "Open 24 Hours (Community Centre 07:00 \u2013 21:30)",
    amenities: [
      "Community Recreation Centre",
      "Tennis Courts",
      "Wading Pool",
      "Farmers Market Lawn"
    ],
    trailLengthKm: 2.4,
    surfaceType: "Accessible Paved Perimeter Paths",
    difficulty: "Easy (Flat)",
    washroomsOpen: true,
    parkingAvailable: false,
    citizenClearReports: 17,
    description: "Vibrant urban commons anchored by mature canopy trees, recreation centre facilities, athletic courts, and accessible perimeter walkways.",
    imageUrl: "/src/assets/images/park_high_park_1796401278126.jpg"
  },
  {
    id: "park-riverdale",
    name: "Riverdale Park & Farm",
    district: "Don Valley",
    facilityType: "Urban Park",
    trailStatus: "Open",
    accessibleTrails: true,
    transitAccess: "TTC 505 Dundas & 506 Carlton",
    hours: "Farm 09:00 \u2013 17:00 \xB7 Park 06:00 \u2013 23:00",
    amenities: [
      "Heritage Livestock Barns",
      "Lower Don Trail Access",
      "Track & Field",
      "Skyline Toboggan Hill"
    ],
    trailLengthKm: 4.5,
    surfaceType: "Paved Valley Connector & Cobblestone Farm Yard",
    difficulty: "Moderate",
    washroomsOpen: true,
    parkingAvailable: false,
    citizenClearReports: 16,
    description: "Historic 7.5-acre working urban farm connected directly to the Don Valley multi-use cycling and pedestrian trail network.",
    imageUrl: "/src/assets/images/don_valley_ravine_1796479568558.jpg"
  }
];
const programs = [
  {
    id: "prog-kayak",
    title: "Harbour Lagoon Learn-to-Kayak Clinic",
    location: "Toronto Islands \u2014 Centre Lagoon Boathouse",
    category: "Waterfront",
    scheduleText: "Saturdays \xB7 09:30 \u2013 11:30",
    ageGroup: "Ages 14+ (All Skill Levels)",
    feeCad: 28,
    capacity: 18,
    enrolledCount: 13,
    accessible: true,
    imageUrl: "/src/assets/images/recreation_kayak_harbour_1796401278063.jpg",
    description: "Certified Paddle Canada instructors teach flatwater strokes, harbour safety, and guided lagoon touring with adaptive kayak seats available."
  },
  {
    id: "prog-forestry",
    title: "Urban Forestry & Oak Savannah Walk",
    location: "High Park Nature Centre",
    category: "Forestry",
    scheduleText: "Sundays \xB7 10:00 \u2013 11:30",
    ageGroup: "All Ages (Family Friendly)",
    feeCad: 0,
    capacity: 30,
    enrolledCount: 21,
    accessible: true,
    imageUrl: "/src/assets/images/park_high_park_1796401278126.jpg",
    description: "City arborists lead an accessible paved-trail tour exploring prescribed burns, native tree canopy stewardship, and winter wildlife."
  },
  {
    id: "prog-tennis",
    title: "Hanlan's Point Community Tennis Social",
    location: "Hanlan's Point Municipal Courts",
    category: "Sports",
    scheduleText: "Wednesdays & Saturdays \xB7 17:30 \u2013 19:00",
    ageGroup: "Adults 18+",
    feeCad: 12,
    capacity: 24,
    enrolledCount: 19,
    accessible: false,
    imageUrl: "/src/assets/images/park_toronto_islands_1796401277578.jpg",
    description: "Drop-in doubles rotations and stroke coaching minutes from the Hanlan\u2019s Point ferry dock."
  },
  {
    id: "prog-birding",
    title: "Ward's Island Migratory Birding Morning",
    location: "Ward's Island Pier & Eastern Gap",
    category: "Nature",
    scheduleText: "Fridays \xB7 08:00 \u2013 09:30",
    ageGroup: "All Ages",
    feeCad: 0,
    capacity: 20,
    enrolledCount: 11,
    accessible: true,
    imageUrl: "/src/assets/images/tommy_thompson_trail_1796479567303.jpg",
    description: "Guided shoreline binocular walk tracking Lake Ontario waterfowl along the accessible eastern boardwalk."
  },
  {
    id: "prog-sup-woodbine",
    title: "Woodbine Beach Sunrise Paddleboard Clinic",
    location: "Woodbine Beach Lifeguard Pavilion",
    category: "Waterfront",
    scheduleText: "Saturdays & Sundays \xB7 07:30 \u2013 09:00",
    ageGroup: "Ages 16+",
    feeCad: 24,
    capacity: 16,
    enrolledCount: 9,
    accessible: false,
    imageUrl: "/src/assets/images/woodbine_beach_boardwalk_1796479567253.jpg",
    description: "Calm morning Lake Ontario stand-up paddleboard fundamentals, cold-water safety, and shoreline balance drills."
  },
  {
    id: "prog-don-planting",
    title: "Don Valley Native Tree Planting Workshop",
    location: "Evergreen Brick Works & Lower Don Trail",
    category: "Forestry",
    scheduleText: "Saturdays \xB7 13:00 \u2013 15:00",
    ageGroup: "All Ages (Tools Provided)",
    feeCad: 0,
    capacity: 35,
    enrolledCount: 22,
    accessible: true,
    imageUrl: "/src/assets/images/don_valley_ravine_1796479568558.jpg",
    description: "Hands-on ravine stewardship planting native sugar maple, silver birch, and pollinator shrubs with Urban Forestry staff."
  },
  {
    id: "prog-volleyball-ashbridges",
    title: "Ashbridges Bay Co-Ed Beach Volleyball",
    location: "Ashbridges Bay Sand Courts (East)",
    category: "Sports",
    scheduleText: "Thursdays \xB7 18:00 \u2013 20:00",
    ageGroup: "Adults 18+",
    feeCad: 15,
    capacity: 28,
    enrolledCount: 17,
    accessible: false,
    imageUrl: "/src/assets/images/woodbine_beach_boardwalk_1796479567253.jpg",
    description: "Organized recreational 4-on-4 sunset sand court rotations steps from the Martin Goodman boardwalk."
  },
  {
    id: "prog-humber-cycling",
    title: "Humber Bay Bridges Guided Cycling Tour",
    location: "Humber Bay Arch Bridge West Trailhead",
    category: "Sports",
    scheduleText: "Sundays \xB7 09:00 \u2013 11:00",
    ageGroup: "Ages 14+ (Helmets Required)",
    feeCad: 0,
    capacity: 25,
    enrolledCount: 14,
    accessible: true,
    imageUrl: "/src/assets/images/humber_bay_bridge_1796479566105.jpg",
    description: "Flat paved waterfront ride covering Humber Bay East & West peninsulas, butterfly habitat meadows, and Sunnyside."
  },
  {
    id: "prog-edwards-sketch",
    title: "Edwards Gardens Botanical Sketching & Walk",
    location: "Edwards Gardens Terrace & Wilket Creek",
    category: "Nature",
    scheduleText: "Wednesdays \xB7 10:30 \u2013 12:00",
    ageGroup: "Seniors & Adults",
    feeCad: 10,
    capacity: 22,
    enrolledCount: 12,
    accessible: true,
    imageUrl: "/src/assets/images/edwards_gardens_creek_1796479572361.jpg",
    description: "Accessible garden promenade paired with seasonal botanical illustration prompts overlooking Wilket Creek."
  },
  {
    id: "prog-bluffs-geology",
    title: "Scarborough Bluffs Coastal Ecology Hike",
    location: "Bluffer\u2019s Park Shoreline Trailhead",
    category: "Nature",
    scheduleText: "Sundays \xB7 13:30 \u2013 15:30",
    ageGroup: "Ages 10+",
    feeCad: 0,
    capacity: 26,
    enrolledCount: 15,
    accessible: true,
    imageUrl: "/src/assets/images/scarborough_bluffs_beach_1796479568554.jpg",
    description: "Park naturalists explain glacial Lake Iroquois shoreline formations, headland restoration, and lakefront birding."
  }
];
const programEnrollments = [];
const permits = [
  {
    id: "prm-101",
    referenceCode: "PFR-PRM-2041",
    permitType: "Picnic Shelter",
    parkName: "Toronto Islands Park \u2014 Site 4 (Centre Island)",
    requestedDate: "2026-12-12",
    attendees: 45,
    applicantName: "Harbourfront Community Assoc.",
    applicantEmail: "events@harbourfront.example.ca",
    notes: "Accessible picnic tables requested; no amplified sound.",
    status: "Approved",
    reviewedBy: "A. Tremblay (Permits Clerk)",
    createdAt: "2026-12-02T14:20:00Z"
  },
  {
    id: "prm-102",
    referenceCode: "PFR-PRM-2088",
    permitType: "Special Event",
    parkName: "High Park \u2014 Hillside Amphitheatre",
    requestedDate: "2026-12-19",
    attendees: 120,
    applicantName: "Toronto Youth Nature Coalition",
    applicantEmail: "coord@tync.example.ca",
    notes: "Winter Solstice Lantern Walk & Forestry Fundraiser.",
    status: "Pending Review",
    createdAt: "2026-12-04T07:50:00Z"
  }
];
const newsEvents = [
  {
    id: "news-1",
    category: "Public Notice",
    title: "Modernized Digital Ferry Boarding Gates Active at Jack Layton Terminal",
    date: "December 4, 2026",
    location: "Jack Layton Ferry Terminal",
    summary: "QR code validation lanes at Gates 1\u20134 now synchronize passenger counts in real time with vessel capacity displays."
  },
  {
    id: "news-2",
    category: "Event",
    title: "Winter Solstice Lantern Walk & Island Bird Count",
    date: "December 21, 2026",
    location: "Ward's Island & High Park",
    summary: "Join PF&R naturalists for an evening accessible trail walk celebrating urban tree stewardship and winter shorebirds."
  },
  {
    id: "news-3",
    category: "News",
    title: "2027 Fleet Shore-Power Electrification Readiness Report Released",
    date: "November 29, 2026",
    location: "City of Toronto Waterfront",
    summary: "Two electric-hybrid passenger ferries enter final dock-charging trials to reduce harbour emissions by 42% annually."
  }
];
const supportTickets = [];
const analyticsSessions = /* @__PURE__ */ new Map();
const BASELINE_ANALYTICS = {
  totalSessions: 1240,
  bouncedSessions: 328,
  totalDurationMs: 1240 * 224e3,
  // 3m 44s avg baseline
  mobileSessions: 742,
  ferryInfoVisits: 684,
  searchTotalCount: 412,
  searchSuccessCount: 376
};
let liveFerryInfoVisits = 0;
let liveSearchTotalCount = 0;
let liveSearchSuccessCount = 0;
function computeEngagementMetrics() {
  let liveSessions = 0;
  let liveBounced = 0;
  let liveDurationMs = 0;
  let liveMobile = 0;
  for (const s of analyticsSessions.values()) {
    liveSessions += 1;
    if (s.pageViews <= 1 && s.interactions === 0) {
      liveBounced += 1;
    }
    liveDurationMs += s.durationMs;
    if (s.isMobile) {
      liveMobile += 1;
    }
  }
  const totalSessions = BASELINE_ANALYTICS.totalSessions + liveSessions;
  const totalBounced = BASELINE_ANALYTICS.bouncedSessions + liveBounced;
  const totalDurationMs = BASELINE_ANALYTICS.totalDurationMs + liveDurationMs;
  const totalMobile = BASELINE_ANALYTICS.mobileSessions + liveMobile;
  const ferryInfoVisits = BASELINE_ANALYTICS.ferryInfoVisits + liveFerryInfoVisits;
  const totalSearches = BASELINE_ANALYTICS.searchTotalCount + liveSearchTotalCount;
  const totalSearchHits = BASELINE_ANALYTICS.searchSuccessCount + liveSearchSuccessCount;
  return {
    totalSessions,
    bounceRatePct: totalSessions > 0 ? Number((totalBounced / totalSessions * 100).toFixed(1)) : 0,
    avgSessionSeconds: totalSessions > 0 ? Math.round(totalDurationMs / 1e3 / totalSessions) : 0,
    mobileUsagePct: totalSessions > 0 ? Number((totalMobile / totalSessions * 100).toFixed(1)) : 0,
    ferryInfoVisits,
    searchSuccessRatePct: totalSearches > 0 ? Number((totalSearchHits / totalSearches * 100).toFixed(1)) : 100,
    totalSearches
  };
}
function classifyStability(windKnots) {
  if (windKnots > 25) return "Advisory";
  if (windKnots >= 15) return "Breezy";
  return "Optimal";
}
function formatTimeHMS(date) {
  return date.toLocaleTimeString("en-CA", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}
function buildInitialHarbourHistory(currentWind, currentWave) {
  const baselineWind = [
    12.4,
    14.1,
    15.8,
    16.4,
    15.2,
    13.9,
    12.6,
    11.4,
    10.2,
    9.5,
    8.8,
    8.1,
    7.6,
    7.2,
    7.5,
    8,
    8.7,
    9.6,
    10.8,
    11.5,
    10.6,
    9.9,
    9.6,
    currentWind
  ];
  const now = /* @__PURE__ */ new Date();
  return baselineWind.map((w, idx) => {
    const isNow = idx === baselineWind.length - 1;
    const hrDate = new Date(now.getTime() - (baselineWind.length - 1 - idx) * 36e5);
    const label = isNow ? "Now" : `${String(hrDate.getHours()).padStart(2, "0")}:00`;
    const wave = isNow ? currentWave : Number(Math.max(0.18, Math.min(1.4, 0.14 + w * 0.032 + (idx % 3 === 0 ? 0.03 : 0))).toFixed(2));
    return {
      hourLabel: label,
      windKnots: Number(w.toFixed(1)),
      waveHeightM: wave,
      stabilityLabel: classifyStability(w)
    };
  });
}
function buildInitialLiveStream(currentWind, currentWave) {
  const points = [];
  const now = Date.now();
  for (let i = 23; i >= 0; i -= 1) {
    const t = new Date(now - i * 1e3);
    const waveOffset = Math.sin((23 - i) * 0.45) * 0.7;
    const w = i === 0 ? currentWind : Number(Math.max(4, currentWind + waveOffset).toFixed(1));
    const h = i === 0 ? currentWave : Number(Math.max(0.15, 0.14 + w * 0.032).toFixed(2));
    points.push({
      hourLabel: formatTimeHMS(t),
      windKnots: w,
      waveHeightM: h,
      stabilityLabel: classifyStability(w)
    });
  }
  return points;
}
const harbour = {
  windKnots: 9.4,
  windDirection: "WSW",
  waveHeightM: 0.35,
  visibilityKm: 18,
  waterTempC: 6.2,
  simulationPaused: false,
  simulationSpeed: 1,
  history24h: buildInitialHarbourHistory(9.4, 0.35),
  liveStream: buildInitialLiveStream(9.4, 0.35)
};
function syncLatestHarbourHistory(pushStreamPoint = true) {
  if (harbour.history24h && harbour.history24h.length > 0) {
    const last = harbour.history24h[harbour.history24h.length - 1];
    last.windKnots = harbour.windKnots;
    last.waveHeightM = harbour.waveHeightM;
    last.stabilityLabel = classifyStability(harbour.windKnots);
  }
  if (pushStreamPoint) {
    if (!harbour.liveStream) harbour.liveStream = [];
    harbour.liveStream.push({
      hourLabel: formatTimeHMS(/* @__PURE__ */ new Date()),
      windKnots: harbour.windKnots,
      waveHeightM: harbour.waveHeightM,
      stabilityLabel: classifyStability(harbour.windKnots)
    });
    if (harbour.liveStream.length > 24) {
      harbour.liveStream.shift();
    }
  }
}
const recentEvents = [
  {
    id: "evt-1",
    category: "vessel",
    message: "MV Sam McBride departed Gate 1 bound for Centre Island (642 pax onboard)",
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  },
  {
    id: "evt-2",
    category: "booking",
    message: "Boarding Gate 3 active for MV Ongiara to Ward\u2019s Island",
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  },
  {
    id: "evt-3",
    category: "maintenance",
    message: "Mechanic K. Patel accepted hydraulic sensor work order on MV Ongiara",
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  }
];
function pushLiveEvent(category, message) {
  recentEvents.unshift({
    id: `evt-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
    category,
    message,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (recentEvents.length > 10) {
    recentEvents.length = 10;
  }
}
const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "256kb" }));
app.get("/healthz", (_req, res) => {
  res.status(200).json({
    status: "ok",
    cmsProvider: getCmsConfig().provider,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});
app.use("/api", (req, res, next) => {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : void 0;
  if (origin) {
    if (!isOriginAllowed(origin, req.headers.host)) {
      res.status(403).json({ error: "Origin not allowed by CORS policy." });
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
server.on("upgrade", (request, socket, head) => {
  const pathname = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`).pathname;
  if (pathname === "/ws") {
    const origin = typeof request.headers.origin === "string" ? request.headers.origin : void 0;
    if (!isOriginAllowed(origin, request.headers.host)) {
      socket.write(
        "HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nOrigin not allowed\n"
      );
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  } else if (pathname !== "/vite-hmr") {
    socket.destroy();
  }
});
function getStateSnapshot() {
  const confirmedBookings = bookings.filter((b) => b.status !== "Cancelled");
  const totalPassengersBooked = confirmedBookings.reduce((sum, b) => sum + b.passengerCount, 0);
  return {
    routes,
    vessels,
    schedules,
    alerts,
    maintenanceRequests,
    parks,
    programs,
    permits,
    newsEvents,
    harbour,
    recentEvents,
    supportTicketsCount: supportTickets.length,
    bookingsCount: confirmedBookings.length,
    totalPassengersBooked,
    serverTime: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function broadcastEvent(type, data) {
  const payload = {
    type,
    data,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
  const encoded = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(encoded);
    }
  }
}
wss.on("connection", (ws) => {
  const initial = {
    type: "state:sync",
    data: getStateSnapshot(),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
  ws.send(JSON.stringify(initial));
});
let tickCounter = 0;
setInterval(() => {
  if (harbour.simulationPaused || wss.clients.size === 0) {
    return;
  }
  tickCounter += 1;
  const stepBase = 0.014 * harbour.simulationSpeed;
  for (const v of vessels) {
    if (v.status !== "Active") {
      v.speedKnots = 0;
      continue;
    }
    const route = routes.find((r) => r.id === v.assignedRouteId);
    const crossingMins = route ? route.crossingMinutes : 13;
    if (v.heading === "Docked") {
      v.heading = "Southbound";
    }
    if (v.heading === "Southbound") {
      v.routeProgress = Math.min(1, Number((v.routeProgress + stepBase).toFixed(3)));
      v.speedKnots = Number((10.5 + Math.sin(tickCounter * 0.4 + v.capacity) * 0.6).toFixed(1));
      v.etaMinutes = Math.max(1, Math.ceil((1 - v.routeProgress) * crossingMins));
      if (v.routeProgress >= 1) {
        v.heading = "Northbound";
        v.etaMinutes = crossingMins;
        pushLiveEvent(
          "vessel",
          `${v.name} docked at ${route?.destinationTerminal || v.assignedRouteId}; boarding return crossing`
        );
      }
    } else if (v.heading === "Northbound") {
      v.routeProgress = Math.max(0, Number((v.routeProgress - stepBase).toFixed(3)));
      v.speedKnots = Number((10.3 + Math.cos(tickCounter * 0.35 + v.capacity) * 0.6).toFixed(1));
      v.etaMinutes = Math.max(1, Math.ceil(v.routeProgress * crossingMins));
      if (v.routeProgress <= 0) {
        v.heading = "Southbound";
        v.etaMinutes = crossingMins;
        pushLiveEvent("vessel", `${v.name} arrived at Jack Layton Terminal (${route?.pier || "Pier"})`);
      }
    }
  }
  const severeMode = harbour.windKnots > 25;
  const minWind = severeMode ? 25.8 : 6.2;
  const maxWind = severeMode ? 33.4 : 18.5;
  const baseTarget = severeMode ? 28.8 : 10.4;
  const waveOscillation = Math.sin(tickCounter * 0.42 * harbour.simulationSpeed) * 0.55 + (Math.random() - 0.5) * 0.7;
  const pullToBase = (baseTarget - harbour.windKnots) * 0.12;
  harbour.windKnots = Number(
    Math.max(minWind, Math.min(maxWind, harbour.windKnots + waveOscillation + pullToBase)).toFixed(1)
  );
  harbour.waveHeightM = Number(
    Math.max(
      0.18,
      Math.min(
        1.65,
        0.14 + harbour.windKnots * 0.036 + Math.cos(tickCounter * 0.55) * 0.03
      )
    ).toFixed(2)
  );
  if (tickCounter % 8 === 0) {
    const dirs = ["WSW", "SW", "W", "WSW"];
    harbour.windDirection = dirs[Math.floor(tickCounter / 8) % dirs.length];
  }
  syncLatestHarbourHistory(true);
  broadcastEvent("telemetry:tick", {
    vessels,
    harbour,
    recentEvents,
    serverTime: (/* @__PURE__ */ new Date()).toISOString()
  });
}, 1e3);
function requireStaffRole(allowedRoles) {
  return (req, res, next) => {
    const session = extractSession(req);
    if (!session) {
      res.status(401).json({ error: "Authentication required. Please sign in to the Staff Portal." });
      return;
    }
    if (!allowedRoles.includes(session.role)) {
      res.status(403).json({ error: `Role '${session.role}' is not authorized for this action.` });
      return;
    }
    req.staffSession = session;
    next();
  };
}
app.get("/api/auth/status", (req, res) => {
  const envConfigured = (process.env.STAFF_ACCESS_PASSCODE || "").trim().length > 0;
  const requiresBootstrap = !envConfigured && claimedStaffCredential === null;
  const session = extractSession(req);
  res.json({
    requiresBootstrap,
    envConfigured,
    authenticated: session !== null,
    session
  });
});
app.post("/api/auth/bootstrap", (req, res) => {
  const envConfigured = (process.env.STAFF_ACCESS_PASSCODE || "").trim().length > 0;
  if (envConfigured || claimedStaffCredential !== null) {
    res.status(403).json({ error: "Staff access passcode is already configured." });
    return;
  }
  const { passcode, role, name } = req.body;
  if (typeof passcode !== "string" || passcode.trim().length < 6 || passcode.trim().length > 64) {
    res.status(400).json({ error: "Passcode must be between 6 and 64 characters." });
    return;
  }
  const cleanRole = role === "mechanic" || role === "management" ? role : "staff";
  const cleanName = typeof name === "string" && name.trim().length >= 2 ? name.trim().slice(0, 60) : "PF&R Duty Supervisor";
  claimedStaffCredential = hashPasscode(passcode.trim());
  const session = {
    role: cleanRole,
    name: cleanName,
    badgeId: `PFR-${Math.floor(1e3 + Math.random() * 9e3)}`
  };
  const token = signToken(session);
  res.status(201).json({ token, session });
});
app.post("/api/auth/login", (req, res) => {
  const envConfigured = (process.env.STAFF_ACCESS_PASSCODE || "").trim().length > 0;
  if (!envConfigured && claimedStaffCredential === null) {
    res.status(409).json({ error: "Initial staff passcode setup is required first." });
    return;
  }
  const { passcode, role, name } = req.body;
  if (typeof passcode !== "string" || !verifyPasscode(passcode.trim())) {
    res.status(401).json({ error: "Invalid staff access passcode." });
    return;
  }
  const cleanRole = role === "mechanic" || role === "management" ? role : "staff";
  const defaultNames = {
    staff: "Harbour Operations Officer",
    mechanic: "Marine Fleet Mechanic",
    management: "Director of Waterfront Ops"
  };
  const cleanName = typeof name === "string" && name.trim().length >= 2 ? name.trim().slice(0, 60) : defaultNames[cleanRole];
  const session = {
    role: cleanRole,
    name: cleanName,
    badgeId: `PFR-${Math.floor(1e3 + Math.random() * 9e3)}`
  };
  const token = signToken(session);
  res.json({ token, session });
});
app.post("/api/harbour/controls", (req, res) => {
  const { action, speed } = req.body;
  if (action === "toggle_pause") {
    harbour.simulationPaused = !harbour.simulationPaused;
    pushLiveEvent(
      "harbour",
      harbour.simulationPaused ? "Live harbour telemetry paused" : "Live harbour telemetry resumed"
    );
  } else if (action === "set_speed") {
    if (speed === 1 || speed === 2 || speed === 5) {
      harbour.simulationSpeed = speed;
      pushLiveEvent("harbour", `Harbour telemetry playback set to ${speed}x`);
    }
  } else if (action === "dispatch_standby") {
    const trillium = vessels.find((v) => v.id === "trillium");
    if (trillium) {
      if (trillium.status === "Standby" || trillium.status === "Docked") {
        trillium.status = "Active";
        trillium.heading = "Southbound";
        trillium.routeProgress = 0.08;
        trillium.speedKnots = 9.2;
        trillium.etaMinutes = 14;
        trillium.passengersOnBoard = 310;
        pushLiveEvent("vessel", "Standby paddle steamer MV Trillium deployed to Centre Island peak relief");
      } else {
        trillium.status = "Standby";
        trillium.heading = "Docked";
        trillium.routeProgress = 0;
        trillium.speedKnots = 0;
        trillium.etaMinutes = 0;
        trillium.passengersOnBoard = 0;
        pushLiveEvent("vessel", "MV Trillium returned to standby berth at Gate 1");
      }
    }
  } else if (action === "peak_surge") {
    const target = schedules.find(
      (s) => s.status !== "Cancelled" && s.status !== "Departed" && s.capacity - s.bookedCount >= 25
    );
    if (target) {
      const added = Math.min(45, target.capacity - target.bookedCount);
      target.bookedCount += added;
      target.isPeak = true;
      pushLiveEvent(
        "booking",
        `Group boarding surge: +${added} passengers confirmed on ${target.vesselName} (${target.departureTime})`
      );
    }
  } else if (action === "weather_gust") {
    const severe = harbour.windKnots <= 25;
    harbour.windKnots = severe ? 28.4 : 8.8;
    harbour.waveHeightM = severe ? 1.24 : 0.32;
    syncLatestHarbourHistory();
    pushLiveEvent(
      "alert",
      severe ? `Severe Weather Warning: Lake Ontario gusts at ${harbour.windKnots} kts ${harbour.windDirection} \u2014 ferry delays possible` : `Marine weather cleared: Winds calm at ${harbour.windKnots} kts`
    );
  } else {
    res.status(400).json({ error: "Unknown harbour control action." });
    return;
  }
  broadcastEvent("state:sync", getStateSnapshot());
  res.json(getStateSnapshot());
});
app.get("/api/state", (_req, res) => {
  res.json(getStateSnapshot());
});
app.post("/api/analytics/event", (req, res) => {
  const { sessionId, eventType, tab, isMobile, durationMs } = req.body;
  if (typeof sessionId !== "string" || sessionId.trim().length < 4 || sessionId.trim().length > 80) {
    res.status(400).json({ error: "Valid sessionId is required." });
    return;
  }
  const cleanId = sessionId.trim();
  const existing = analyticsSessions.get(cleanId) || {
    isMobile: Boolean(isMobile),
    pageViews: 0,
    interactions: 0,
    durationMs: 0,
    updatedAt: Date.now()
  };
  if (typeof isMobile === "boolean") {
    existing.isMobile = isMobile;
  }
  if (eventType === "pageview") {
    existing.pageViews += 1;
    if (tab === "ferry") {
      liveFerryInfoVisits += 1;
    }
  } else if (eventType === "interaction") {
    existing.interactions += 1;
  }
  if (typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 0) {
    existing.durationMs = Math.max(existing.durationMs, Math.min(36e5, Math.round(durationMs)));
  }
  existing.updatedAt = Date.now();
  analyticsSessions.set(cleanId, existing);
  if (analyticsSessions.size > 5e3) {
    const oldestKey = analyticsSessions.keys().next().value;
    if (oldestKey) analyticsSessions.delete(oldestKey);
  }
  res.status(202).json({ ok: true });
});
app.get("/api/search", (req, res) => {
  const rawQ = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  if (!rawQ) {
    res.json({ routes: [], schedules: [], parks: [], programs: [], alerts: [] });
    return;
  }
  const matchedRoutes = routes.filter(
    (r) => r.name.toLowerCase().includes(rawQ) || r.destinationTerminal.toLowerCase().includes(rawQ) || r.highlights.some((h) => h.toLowerCase().includes(rawQ))
  );
  const matchedSchedules = schedules.filter(
    (s) => s.vesselName.toLowerCase().includes(rawQ) || s.departureTime.toLowerCase().includes(rawQ) || s.gate.toLowerCase().includes(rawQ) || s.status.toLowerCase().includes(rawQ)
  );
  const matchedParks = parks.filter(
    (p) => p.name.toLowerCase().includes(rawQ) || p.district.toLowerCase().includes(rawQ) || p.amenities.some((a) => a.toLowerCase().includes(rawQ))
  );
  const matchedPrograms = programs.filter(
    (pr) => pr.title.toLowerCase().includes(rawQ) || pr.location.toLowerCase().includes(rawQ) || pr.category.toLowerCase().includes(rawQ)
  );
  const matchedAlerts = alerts.filter(
    (a) => a.active && (a.title.toLowerCase().includes(rawQ) || a.message.toLowerCase().includes(rawQ))
  );
  liveSearchTotalCount += 1;
  const totalHits = matchedRoutes.length + matchedSchedules.length + matchedParks.length + matchedPrograms.length + matchedAlerts.length;
  if (totalHits > 0) {
    liveSearchSuccessCount += 1;
  }
  res.json({
    routes: matchedRoutes,
    schedules: matchedSchedules,
    parks: matchedParks,
    programs: matchedPrograms,
    alerts: matchedAlerts
  });
});
app.get("/api/bookings", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  if (!q) {
    const session = extractSession(req);
    if (session) {
      res.json({ bookings });
      return;
    }
    res.json({ bookings: bookings.slice(0, 2).map((b) => ({ ...b, email: "hidden@citizen" })) });
    return;
  }
  const matched = bookings.filter(
    (b) => b.ticketCode.toLowerCase() === q || b.email.toLowerCase() === q
  );
  res.json({ bookings: matched });
});
app.post("/api/bookings", (req, res) => {
  const {
    scheduleId,
    passengerName,
    email,
    passengerType,
    passengerCount,
    roundTrip,
    bicycleCount
  } = req.body;
  if (typeof scheduleId !== "string") {
    res.status(400).json({ error: "Valid scheduleId is required." });
    return;
  }
  const schedule = schedules.find((s) => s.id === scheduleId);
  if (!schedule) {
    res.status(404).json({ error: "Selected ferry departure was not found." });
    return;
  }
  if (schedule.status === "Cancelled" || schedule.status === "Departed") {
    res.status(409).json({ error: `Cannot book crossing with status "${schedule.status}".` });
    return;
  }
  if (typeof passengerName !== "string" || passengerName.trim().length < 2) {
    res.status(400).json({ error: "Passenger full name is required." });
    return;
  }
  if (typeof email !== "string" || !email.includes("@") || email.trim().length < 5) {
    res.status(400).json({ error: "Valid email address is required for digital ticket delivery." });
    return;
  }
  const count = Number(passengerCount);
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    res.status(400).json({ error: "Passenger count must be between 1 and 20 per transaction." });
    return;
  }
  const bikes = Number(bicycleCount ?? 0);
  if (!Number.isInteger(bikes) || bikes < 0 || bikes > count) {
    res.status(400).json({ error: "Bicycle count must be between 0 and passenger count." });
    return;
  }
  const seatsRemaining = schedule.capacity - schedule.bookedCount;
  if (count > seatsRemaining) {
    res.status(409).json({
      error: `Capacity exceeded: only ${seatsRemaining} seats remaining on ${schedule.vesselName} (${schedule.departureTime}).`,
      seatsRemaining
    });
    return;
  }
  const validTypes = [
    "Adult",
    "Senior / Youth",
    "Child",
    "Accessible Companion"
  ];
  const resolvedType = validTypes.includes(
    passengerType
  ) ? passengerType : "Adult";
  const unitFareCad = {
    Adult: 9.11,
    "Senior / Youth": 5.86,
    Child: 4.29,
    "Accessible Companion": 0
  };
  const isRoundTrip = Boolean(roundTrip);
  const route = routes.find((r) => r.id === schedule.routeId);
  schedule.bookedCount += count;
  const newBooking = {
    id: `bk-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
    ticketCode: `TOR-PFR-${Math.floor(1e3 + Math.random() * 9e3)}`,
    scheduleId: schedule.id,
    routeId: schedule.routeId,
    routeName: route ? route.name : schedule.routeId,
    departureTime: schedule.estimatedTime || schedule.departureTime,
    direction: schedule.direction,
    passengerName: passengerName.trim().slice(0, 80),
    email: email.trim().toLowerCase().slice(0, 100),
    passengerType: resolvedType,
    passengerCount: count,
    roundTrip: isRoundTrip,
    bicycleCount: bikes,
    status: "Confirmed",
    totalCad: Number((unitFareCad[resolvedType] * count).toFixed(2)),
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  bookings.unshift(newBooking);
  pushLiveEvent(
    "booking",
    `Ticket ${newBooking.ticketCode} issued for ${newBooking.passengerCount} pax on ${schedule.vesselName} (${schedule.departureTime})`
  );
  broadcastEvent("booking:created", { booking: newBooking, schedule });
  broadcastEvent("schedule:updated", schedule);
  broadcastEvent("state:sync", getStateSnapshot());
  res.status(201).json({ booking: newBooking, schedule });
});
app.post("/api/bookings/:id/checkin", (req, res) => {
  const booking = bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  const session = extractSession(req);
  const { ticketCode } = req.body;
  if (!session && (!ticketCode || String(ticketCode).trim().toUpperCase() !== booking.ticketCode)) {
    res.status(403).json({ error: "Matching ticket code required for gate check-in." });
    return;
  }
  if (booking.status === "Cancelled") {
    res.status(409).json({ error: "Cancelled tickets cannot be checked in." });
    return;
  }
  if (booking.status === "Checked In") {
    res.json({ booking });
    return;
  }
  booking.status = "Checked In";
  const schedule = schedules.find((s) => s.id === booking.scheduleId);
  const vessel = schedule ? vessels.find((v) => v.id === schedule.vesselId) : void 0;
  if (vessel) {
    vessel.passengersOnBoard = Math.min(vessel.capacity, vessel.passengersOnBoard + booking.passengerCount);
    broadcastEvent("vessel:updated", vessel);
  }
  pushLiveEvent(
    "booking",
    `Gate scan verified: ${booking.ticketCode} (${booking.passengerCount} pax) checked in at ${schedule?.gate || "Terminal"}`
  );
  broadcastEvent("booking:checkedin", { booking });
  broadcastEvent("state:sync", getStateSnapshot());
  res.json({ booking, vessel });
});
app.patch("/api/bookings/:id/cancel", (req, res) => {
  const booking = bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  const session = extractSession(req);
  const { ticketCode } = req.body;
  if (!session && (!ticketCode || String(ticketCode).trim().toUpperCase() !== booking.ticketCode)) {
    res.status(403).json({ error: "Ticket code verification required to cancel booking." });
    return;
  }
  if (booking.status === "Cancelled") {
    res.status(409).json({ error: "Ticket is already cancelled." });
    return;
  }
  const wasCheckedIn = booking.status === "Checked In";
  booking.status = "Cancelled";
  const schedule = schedules.find((s) => s.id === booking.scheduleId);
  if (schedule) {
    schedule.bookedCount = Math.max(0, schedule.bookedCount - booking.passengerCount);
    if (wasCheckedIn) {
      const vessel = vessels.find((v) => v.id === schedule.vesselId);
      if (vessel) {
        vessel.passengersOnBoard = Math.max(0, vessel.passengersOnBoard - booking.passengerCount);
      }
    }
    broadcastEvent("schedule:updated", schedule);
  }
  pushLiveEvent("booking", `Ticket ${booking.ticketCode} cancelled; ${booking.passengerCount} seat(s) released`);
  broadcastEvent("booking:cancelled", { bookingId: booking.id });
  broadcastEvent("state:sync", getStateSnapshot());
  res.json({ booking, schedule });
});
app.post("/api/programs/:id/enroll", (req, res) => {
  const program = programs.find((p) => p.id === req.params.id);
  if (!program) {
    res.status(404).json({ error: "Program not found." });
    return;
  }
  if (program.enrolledCount >= program.capacity) {
    res.status(409).json({ error: "This recreation program is currently at full capacity." });
    return;
  }
  const { participantName, email } = req.body;
  if (typeof participantName !== "string" || participantName.trim().length < 2) {
    res.status(400).json({ error: "Participant name is required." });
    return;
  }
  if (typeof email !== "string" || !email.includes("@")) {
    res.status(400).json({ error: "Valid email is required." });
    return;
  }
  program.enrolledCount += 1;
  const enrollment = {
    id: `enr-${Date.now()}`,
    programId: program.id,
    programTitle: program.title,
    participantName: participantName.trim().slice(0, 80),
    email: email.trim().toLowerCase().slice(0, 100),
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  programEnrollments.unshift(enrollment);
  pushLiveEvent(
    "booking",
    `${enrollment.participantName} registered for ${program.title}`
  );
  broadcastEvent("program:updated", program);
  broadcastEvent("state:sync", getStateSnapshot());
  res.status(201).json({ enrollment, program });
});
app.post("/api/programs/enroll-batch", (req, res) => {
  const { programIds, participantName, email } = req.body;
  if (!Array.isArray(programIds) || programIds.length === 0 || programIds.length > 12) {
    res.status(400).json({ error: "Select at least 1 recreation program to register." });
    return;
  }
  if (typeof participantName !== "string" || participantName.trim().length < 2) {
    res.status(400).json({ error: "Participant name is required." });
    return;
  }
  if (typeof email !== "string" || !email.includes("@")) {
    res.status(400).json({ error: "Valid email is required." });
    return;
  }
  const uniqueIds = Array.from(
    new Set(programIds.filter((id) => typeof id === "string"))
  );
  const selectedPrograms = uniqueIds.map((id) => programs.find((p) => p.id === id)).filter((p) => Boolean(p));
  if (selectedPrograms.length !== uniqueIds.length || selectedPrograms.length === 0) {
    res.status(404).json({ error: "One or more selected programs could not be found." });
    return;
  }
  const fullProgram = selectedPrograms.find((p) => p.enrolledCount >= p.capacity);
  if (fullProgram) {
    res.status(409).json({
      error: `${fullProgram.title} is currently at full capacity.`
    });
    return;
  }
  const cleanName = participantName.trim().slice(0, 80);
  const cleanEmail = email.trim().toLowerCase().slice(0, 100);
  const createdEnrollments = [];
  for (const prog of selectedPrograms) {
    prog.enrolledCount += 1;
    const enrollment = {
      id: `enr-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
      programId: prog.id,
      programTitle: prog.title,
      participantName: cleanName,
      email: cleanEmail,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    programEnrollments.unshift(enrollment);
    createdEnrollments.push(enrollment);
    broadcastEvent("program:updated", prog);
  }
  pushLiveEvent(
    "booking",
    `${cleanName} registered in ${createdEnrollments.length} recreation program${createdEnrollments.length === 1 ? "" : "s"}`
  );
  broadcastEvent("state:sync", getStateSnapshot());
  res.status(201).json({
    enrollments: createdEnrollments,
    programs: selectedPrograms,
    totalFeeCad: selectedPrograms.reduce((sum, p) => sum + p.feeCad, 0)
  });
});
app.post("/api/parks/:id/report", (req, res) => {
  const park = parks.find((p) => p.id === req.params.id);
  if (!park) {
    res.status(404).json({ error: "Park or waterfront facility not found." });
    return;
  }
  const { status, note } = req.body;
  if (status === "clear") {
    park.citizenClearReports = (park.citizenClearReports ?? 0) + 1;
    park.trailStatus = "Open";
    if (typeof note === "string" && note.trim().length > 0) {
      park.advisory = `Citizen report: ${note.trim().slice(0, 140)}`;
    }
    pushLiveEvent("harbour", `Trail verified clear at ${park.name} (${park.citizenClearReports} reports)`);
  } else if (status === "caution") {
    park.trailStatus = "Caution";
    park.advisory = typeof note === "string" && note.trim().length >= 4 ? `Citizen caution: ${note.trim().slice(0, 140)}` : "Citizen caution logged: wet pavement or seasonal surface watch.";
    pushLiveEvent("alert", `Trail caution logged at ${park.name}`);
  } else {
    res.status(400).json({ error: 'Report status must be "clear" or "caution".' });
    return;
  }
  broadcastEvent("state:sync", getStateSnapshot());
  res.json({ park });
});
app.post("/api/permits", (req, res) => {
  const { permitType, parkName, requestedDate, attendees, applicantName, applicantEmail, notes } = req.body;
  const validTypes = [
    "Picnic Shelter",
    "Sports Field",
    "Special Event",
    "Community Gathering"
  ];
  if (!validTypes.includes(permitType)) {
    res.status(400).json({ error: "Invalid permit type." });
    return;
  }
  if (typeof parkName !== "string" || parkName.trim().length < 3) {
    res.status(400).json({ error: "Park location is required." });
    return;
  }
  if (typeof requestedDate !== "string" || requestedDate.trim().length < 8) {
    res.status(400).json({ error: "Requested date is required." });
    return;
  }
  const count = Number(attendees);
  if (!Number.isInteger(count) || count < 1 || count > 1e3) {
    res.status(400).json({ error: "Expected attendees must be between 1 and 1,000." });
    return;
  }
  if (typeof applicantName !== "string" || applicantName.trim().length < 2) {
    res.status(400).json({ error: "Applicant name is required." });
    return;
  }
  if (typeof applicantEmail !== "string" || !applicantEmail.includes("@")) {
    res.status(400).json({ error: "Valid applicant email is required." });
    return;
  }
  const newPermit = {
    id: `prm-${Date.now()}`,
    referenceCode: `PFR-PRM-${Math.floor(3e3 + Math.random() * 6999)}`,
    permitType,
    parkName: parkName.trim().slice(0, 100),
    requestedDate: requestedDate.trim().slice(0, 20),
    attendees: count,
    applicantName: applicantName.trim().slice(0, 80),
    applicantEmail: applicantEmail.trim().toLowerCase().slice(0, 100),
    notes: typeof notes === "string" ? notes.trim().slice(0, 300) : "",
    status: "Pending Review",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  permits.unshift(newPermit);
  broadcastEvent("permit:created", newPermit);
  broadcastEvent("state:sync", getStateSnapshot());
  res.status(201).json({ permit: newPermit });
});
app.post("/api/support", (req, res) => {
  const { topic, name, email, message } = req.body;
  const validTopics = [
    "Ferry & Ticketing",
    "Parks & Trails",
    "Accessibility",
    "Permits & Programs",
    "311 General"
  ];
  const cleanTopic = validTopics.includes(topic) ? topic : "311 General";
  if (typeof name !== "string" || name.trim().length < 2) {
    res.status(400).json({ error: "Your name is required." });
    return;
  }
  if (typeof email !== "string" || !email.includes("@")) {
    res.status(400).json({ error: "Valid email is required." });
    return;
  }
  if (typeof message !== "string" || message.trim().length < 8) {
    res.status(400).json({ error: "Please describe your inquiry (at least 8 characters)." });
    return;
  }
  const ticket = {
    id: `sup-${Date.now()}`,
    referenceCode: `311-PFR-${Math.floor(1e4 + Math.random() * 89999)}`,
    topic: cleanTopic,
    name: name.trim().slice(0, 80),
    email: email.trim().toLowerCase().slice(0, 100),
    message: message.trim().slice(0, 800),
    status: "Open",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  supportTickets.unshift(ticket);
  broadcastEvent("support:created", { referenceCode: ticket.referenceCode });
  broadcastEvent("state:sync", getStateSnapshot());
  res.status(201).json({ ticket });
});
app.patch("/api/schedules/:id", requireStaffRole(["staff"]), (req, res) => {
  const schedule = schedules.find((s) => s.id === req.params.id);
  if (!schedule) {
    res.status(404).json({ error: "Schedule not found." });
    return;
  }
  const { status, delayMinutes, gate, notes, estimatedTime } = req.body;
  const validStatuses = ["On Time", "Boarding", "Departed", "Delayed", "Cancelled"];
  if (status !== void 0) {
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: "Invalid schedule status." });
      return;
    }
    schedule.status = status;
  }
  if (delayMinutes !== void 0) {
    const dm = Number(delayMinutes);
    if (!Number.isFinite(dm) || dm < 0 || dm > 240) {
      res.status(400).json({ error: "Delay minutes must be between 0 and 240." });
      return;
    }
    schedule.delayMinutes = Math.round(dm);
    if (schedule.delayMinutes > 0 && schedule.status === "On Time") {
      schedule.status = "Delayed";
    }
  }
  if (typeof gate === "string" && gate.trim().length > 0) {
    schedule.gate = gate.trim().slice(0, 24);
  }
  if (typeof notes === "string") {
    schedule.notes = notes.trim().slice(0, 200);
  }
  if (typeof estimatedTime === "string" && /^\d{2}:\d{2}$/.test(estimatedTime.trim())) {
    schedule.estimatedTime = estimatedTime.trim();
  } else if (schedule.delayMinutes === 0) {
    schedule.estimatedTime = schedule.departureTime;
  }
  const vessel = vessels.find((v) => v.id === schedule.vesselId);
  if (vessel && schedule.status === "Departed") {
    vessel.heading = schedule.direction === "To Island" ? "Southbound" : "Northbound";
    vessel.routeProgress = schedule.direction === "To Island" ? 0.15 : 0.85;
    broadcastEvent("vessel:updated", vessel);
  }
  pushLiveEvent(
    "alert",
    `Dispatch updated ${schedule.vesselName} (${schedule.departureTime}): ${schedule.status}`
  );
  broadcastEvent("schedule:updated", schedule);
  broadcastEvent("state:sync", getStateSnapshot());
  res.json({ schedule });
});
app.patch("/api/vessels/:id", requireStaffRole(["staff", "mechanic"]), (req, res) => {
  const vessel = vessels.find((v) => v.id === req.params.id);
  if (!vessel) {
    res.status(404).json({ error: "Vessel not found." });
    return;
  }
  const { status, routeProgress, heading, assignedRouteId } = req.body;
  if (status === "Active" || status === "Standby" || status === "Maintenance" || status === "Docked") {
    vessel.status = status;
  }
  if (routeProgress !== void 0) {
    const p = Number(routeProgress);
    if (Number.isFinite(p) && p >= 0 && p <= 1) {
      vessel.routeProgress = Number(p.toFixed(2));
    }
  }
  if (heading === "Southbound" || heading === "Northbound" || heading === "Docked") {
    vessel.heading = heading;
  }
  if (assignedRouteId === "centre-island" || assignedRouteId === "wards-island" || assignedRouteId === "hanlans-point") {
    vessel.assignedRouteId = assignedRouteId;
  }
  broadcastEvent("vessel:updated", vessel);
  broadcastEvent("state:sync", getStateSnapshot());
  res.json({ vessel });
});
app.post("/api/alerts", requireStaffRole(["staff"]), (req, res) => {
  const session = req.staffSession;
  const { title, message, severity, routeId } = req.body;
  if (typeof title !== "string" || title.trim().length < 4) {
    res.status(400).json({ error: "Alert title is required." });
    return;
  }
  if (typeof message !== "string" || message.trim().length < 8) {
    res.status(400).json({ error: "Alert message is required." });
    return;
  }
  const validSeverities = ["advisory", "delay", "disruption", "peak"];
  const cleanSeverity = validSeverities.includes(severity) ? severity : "advisory";
  const validRoute = routeId === "centre-island" || routeId === "wards-island" || routeId === "hanlans-point" ? routeId : "all";
  const newAlert = {
    id: `al-${Date.now()}`,
    title: title.trim().slice(0, 120),
    message: message.trim().slice(0, 360),
    severity: cleanSeverity,
    routeId: validRoute,
    active: true,
    createdBy: `${session.name} (${session.badgeId})`,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  alerts.unshift(newAlert);
  pushLiveEvent("alert", `Alert published: ${newAlert.title}`);
  broadcastEvent("alert:created", newAlert);
  broadcastEvent("state:sync", getStateSnapshot());
  res.status(201).json({ alert: newAlert });
});
app.patch("/api/alerts/:id", requireStaffRole(["staff"]), (req, res) => {
  const alert = alerts.find((a) => a.id === req.params.id);
  if (!alert) {
    res.status(404).json({ error: "Alert not found." });
    return;
  }
  const { active } = req.body;
  alert.active = Boolean(active);
  if (!alert.active) {
    alert.resolvedAt = (/* @__PURE__ */ new Date()).toISOString();
  } else {
    delete alert.resolvedAt;
  }
  broadcastEvent("alert:updated", alert);
  broadcastEvent("state:sync", getStateSnapshot());
  res.json({ alert });
});
app.post("/api/maintenance", requireStaffRole(["staff", "mechanic"]), (req, res) => {
  const session = req.staffSession;
  const { vesselId, issueTitle, description, priority, dockingImpact } = req.body;
  const vessel = vessels.find((v) => v.id === vesselId);
  if (!vessel) {
    res.status(404).json({ error: "Target ferry vessel not found." });
    return;
  }
  if (typeof issueTitle !== "string" || issueTitle.trim().length < 4) {
    res.status(400).json({ error: "Issue title is required." });
    return;
  }
  const validPriorities = ["Routine", "Urgent", "Safety Critical"];
  const cleanPriority = validPriorities.includes(priority) ? priority : "Routine";
  const validImpact = [
    "None",
    "Reduced Speed",
    "Out of Service"
  ];
  const cleanImpact = validImpact.includes(dockingImpact) ? dockingImpact : "None";
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const mr = {
    id: `mr-${Date.now()}`,
    vesselId: vessel.id,
    vesselName: vessel.name,
    issueTitle: issueTitle.trim().slice(0, 120),
    description: typeof description === "string" && description.trim().length > 0 ? description.trim().slice(0, 400) : "Field inspection requested by Harbour Operations.",
    priority: cleanPriority,
    status: "Requested",
    dockingImpact: cleanImpact,
    requestedBy: `${session.name}`,
    assignedMechanic: null,
    mechanicNotes: "",
    createdAt: now,
    updatedAt: now
  };
  if (cleanImpact === "Out of Service") {
    vessel.status = "Maintenance";
    vessel.heading = "Docked";
    vessel.routeProgress = 0;
    vessel.speedKnots = 0;
    broadcastEvent("vessel:updated", vessel);
  }
  maintenanceRequests.unshift(mr);
  pushLiveEvent("maintenance", `New ${cleanPriority} work order logged for ${vessel.name}`);
  broadcastEvent("maintenance:created", mr);
  broadcastEvent("state:sync", getStateSnapshot());
  res.status(201).json({ maintenanceRequest: mr });
});
app.patch("/api/maintenance/:id", requireStaffRole(["mechanic", "staff"]), (req, res) => {
  const session = req.staffSession;
  const mr = maintenanceRequests.find((m) => m.id === req.params.id);
  if (!mr) {
    res.status(404).json({ error: "Maintenance request not found." });
    return;
  }
  const { action, mechanicNotes } = req.body;
  if (typeof mechanicNotes === "string") {
    mr.mechanicNotes = mechanicNotes.trim().slice(0, 400);
  }
  const vessel = vessels.find((v) => v.id === mr.vesselId);
  if (action === "accept") {
    if (session.role !== "mechanic" && session.role !== "staff") {
      res.status(403).json({ error: "Only mechanics or operations staff can accept maintenance requests." });
      return;
    }
    mr.status = "Accepted";
    mr.assignedMechanic = `${session.name} (${session.badgeId})`;
    pushLiveEvent("maintenance", `Mechanic ${session.name} accepted ${mr.vesselName} work order`);
  } else if (action === "start") {
    mr.status = "In Progress";
    if (!mr.assignedMechanic) {
      mr.assignedMechanic = `${session.name} (${session.badgeId})`;
    }
    if (vessel && mr.dockingImpact === "Out of Service") {
      vessel.status = "Maintenance";
      vessel.speedKnots = 0;
      broadcastEvent("vessel:updated", vessel);
    }
  } else if (action === "complete") {
    mr.status = "Completed";
    if (vessel && vessel.status === "Maintenance") {
      vessel.status = "Active";
      vessel.heading = "Southbound";
      vessel.lastInspectionDate = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      broadcastEvent("vessel:updated", vessel);
    }
    pushLiveEvent("maintenance", `${mr.vesselName} cleared by mechanic ${session.name}`);
  } else {
    res.status(400).json({ error: "Valid action required: accept, start, or complete." });
    return;
  }
  mr.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  broadcastEvent("maintenance:updated", mr);
  broadcastEvent("state:sync", getStateSnapshot());
  res.json({ maintenanceRequest: mr, vessel });
});
app.patch("/api/permits/:id", requireStaffRole(["staff"]), (req, res) => {
  const session = req.staffSession;
  const permit = permits.find((p) => p.id === req.params.id);
  if (!permit) {
    res.status(404).json({ error: "Permit application not found." });
    return;
  }
  const { status } = req.body;
  const validStatuses = ["Pending Review", "Approved", "Declined"];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: "Invalid permit status." });
    return;
  }
  permit.status = status;
  permit.reviewedBy = `${session.name} (${session.badgeId})`;
  broadcastEvent("permit:updated", permit);
  broadcastEvent("state:sync", getStateSnapshot());
  res.json({ permit });
});
app.get("/api/management/metrics", requireStaffRole(["management", "staff"]), (_req, res) => {
  const totalCapacity = schedules.reduce((acc, s) => acc + s.capacity, 0);
  const totalBooked = schedules.reduce((acc, s) => acc + s.bookedCount, 0);
  const activeSchedules = schedules.filter((s) => s.status !== "Cancelled");
  const onTimeCount = activeSchedules.filter(
    (s) => s.status === "On Time" || s.status === "Boarding" || s.status === "Departed"
  ).length;
  const onTimeRate = activeSchedules.length > 0 ? Math.round(onTimeCount / activeSchedules.length * 100) : 100;
  const byRoute = routes.map((r) => {
    const routeSchedules = schedules.filter((s) => s.routeId === r.id);
    const routeCap = routeSchedules.reduce((sum, s) => sum + s.capacity, 0);
    const routeBooked = routeSchedules.reduce((sum, s) => sum + s.bookedCount, 0);
    return {
      routeId: r.id,
      routeName: r.name,
      departures: routeSchedules.length,
      capacity: routeCap,
      booked: routeBooked,
      utilizationPct: routeCap > 0 ? Math.round(routeBooked / routeCap * 100) : 0
    };
  });
  res.json({
    totalCapacity,
    totalBooked,
    utilizationPct: totalCapacity > 0 ? Math.round(totalBooked / totalCapacity * 100) : 0,
    onTimeRate,
    activeAlertsCount: alerts.filter((a) => a.active).length,
    openMaintenanceCount: maintenanceRequests.filter((m) => m.status !== "Completed").length,
    pendingPermitsCount: permits.filter((p) => p.status === "Pending Review").length,
    supportTicketsCount: supportTickets.length,
    byRoute,
    supportTickets,
    engagement: computeEngagementMetrics()
  });
});
app.get("/api/cms/status", (_req, res) => {
  const cfg = getCmsConfig();
  res.json({
    provider: cfg.provider,
    configured: cfg.configured,
    counts: {
      parks: parks.length,
      programs: programs.length,
      newsEvents: newsEvents.length
    }
  });
});
app.post("/api/cms/sync", requireStaffRole(["staff", "management"]), async (_req, res) => {
  const result = await hydrateFromHeadlessCms({ parks, programs, newsEvents });
  if (result.synced) {
    broadcastEvent("state:sync", getStateSnapshot());
  }
  res.json(result);
});
async function startServer() {
  await hydrateFromHeadlessCms({ parks, programs, newsEvents });
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: {
          server,
          path: "/vite-hmr"
        }
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(path.join(distDir, "index.html"))) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    } else {
      app.get("/", (_req, res) => {
        res.json({
          service: "Toronto PF&R Ferry Operations & Park Services API",
          status: "ok",
          health: "/healthz"
        });
      });
    }
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Toronto PF&R server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer();
