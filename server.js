/**
 * LUGGYBOY MASTER BACKEND — server.js
 * 100% LOCAL JSON DATABASE (db.json) | PORTER ACCEPT FLOW | DIGITAL BILLING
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

function getDefaultDB() {
  return {
    users: [],
    otps: {},
    porters: [
      { id: 'P01', badgeId: 'LB-IND-101', name: 'Ravi Kumar',   phone: '916267293870', area: 'Indore Junction (INDB)', rating: 4.9, active: true, emoji: '👨‍💼', trips: 820, earnings: 41000 },
      { id: 'P02', badgeId: 'LB-IND-102', name: 'Suresh Patel', phone: '919222222222', area: 'Sarwate Bus Stand, Indore', rating: 4.8, active: true, emoji: '🧑‍💼', trips: 640, earnings: 32000 },
      { id: 'P03', badgeId: 'LB-IND-103', name: 'Mahesh Yadav', phone: '919333333333', area: 'Indore Junction (INDB)', rating: 4.7, active: true, emoji: '👷',  trips: 510, earnings: 25500 }
    ],
    bookings: [],
    coupons: { 'FIRST50': 30, 'LUGGY20': 20, 'STARTUP': 50 },
    feedbacks: [],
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
        coupons: parsed.coupons || def.coupons,
        feedbacks: parsed.feedbacks || def.feedbacks,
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

setInterval(() => {
  const now = Date.now();
  let changed = false;
  DB.bookings.forEach(b => {
    if (b.status === 'pending' && (now - b.createdAt) > 300000) {
      b.status = 'expired';
      changed = true;
    }
  });
  if (changed) saveDB();
}, 15000);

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
  const discount = DB.coupons[code];
  if (!discount) return res.status(400).json({ ok: false, msg: 'Invalid coupon code' });
  res.json({ ok: true, off: discount, label: `₹${discount} off applied!` });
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

/* 3. PORTER MANAGEMENT & REGISTRATION */
app.get('/api/porters', (req, res) => {
  res.json({ ok: true, porters: DB.porters });
});

