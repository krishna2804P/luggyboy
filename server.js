/**
 * LUGGYBOY MASTER BACKEND — server.js
 * STATION FLOW | CROSS-PLATFORM (PF-4 RULE) | ₹50/PERSON + ₹30/BAG + ₹30 CONVENIENCE
 * COUPONS: FIRST50, AAROHI, STARTUP20, LUGGY30
 * RAPIDO OTP FLOW | DIGITAL BILL | RATINGS & ISSUE LOGS
 */

const express = require('express');
const cors    = require('cors');
const fs      = require('fs');
const path    = require('path');
const { v4: uuidv4 } = require('uuid');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('.'));

const DB_FILE = path.join(__dirname, 'db.json');

const COUPONS = {
  FIRST50:   { type: 'first50', percent: 90, maxOff: 50, label: 'Up to 90% off on ride value (Max ₹50)' },
  AAROHI:    { type: 'percent_total', percent: 100, label: '100% OFF Special Pass' },
  STARTUP20: { type: 'flat', amount: 20, label: 'Flat ₹20 OFF' },
  LUGGY30:   { type: 'flat', amount: 30, label: 'Flat ₹30 OFF' }
};

function calculatePricing(personsNum, bagsNum, couponCodeRaw) {
  const personCost = personsNum * 50; // ₹50 per person
  const bagCost = bagsNum * 30;       // ₹30 per bag
  const porterRideValue = personCost + bagCost;
  const convenienceCharge = 30;       // ₹30 flat convenience
  const grossTotal = porterRideValue + convenienceCharge;

  const code = String(couponCodeRaw || '').trim().toUpperCase();
  const c = COUPONS[code];
  let discount = 0;

  if (c) {
    if (c.type === 'first50') {
      const raw = Math.round((porterRideValue * c.percent) / 100);
      discount = Math.min(raw, c.maxOff, grossTotal);
    } else if (c.type === 'percent_total') {
      discount = Math.min(Math.round((grossTotal * c.percent) / 100), grossTotal);
    } else if (c.type === 'flat') {
      discount = Math.min(c.amount, grossTotal);
    }
  }

  const total = Math.max(0, grossTotal - discount);
  // Convenience absorbs discount first; remaining adjusts on ride value
  const porterPayout = Math.max(0, porterRideValue - Math.max(0, discount - convenienceCharge));

  return {
    personCost,
    bagCost,
    porterRideValue,
    convenienceCharge,
    grossTotal,
    couponApplied: c ? code : null,
    discount,
    total,
    porterPayout
  };
}

function getDefaultDB() {
  return {
    users: [],
    otps: {},
    porters: [
      {
        id: 'P01',
        badgeId: 'LB-IND-101',
        name: 'Ravi Kumar',
        phone: '916267293870',
        area: 'Indore Junction (INDB)',
        evNumber: 'MP09-EV-104',
        photo: '',
        emergencyPhone: '919826000001',
        idType: 'Coolie Badge',
        idRef: 'INDB-441',
        consentAccepted: true,
        rating: 4.9,
        ratingCount: 120,
        active: true,
        emoji: '👨‍💼',
        trips: 820,
        earnings: 41000
      },
      {
        id: 'P02',
        badgeId: 'LB-IND-102',
        name: 'Suresh Patel',
        phone: '919222222222',
        area: 'Sarwate Bus Stand, Indore',
        evNumber: 'MP09-EV-208',
        photo: '',
        emergencyPhone: '919826000002',
        idType: 'Aadhaar Last 4',
        idRef: '7821',
        consentAccepted: true,
        rating: 4.8,
        ratingCount: 95,
        active: true,
        emoji: '🧑‍💼',
        trips: 640,
        earnings: 32000
      },
      {
        id: 'P03',
        badgeId: 'LB-IND-103',
        name: 'Mahesh Yadav',
        phone: '919333333333',
        area: 'Indore Junction (INDB)',
        evNumber: 'Cart Only',
        photo: '',
        emergencyPhone: '919826000003',
        idType: 'Coolie Badge',
        idRef: 'INDB-519',
        consentAccepted: true,
        rating: 4.7,
        ratingCount: 80,
        active: true,
        emoji: '👷',
        trips: 510,
        earnings: 25500
      }
    ],
    bookings: [],
    feedbacks: [],
    issues: [],
    joinRequests: []
  };
}

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      const def = getDefaultDB();
      return {
        users: parsed.users || def.users,
        otps: parsed.otps || def.otps,
        porters: Array.isArray(parsed.porters) && parsed.porters.length ? parsed.porters : def.porters,
        bookings: parsed.bookings || def.bookings,
        feedbacks: parsed.feedbacks || def.feedbacks,
        issues: parsed.issues || def.issues,
        joinRequests: parsed.joinRequests || def.joinRequests
      };
    }
  } catch (e) {
    console.error('DB Load Error:', e.message);
  }
  const fresh = getDefaultDB();
  saveDB(fresh);
  return fresh;
}