app.post('/api/porters/register', (req, res) => {
  const name = String(req.body.name || '').trim();
  const rawPhone = String(req.body.phone || '').replace(/\D/g, '').slice(-10);
  const area = String(req.body.area || 'Indore Junction (INDB)').trim();
  const badgeInput = String(req.body.badgeId || '').trim().toUpperCase();

  if (!name || rawPhone.length !== 10) {
    return res.status(400).json({ ok: false, msg: 'Name and 10-digit phone number are required' });
  }

  const fullPhone = '91' + rawPhone;
  let porter = DB.porters.find(p => p.phone.endsWith(rawPhone));

  if (porter) {
    porter.name = name;
    porter.area = area;
    porter.active = true;
    if (badgeInput) porter.badgeId = badgeInput;
  } else {
    const seq = 100 + DB.porters.length + 1;
    porter = {
      id: 'P' + Date.now().toString().slice(-4),
      badgeId: badgeInput || `LB-IND-${seq}`,
      name,
      phone: fullPhone,
      area,
      rating: 5.0,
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
  res.json({ ok: true, msg: 'Verified Porter Profile Ready', porter });
});

app.patch('/api/porters/:id/toggle', (req, res) => {
  const porter = DB.porters.find(p => p.id === req.params.id);
  if (!porter) return res.status(404).json({ ok: false, msg: 'Porter not found' });

  porter.active = typeof req.body.active === 'boolean' ? req.body.active : !porter.active;
  saveDB();
  res.json({ ok: true, porter });
});

/* 4. BOOKING ENGINE (Creates PENDING booking -> Porter accepts) */
app.post('/api/booking', (req, res) => {
  const {
    userPhone,
    direction,
    station,
    pickup,
    drop,
    bags,
    luggageType,
    distanceKm,
    couponCode,
    trainNo,
    coach,
    seat
  } = req.body;

  const cleanPhone = String(userPhone || '').replace(/\D/g, '').slice(-10);
  if (!cleanPhone || !pickup || !drop) {
    return res.status(400).json({ ok: false, msg: 'Phone, pickup, and drop are required' });
  }

  const base = 50;
  const distNum = Math.max(0, parseFloat(distanceKm) || 0);
  const bagsNum = Math.max(1, parseInt(bags, 10) || 1);
  const distCost = Math.round(distNum * 20);
  const bagCost = bagsNum * 10;
  const heavy = luggageType === 'heavy' ? 20 : 0;
  const discount = DB.coupons[String(couponCode || '').trim().toUpperCase()] || 0;
  const total = Math.max(30, base + distCost + bagCost + heavy - discount);

  const activePorters = DB.porters.filter(p => p.active);
  if (!activePorters.length) {
    return res.status(503).json({ ok: false, msg: 'No active porters online right now' });
  }

  const bId = 'LB' + Math.floor(10000 + Math.random() * 90000);
  const eta = Math.max(2, Math.ceil(distNum * 3));

  const booking = {
    bookingId: bId,
    customerPhone: cleanPhone,
    direction: direction || 'to_platform',
    station: station || 'Indore Junction (INDB)',
    pickup,
    drop,
    trainNo: String(trainNo || '').trim(),
    coach: String(coach || '').trim().toUpperCase(),
    seat: String(seat || '').trim(),
    distanceKm: distNum,
    bags: bagsNum,
    luggageType: luggageType || 'normal',
    base,
    distCost,
    bagCost,
    heavy,
    discount,
    total,
    eta,
    status: 'pending',
    assignedPorter: null,
    startOtp: null,
    dropOtp: null,
    bill: null,
    createdAt: Date.now()
  };

  DB.bookings.push(booking);
  saveDB();

  res.json({ ok: true, booking, activeCount: activePorters.length });
});

app.get('/api/bookings/pending', (req, res) => {
  const pending = DB.bookings
    .filter(b => b.status === 'pending')
    .sort((a, b) => b.createdAt - a.createdAt);
  res.json({ ok: true, bookings: pending });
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
  res.json({ ok: true, msg: 'Service Started', booking: b });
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

  b.bill = {
    invoiceId: 'INV-' + b.bookingId,
    generatedAt: new Date().toISOString(),
    station: b.station,
    route: `${b.pickup} -> ${b.drop}`,
    trainInfo: b.trainNo ? `Train ${b.trainNo} | Coach ${b.coach || '-'} | Seat ${b.seat || '-'}` : null,
    porterName: b.assignedPorter ? b.assignedPorter.name : 'Verified Porter',
    porterBadge: b.assignedPorter ? b.assignedPorter.badgeId : 'LB-IND',
    durationMins: mins,
    baseFare: b.base || 50,
    distanceFare: b.distCost || 0,
    luggageFare: b.bagCost || 0,
    discount: b.discount || 0,
    totalAmount: b.total
  };

  if (b.assignedPorter) {
    const p = DB.porters.find(x => x.id === b.assignedPorter.id);
    if (p) {
      p.trips = (p.trips || 0) + 1;
      p.earnings = (p.earnings || 0) + b.total;
    }
  }

  saveDB();
  res.json({ ok: true, bill: b.bill, booking: b, msg: 'Trip Completed & Digital Bill Generated' });
});

/* 6. PORTER DUTY & ADMIN */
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

app.get('/api/admin/dashboard', (req, res) => {
  const active = DB.bookings.filter(b => ['pending', 'confirmed', 'in_progress'].includes(b.status));
  const completed = DB.bookings.filter(b => b.status === 'completed');
  const revenue = completed.reduce((sum, b) => sum + (b.bill?.totalAmount || b.total || 0), 0);
  res.json({
    ok: true,
    stats: { totalBookings: DB.bookings.length, activeCount: active.length, revenue },
    activeBookings: active.reverse()
  });
});

app.post('/api/feedback', (req, res) => {
  DB.feedbacks.push({ ...req.body, ts: Date.now() });
  saveDB();
  res.json({ ok: true, msg: 'Thank you for your feedback!' });
});

app.post('/api/porters/join', (req, res) => {
  DB.joinRequests.push({ ...req.body, id: uuidv4(), ts: Date.now() });
  saveDB();
  res.json({ ok: true, msg: 'Application received!' });
});

app.listen(PORT, () => {
  console.log(`LuggyBoy backend running on port ${PORT}`);
});