let DB = loadDB();

function saveDB(data = DB) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('DB Save Error:', e.message);
  }
}

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 10) return '91' + digits;
  return digits;
}

function detectCrossPlatform(pickup, drop, direction) {
  const p = String(pickup || '').toLowerCase();
  const d = String(drop || '').toLowerCase();
  const hasPF = p.includes('platform') || p.includes('pf') || d.includes('platform') || d.includes('pf');
  const involvesPF4 = p.includes('4') || d.includes('4');
  const isCrossPlatform = direction === 'cross_platform' || (hasPF && p !== d && p.includes('platform') && d.includes('platform'));
  return { isCrossPlatform, involvesPF4 };
}

/* 1. HEALTH & COUPONS */
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    status: 'LuggyBoy backend running',
    activePorters: DB.porters.filter(p => p.active).length,
    uptime: Math.floor(process.uptime()) + 's'
  });
});

app.post('/api/coupon/validate', (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const persons = Math.max(1, parseInt(req.body.persons, 10) || 1);
  const bags = Math.max(1, parseInt(req.body.bags, 10) || 1);
  const c = COUPONS[code];

  if (!c) return res.status(400).json({ ok: false, msg: 'Invalid coupon code' });
  const pricing = calculatePricing(persons, bags, code);
  res.json({
    ok: true,
    code,
    off: pricing.discount,
    label: `${c.label} (-₹${pricing.discount})`
  });
});

/* 2. AUTH */
app.post('/api/auth/login', (req, res) => {
  const rawPhone = String(req.body.phone || '').replace(/\D/g, '').slice(-10);
  if (rawPhone.length !== 10) return res.status(400).json({ ok: false, msg: 'Enter valid 10-digit mobile number' });

  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  DB.otps[rawPhone] = { otp, expires: Date.now() + 5 * 60 * 1000 };
  saveDB();
  res.json({ ok: true, msg: 'OTP generated', dev_otp: otp });
});

app.post('/api/auth/verify', (req, res) => {
  const rawPhone = String(req.body.phone || '').replace(/\D/g, '').slice(-10);
  const otp = String(req.body.otp || '').trim();
  const record = DB.otps[rawPhone];

  if (!record || record.otp !== otp || Date.now() > record.expires) {
    return res.status(400).json({ ok: false, msg: 'Invalid or expired OTP' });
  }

  delete DB.otps[rawPhone];
  let user = DB.users.find(u => u.phone === rawPhone);
  if (!user) {
    user = { phone: rawPhone, createdAt: Date.now() };
    DB.users.push(user);
  }
  saveDB();
  res.json({ ok: true, msg: 'Verified', user });
});

/* 3. PORTER ONBOARDING & DUTY TOGGLE */
app.get('/api/porters', (req, res) => {
  res.json({ ok: true, porters: DB.porters });
});

app.post('/api/porters/register', (req, res) => {
  const name = String(req.body.name || '').trim();
  const rawPhone = String(req.body.phone || '').replace(/\D/g, '').slice(-10);
  const area = String(req.body.area || 'Indore Junction (INDB)').trim();
  const badgeInput = String(req.body.badgeId || '').trim().toUpperCase();
  const evNumber = String(req.body.evNumber || '').trim().toUpperCase();
  const emergencyPhone = String(req.body.emergencyPhone || '').replace(/\D/g, '').slice(-10);
  const idType = String(req.body.idType || 'Coolie Badge / ID').trim();
  const idRef = String(req.body.idRef || '').trim();
  const photo = String(req.body.photo || '').trim();
  const consentAccepted = !!req.body.consentAccepted;

  if (!name || rawPhone.length !== 10) {
    return res.status(400).json({ ok: false, msg: 'Full name and 10-digit mobile number are required' });
  }
  if (!idRef || !emergencyPhone || emergencyPhone.length !== 10) {
    return res.status(400).json({ ok: false, msg: 'ID/Badge number and 10-digit emergency contact are required' });
  }
  if (!consentAccepted) {
    return res.status(400).json({ ok: false, msg: 'Please accept the Porter Safety & Responsibility Declaration' });
  }

  const fullPhone = '91' + rawPhone;
  let porter = DB.porters.find(p => String(p.phone || '').endsWith(rawPhone));

  if (porter) {
    porter.name = name;
    porter.area = area;
    porter.evNumber = evNumber || porter.evNumber || 'Cart Only';
    porter.emergencyPhone = '91' + emergencyPhone;
    porter.idType = idType;
    porter.idRef = idRef;
    if (photo) porter.photo = photo;
    if (badgeInput) porter.badgeId = badgeInput;
    porter.consentAccepted = true;
    porter.active = true;
  } else {
    const seq = 100 + DB.porters.length + 1;
    porter = {
      id: 'P' + Date.now().toString().slice(-4),
      badgeId: badgeInput || `LB-IND-${seq}`,
      name,
      phone: fullPhone,
      area,
      evNumber: evNumber || 'Cart Only',
      photo: photo || '',
      emergencyPhone: '91' + emergencyPhone,
      idType,
      idRef,
      consentAccepted: true,
      rating: 5.0,
      ratingCount: 1,
      active: true,
      emoji: '🪪',
      trips: 0,
      earnings: 0,
      verified: true,
      createdAt: Date.now()
    };
    DB.porters.push(porter);
  }

  saveDB();
  res.json({ ok: true, msg: 'Verified Porter Profile Created', porter });
});

app.patch('/api/porters/:id/toggle', (req, res) => {
  const porter = DB.porters.find(p => p.id === req.params.id);
  if (!porter) return res.status(404).json({ ok: false, msg: 'Porter not found' });

  porter.active = typeof req.body.active === 'boolean' ? req.body.active : !porter.active;
  saveDB();
  res.json({ ok: true, porter });
});

/* 4. BOOKING ENGINE */
app.post('/api/booking', (req, res) => {
  const {
    userPhone,
    direction,
    station,
    pickup,
    drop,
    persons,
    bags,
    couponCode,
    trainNo,
    coach,
    seat,
    minsBeforeArrival
  } = req.body;

  const cleanPhone = String(userPhone || '').replace(/\D/g, '').slice(-10);
  if (!cleanPhone || !pickup || !drop) {
    return res.status(400).json({ ok: false, msg: 'Phone, pickup, and drop are required' });
  }

  const { isCrossPlatform, involvesPF4 } = detectCrossPlatform(pickup, drop, direction);
  const minsNum = minsBeforeArrival !== undefined && minsBeforeArrival !== null && minsBeforeArrival !== ''
    ? Number(minsBeforeArrival)
    : null;

  if (isCrossPlatform && involvesPF4 && minsNum !== null && !Number.isNaN(minsNum) && minsNum < 40) {
    return res.status(400).json({
      ok: false,
      msg: 'Platform 4 cross-platform booking must be made at least 40 minutes before train arrival.'
    });
  }

  const personsNum = Math.max(1, parseInt(persons, 10) || 1);
  const bagsNum = Math.max(1, parseInt(bags, 10) || 1);
  const pricing = calculatePricing(personsNum, bagsNum, couponCode);

  const activePorters = DB.porters.filter(p => p.active);
  if (!activePorters.length) {
    return res.status(503).json({ ok: false, msg: 'No active porters online right now' });
  }

  const bId = 'LB' + Math.floor(10000 + Math.random() * 90000);

  const booking = {
    bookingId: bId,
    customerPhone: cleanPhone,
    direction: isCrossPlatform ? 'cross_platform' : (direction || 'to_platform'),
    isCrossPlatform,
    involvesPF4,
    minsBeforeArrival: minsNum,
    station: station || 'Indore Junction (INDB)',
    pickup,
    drop,
    trainNo: String(trainNo || '').trim(),
    coach: String(coach || '').trim().toUpperCase(),
    seat: String(seat || '').trim(),
    persons: personsNum,
    bags: bagsNum,
    personCost: pricing.personCost,
    bagCost: pricing.bagCost,
    porterRideValue: pricing.porterRideValue,
    convenienceCharge: pricing.convenienceCharge,
    grossTotal: pricing.grossTotal,
    couponApplied: pricing.couponApplied,
    discount: pricing.discount,
    total: pricing.total,
    porterPayout: pricing.porterPayout,
    status: 'pending',
    assignedPorter: null,
    startOtp: null,
    dropOtp: null,
    bill: null,
    customerRating: null,
    porterRating: null,
    createdAt: Date.now()
  };

  DB.bookings.push(booking);
  saveDB();

  res.json({ ok: true, booking, activeCount: activePorters.length });
});

app.post('/api/booking/accept', (req, res) => {
  const bookingId = String(req.body.bookingId || '').trim().toUpperCase();
  const porterId = String(req.body.porterId || '').trim();
  const booking = DB.bookings.find(b => b.bookingId === bookingId);
  const porter = DB.porters.find(p => p.id === porterId);

  if (!booking || !porter) {
    return res.status(404).json({ ok: false, msg: 'Booking or porter not found' });
  }

  if (booking.status !== 'pending' || booking.assignedPorter) {
    return res.status(409).json({ ok: false, msg: 'Already accepted by another porter' });
  }

  booking.startOtp = Math.floor(1000 + Math.random() * 9000).toString();
  booking.dropOtp  = Math.floor(1000 + Math.random() * 9000).toString();
  booking.status = 'confirmed';
  booking.assignedPorter = {
    id: porter.id,
    badgeId: porter.badgeId || `LB-${porter.id}`,
    name: porter.name,
    phone: normalizePhone(porter.phone),
    evNumber: porter.evNumber || 'Cart Only',
    photo: porter.photo || '',
    rating: porter.rating
  };

  saveDB();
  res.json({ ok: true, booking, porter });
});

/* 5. TRIP LIFECYCLE + DIGITAL BILL */
app.post('/api/booking/status', (req, res) => {
  const bookingId = String(req.body.bookingId || '').trim().toUpperCase();
  const b = DB.bookings.find(x => x.bookingId === bookingId);
  if (!b) return res.status(404).json({ ok: false, msg: 'Booking not found' });
  res.json({ ok: true, booking: b });
});

app.post('/api/booking/start', (req, res) => {
  const bookingId = String(req.body.bookingId || '').trim().toUpperCase();
  const otp = String(req.body.otp || '').trim();
  const b = DB.bookings.find(x => x.bookingId === bookingId);

  if (!b) return res.status(404).json({ ok: false, msg: 'Booking not found' });
  if (b.startOtp !== otp) return res.status(400).json({ ok: false, msg: 'Wrong Start OTP' });

  b.status = 'in_progress';
  b.startedAt = Date.now();
  saveDB();
  res.json({ ok: true, msg: 'Service Started — Drop Location Unlocked', booking: b });
});

app.post('/api/booking/end', (req, res) => {
  const bookingId = String(req.body.bookingId || '').trim().toUpperCase();
  const dropOtp = String(req.body.dropOtp || '').trim();
  const b = DB.bookings.find(x => x.bookingId === bookingId);

  if (!b) return res.status(404).json({ ok: false, msg: 'Booking not found' });
  if (b.status !== 'in_progress') return res.status(400).json({ ok: false, msg: 'Start OTP must be verified first' });
  if (b.dropOtp && dropOtp !== b.dropOtp) return res.status(400).json({ ok: false, msg: 'Wrong Drop OTP' });

  b.status = 'completed';
  b.endedAt = Date.now();
  const mins = Math.max(1, Math.ceil((b.endedAt - (b.startedAt || b.createdAt)) / 60000));
  const rideVal = b.porterRideValue || (((b.persons || 1) * 50) + ((b.bags || 1) * 30));
  const payout = b.porterPayout !== undefined ? b.porterPayout : rideVal;

  b.bill = {
    invoiceId: 'INV-' + b.bookingId,
    generatedAt: new Date().toISOString(),
    station: b.station,
    route: `${b.pickup} -> ${b.drop}`,
    isCrossPlatform: !!b.isCrossPlatform,
    trainInfo: b.trainNo ? `Train ${b.trainNo} | Coach ${b.coach || '-'} | Seat ${b.seat || '-'}` : null,
    porterName: b.assignedPorter ? b.assignedPorter.name : 'Verified Porter',
    porterBadge: b.assignedPorter ? b.assignedPorter.badgeId : 'LB-IND',
    evNumber: b.assignedPorter ? b.assignedPorter.evNumber : 'Cart Only',
    durationMins: mins,
    persons: b.persons || 1,
    bags: b.bags || 1,
    personFare: b.personCost || ((b.persons || 1) * 50),
    luggageFare: b.bagCost || ((b.bags || 1) * 30),
    porterRideValue: rideVal,
    convenienceCharge: b.convenienceCharge ?? 30,
    couponApplied: b.couponApplied || null,
    discount: b.discount || 0,
    porterPayout: payout,
    totalAmount: b.total
  };

  if (b.assignedPorter) {
    const p = DB.porters.find(x => x.id === b.assignedPorter.id);
    if (p) {
      p.trips = (p.trips || 0) + 1;
      p.earnings = (p.earnings || 0) + payout;
    }
  }

  saveDB();
  res.json({ ok: true, bill: b.bill, booking: b, msg: 'Trip Completed & Digital Bill Generated' });
});

/* 6. PORTER DUTY, RATINGS & ISSUE LOGS */
app.post('/api/porter/duty', (req, res) => {
  const phone = String(req.body.phone || '').replace(/\D/g, '').slice(-10);
  if (phone.length !== 10) return res.status(400).json({ ok: false, msg: 'Enter valid 10-digit phone number' });

  const porter = DB.porters.find(p => String(p.phone || '').endsWith(phone));
  if (!porter) {
    return res.status(404).json({ ok: false, msg: 'Porter not registered yet. Use Join Tab first.' });
  }

  const activeDuty = DB.bookings.find(
    b => b.assignedPorter &&
      String(b.assignedPorter.phone || '').endsWith(phone) &&
      ['confirmed', 'in_progress'].includes(b.status)
  );

  const pendingRequests = porter.active
    ? DB.bookings.filter(b => b.status === 'pending').sort((a, b) => b.createdAt - a.createdAt)
    : [];

  const completedTrips = DB.bookings
    .filter(b => b.assignedPorter && String(b.assignedPorter.phone || '').endsWith(phone) && b.status === 'completed')
    .slice(-5)
    .reverse();

  res.json({
    ok: true,
    porter,
    booking: activeDuty || null,
    pendingRequests,
    completedTrips
  });
});

app.post('/api/feedback', (req, res) => {
  const { bookingId, fromRole, rating, issueTag, comment } = req.body;
  const entry = {
    id: uuidv4(),
    bookingId: bookingId || '',
    fromRole: fromRole || 'customer',
    rating: Number(rating) || 5,
    issueTag: issueTag || 'None',
    comment: String(comment || '').trim(),
    ts: Date.now()
  };

  DB.feedbacks.push(entry);
  if (issueTag && issueTag !== 'None' && issueTag !== 'No Issue') {
    DB.issues.push(entry);
  }

  const b = DB.bookings.find(x => x.bookingId === bookingId);
  if (b) {
    if (fromRole === 'customer') {
      b.customerRating = entry;
      if (b.assignedPorter) {
        const p = DB.porters.find(x => x.id === b.assignedPorter.id);
        if (p) {
          const cnt = p.ratingCount || 1;
          p.rating = Number((((p.rating || 4.9) * cnt + entry.rating) / (cnt + 1)).toFixed(1));
          p.ratingCount = cnt + 1;
        }
      }
    } else if (fromRole === 'porter') {
      b.porterRating = entry;
    }
  }

  saveDB();
  res.json({ ok: true, msg: 'Submitted successfully' });
});

app.post('/api/porters/join', (req, res) => {
  DB.joinRequests.push({ ...req.body, id: uuidv4(), ts: Date.now() });
  saveDB();
  res.json({ ok: true, msg: 'Application received!' });
});

app.get('/api/admin/dashboard', (req, res) => {
  const active = DB.bookings.filter(b => ['pending', 'confirmed', 'in_progress'].includes(b.status));
  const completed = DB.bookings.filter(b => b.status === 'completed');
  const revenue = completed.reduce((sum, b) => sum + (b.bill?.totalAmount || b.total || 0), 0);
  res.json({
    ok: true,
    stats: { totalBookings: DB.bookings.length, activeCount: active.length, revenue, issuesCount: DB.issues.length },
    activeBookings: active.reverse(),
    issues: DB.issues.slice(-10).reverse()
  });
});

app.listen(PORT, () => {
  console.log(`LuggyBoy backend running on port ${PORT}`);
});
