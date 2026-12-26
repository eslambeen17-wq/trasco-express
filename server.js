// Trasco Express — تراسكو إكسبريس
// Production Full-Stack Server (Zero external dependencies, Node 22+ built-in SQLite)
// Real shared database, hashed passwords, HMAC auth tokens, disk image uploads & REST API.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(ROOT, 'uploads');

for (const dir of [DATA_DIR, UPLOADS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Persistent HMAC secret so logins survive server restarts
const SECRET_FILE = path.join(DATA_DIR, '.secret');
function getSecret() {
  if (process.env.APP_SECRET) return process.env.APP_SECRET;
  if (fs.existsSync(SECRET_FILE)) return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 });
  return s;
}
const APP_SECRET = getSecret();

// ---- Password Hashing (scrypt + salt) ----
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 32);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

// ---- Signed Bearer Token ----
function signToken(payload) {
  const data = Buffer.from(JSON.stringify({
    ...payload,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', APP_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', APP_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig || '');
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ---- Default Data Constants ----
const DEFAULT_SHIPMENT_TYPES = {
  city_light: { id: 'city_light', icon: '🛵', ar: 'طلبات خفيفة داخل المدينة', en: 'Light / Small City Orders', basePrice: 45, perKg: 8, maxHint: 'حتى 15 كجم', color: '#2a9cb4' },
  outside_city: { id: 'outside_city', icon: '🛣️', ar: 'خارج المدينة', en: 'Outside The City', basePrice: 95, perKg: 12, maxHint: 'أطراف وضواحي', color: '#df7a38' },
  car_delivery: { id: 'car_delivery', icon: '🚗', ar: 'دليفري عربية', en: 'Car Delivery', basePrice: 160, perKg: 15, maxHint: 'شحنات كبيرة أو حساسة', color: '#1b2c4e' },
  inter_gov: { id: 'inter_gov', icon: '🚚', ar: 'شحن بين المحافظات', en: 'Between Governorates', basePrice: 130, perKg: 18, maxHint: 'تغطية كل المحافظات', color: '#6ea832' }
};

// Distance-based pricing (defaults; every number is editable from admin settings)
const DEFAULT_PRICING = {
  baseFare: 16,
  perKm: 7,
  perMin: 0.5,
  minFare: 45,
  heavyPerKg: 2,
  heavyThresholdKg: 10,
  platformFlatFee: 8,
  durationFactor: 1,
  routingUrl: 'https://router.project-osrm.org/route/v1/driving',
  roadFactor: 1.35
};

function makeDemoDocSvg(titleAr, titleEn, accent, lines) {
  const rows = lines.map((l, idx) =>
    `<text x="36" y="${122 + idx * 28}" fill="#1b2c4e" font-size="14" font-family="Arial, sans-serif" font-weight="600">${l}</text>`
  ).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="260" viewBox="0 0 440 260">
    <rect width="440" height="260" rx="14" fill="#f7f9fc" stroke="${accent}" stroke-width="4"/>
    <rect x="0" y="0" width="440" height="58" rx="12" fill="${accent}"/>
    <rect x="0" y="38" width="440" height="20" fill="${accent}"/>
    <text x="24" y="34" fill="#ffffff" font-size="17" font-family="Arial, sans-serif" font-weight="800">${titleEn}</text>
    <text x="416" y="34" fill="#e6f5f8" font-size="14" font-family="Arial, sans-serif" text-anchor="end">${titleAr}</text>
    <rect x="24" y="76" width="392" height="142" rx="10" fill="#ffffff" stroke="#d5deea" stroke-width="1.5"/>
    <rect x="330" y="96" width="70" height="82" rx="6" fill="#e9eff7" stroke="#c3d0e2"/>
    <circle cx="365" cy="126" r="16" fill="#9fb2ca"/>
    <path d="M342 168 C342 148, 388 148, 388 168" fill="#9fb2ca"/>
    ${rows}
    <rect x="120" y="226" width="200" height="24" rx="12" fill="#df7a38"/>
    <text x="220" y="242" fill="#ffffff" font-size="11.5" font-family="Arial, sans-serif" font-weight="800" text-anchor="middle">DEMO SAMPLE • نموذج تجريبي</text>
  </svg>`;
}

// ---- SQLite Database Init ----
const DB_PATH = path.join(DATA_DIR, 'trasco.db');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK(role IN ('client','courier','admin')),
    name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    email TEXT,
    password_hash TEXT NOT NULL,
    city TEXT DEFAULT '',
    address TEXT DEFAULT '',
    vehicle_type TEXT DEFAULT '',
    plate_number TEXT DEFAULT '',
    status TEXT DEFAULT 'approved',
    rejection_reason TEXT DEFAULT '',
    wallet_balance REAL DEFAULT 0,
    total_earned REAL DEFAULT 0,
    total_commission_paid REAL DEFAULT 0,
    completed_count INTEGER DEFAULT 0,
    docs_json TEXT DEFAULT '{}',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    courier_id TEXT,
    type TEXT NOT NULL,
    pickup_gov TEXT NOT NULL,
    pickup_address TEXT NOT NULL,
    dropoff_gov TEXT NOT NULL,
    dropoff_address TEXT NOT NULL,
    details TEXT NOT NULL,
    weight REAL NOT NULL,
    notes TEXT DEFAULT '',
    receiver_name TEXT NOT NULL,
    receiver_phone TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    transfer_ref TEXT DEFAULT '',
    price REAL NOT NULL,
    commission_pct REAL NOT NULL,
    commission_amount REAL NOT NULL,
    courier_share REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    pickup_photo TEXT,
    delivery_photo TEXT,
    last_lat REAL,
    last_lng REAL,
    location_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rejected_trips (
    courier_id TEXT NOT NULL,
    order_id TEXT NOT NULL,
    PRIMARY KEY (courier_id, order_id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    courier_id TEXT NOT NULL,
    gross REAL NOT NULL,
    commission_pct REAL NOT NULL,
    platform_fee REAL NOT NULL,
    courier_net REAL NOT NULL,
    date TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    stage TEXT NOT NULL,
    url TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_order_photos_order ON order_photos(order_id, stage, id);
`);

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

// Additive migration for databases created before shipment location existed
ensureColumn('orders', 'last_lat', 'REAL');
ensureColumn('orders', 'last_lng', 'REAL');
ensureColumn('orders', 'location_at', 'TEXT');

// Additive migration for distance-based pricing. Columns only: no backfill and no
// repricing, so every order already in the database keeps the price it was placed at.
ensureColumn('orders', 'pickup_lat', 'REAL');
ensureColumn('orders', 'pickup_lng', 'REAL');
ensureColumn('orders', 'dropoff_lat', 'REAL');
ensureColumn('orders', 'dropoff_lng', 'REAL');
ensureColumn('orders', 'distance_km', 'REAL');
ensureColumn('orders', 'duration_min', 'REAL');
ensureColumn('orders', 'pricing_basis', 'TEXT');
ensureColumn('orders', 'base_fare', 'REAL');
ensureColumn('orders', 'distance_fee', 'REAL');
ensureColumn('orders', 'time_fee', 'REAL');
ensureColumn('orders', 'heavy_fee', 'REAL');
ensureColumn('orders', 'min_adjust', 'REAL');

function nowStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function getSetting(key, fallback) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return row.value; }
}

function setSetting(key, val) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, JSON.stringify(val));
}

function getAllSettings() {
  return {
    commissionPct: Number(getSetting('commissionPct', 15)),
    vodafoneCash: String(getSetting('vodafoneCash', '01012345678')),
    walletHolder: String(getSetting('walletHolder', 'تراسكو إكسبريس - Trasco Express')),
    instapay: String(getSetting('instapay', 'trascoexpress@instapay')),
    interGovSurcharge: Number(getSetting('interGovSurcharge', 35)),
    logoUrl: String(getSetting('logoUrl', '/assets/logo.jpg')),
    shipmentTypes: getSetting('shipmentTypes', DEFAULT_SHIPMENT_TYPES),
    pricing: { ...DEFAULT_PRICING, ...(getSetting('pricing', {}) || {}) }
  };
}

// Seed initial demo data only on first run
function ensureDemoAssets() {
  const sampleFiles = [
    ['demo_id.svg', makeDemoDocSvg('بطاقة رقم قومي', 'NATIONAL ID CARD', '#1b2c4e', ['Name: Sample Courier (Demo)', 'ID No: 2990101-XXXX-XXXX', 'City: Cairo / Egypt'])],
    ['demo_driving.svg', makeDemoDocSvg('رخصة قيادة', 'DRIVING LICENSE', '#2a9cb4', ['Class: Motorcycle / Private', 'License: DEMO-884210', 'Valid Thru: 12 / 2029'])],
    ['demo_vehicle.svg', makeDemoDocSvg('رخصة المركبة', 'VEHICLE LICENSE', '#6ea832', ['Plate: DEMO • ط ر ق 482', 'Type: Delivery Motorcycle', 'Status: Active (Sample)'])]
  ];
  for (const [name, svg] of sampleFiles) {
    const target = path.join(UPLOADS_DIR, name);
    if (!fs.existsSync(target)) fs.writeFileSync(target, svg, 'utf8');
  }
}

function seedIfEmpty() {
  ensureDemoAssets();
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return;

  setSetting('commissionPct', 15);
  setSetting('vodafoneCash', '01012345678');
  setSetting('walletHolder', 'تراسكو إكسبريس - Trasco Express');
  setSetting('instapay', 'trascoexpress@instapay');
  setSetting('interGovSurcharge', 35);
  setSetting('logoUrl', '/assets/logo.jpg');
  setSetting('shipmentTypes', DEFAULT_SHIPMENT_TYPES);

  let adminPass = process.env.ADMIN_PASSWORD;
  if (adminPass) {
    console.log('[TRASCO] ADMIN_PASSWORD environment variable is set. Using it for the admin account (admin@trasco.eg).');
  } else {
    adminPass = crypto.randomBytes(12).toString('base64url');
    console.log('============================================================');
    console.log('[TRASCO] ADMIN_PASSWORD is not set. Generated a random admin password:');
    console.log('[TRASCO] >>> ADMIN PASSWORD (admin@trasco.eg): ' + adminPass);
    console.log('[TRASCO] Save it now. Set ADMIN_PASSWORD in Railway so it stays the same on future deploys.');
    console.log('============================================================');
  }
  const insUser = db.prepare(`
    INSERT INTO users (id, role, name, phone, email, password_hash, city, address, vehicle_type, plate_number, status, rejection_reason, wallet_balance, total_earned, total_commission_paid, completed_count, docs_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const demoDocs = JSON.stringify({
    selfie: '/assets/selfie.jpg',
    nationalId: '/uploads/demo_id.svg',
    drivingLicense: '/uploads/demo_driving.svg',
    vehiclePhoto: '/assets/bike.jpg',
    vehicleLicense: '/uploads/demo_vehicle.svg'
  });

  insUser.run('admin-1', 'admin', 'أحمد مدير تراسكو', '01000000001', 'admin@trasco.eg', hashPassword(adminPass), 'القاهرة (Cairo)', 'المقر الرئيسي — مدينة نصر', '', '', 'approved', '', 0, 0, 0, 0, '{}', '2026-12-01');

  const insOrder = db.prepare(`
    INSERT INTO orders (id, client_id, courier_id, type, pickup_gov, pickup_address, dropoff_gov, dropoff_address, details, weight, notes, receiver_name, receiver_phone, payment_method, transfer_ref, price, commission_pct, commission_amount, courier_share, status, pickup_photo, delivery_photo, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);


  const insTx = db.prepare(`INSERT INTO transactions (id, order_id, courier_id, gross, commission_pct, platform_fee, courier_net, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

  console.log('Seeded Trasco Express SQLite database.');
}
seedIfEmpty();

// TEMPORARY one-off cleanup (removed right after it runs): drop the verification
// account created while checking the drive-time factor.
try {
  const removed = db.prepare("DELETE FROM users WHERE phone = '01099999002' AND role = 'client'").run();
  if (removed.changes) console.log('[TRASCO] cleanup: removed leftover test client 01099999002');
} catch (e) { console.warn('[TRASCO] cleanup skipped:', e.message); }

// ---- Helpers ----
function sanitizeUser(u) {
  if (!u) return null;
  let docs = {};
  try { docs = JSON.parse(u.docs_json || '{}'); } catch {}
  return {
    id: u.id,
    role: u.role,
    name: u.name,
    phone: u.phone,
    email: u.email || '',
    city: u.city || '',
    address: u.address || '',
    vehicleType: u.vehicle_type || '',
    plateNumber: u.plate_number || '',
    status: u.status || 'approved',
    rejectionReason: u.rejection_reason || '',
    walletBalance: Number(u.wallet_balance || 0),
    totalEarned: Number(u.total_earned || 0),
    totalCommissionPaid: Number(u.total_commission_paid || 0),
    completedCount: Number(u.completed_count || 0),
    docs,
    createdAt: u.created_at
  };
}

function listOrderPhotos(orderId) {
  return db.prepare('SELECT id, stage, url, created_at FROM order_photos WHERE order_id = ? ORDER BY id ASC').all(orderId)
    .map(p => ({ id: Number(p.id), stage: p.stage, url: p.url, createdAt: p.created_at }));
}

function groupOrderPhotos(rows) {
  const groups = { pickup: [], delivery: [] };
  for (const p of rows) { if (groups[p.stage]) groups[p.stage].push(p); }
  return groups;
}

function saveStagePhotos(orderId, stage, input) {
  const raw = Array.isArray(input) ? input : (input ? [input] : []);
  const saved = [];
  for (const item of raw.slice(0, 12)) {
    const url = saveDataUrlImage(item, `${stage}_${orderId}`);
    if (url) saved.push(url);
  }
  const ts = nowStamp();
  const ins = db.prepare('INSERT INTO order_photos (order_id, stage, url, created_at) VALUES (?, ?, ?, ?)');
  for (const url of saved) ins.run(orderId, stage, url, ts);
  return saved;
}

function mapOrder(o) {
  if (!o) return null;
  const client = db.prepare('SELECT id, name, phone FROM users WHERE id = ?').get(o.client_id);
  const courier = o.courier_id ? db.prepare('SELECT id, name, phone, vehicle_type, plate_number FROM users WHERE id = ?').get(o.courier_id) : null;
  return {
    id: o.id,
    clientId: o.client_id,
    clientName: client ? client.name : '',
    clientPhone: client ? client.phone : '',
    courierId: o.courier_id,
    courierName: courier ? courier.name : '',
    courierPhone: courier ? courier.phone : '',
    type: o.type,
    pickupGov: o.pickup_gov,
    pickupAddress: o.pickup_address,
    dropoffGov: o.dropoff_gov,
    dropoffAddress: o.dropoff_address,
    details: o.details,
    weight: Number(o.weight),
    notes: o.notes || '',
    receiverName: o.receiver_name,
    receiverPhone: o.receiver_phone,
    paymentMethod: o.payment_method,
    transferRef: o.transfer_ref || '',
    price: Number(o.price),
    commissionPct: Number(o.commission_pct),
    commissionAmount: Number(o.commission_amount),
    courierShare: Number(o.courier_share),
    // Distance pricing breakdown, frozen on the order when it was placed.
    // Older orders carry no breakdown and keep showing their stored price only.
    pricing: (o.base_fare == null) ? null : {
      baseFare: Number(o.base_fare),
      distanceFee: Number(o.distance_fee || 0),
      timeFee: Number(o.time_fee || 0),
      heavyFee: Number(o.heavy_fee || 0),
      minAdjustment: Number(o.min_adjust || 0),
      distanceKm: o.distance_km == null ? null : Number(o.distance_km),
      durationMin: o.duration_min == null ? null : Number(o.duration_min),
      platformFee: Number(o.commission_amount),
      courierShare: Number(o.courier_share),
      total: Number(o.price),
      basis: o.pricing_basis || null
    },
    pickupPoint: (o.pickup_lat != null && o.pickup_lng != null) ? { lat: Number(o.pickup_lat), lng: Number(o.pickup_lng) } : null,
    dropoffPoint: (o.dropoff_lat != null && o.dropoff_lng != null) ? { lat: Number(o.dropoff_lat), lng: Number(o.dropoff_lng) } : null,
    status: o.status,
    pickupPhoto: o.pickup_photo || null,
    deliveryPhoto: o.delivery_photo || null,
    photos: groupOrderPhotos(listOrderPhotos(o.id)),
    lastLocation: (o.last_lat != null && o.last_lng != null)
      ? { lat: Number(o.last_lat), lng: Number(o.last_lng), at: o.location_at || null }
      : null,
    createdAt: o.created_at,
    updatedAt: o.updated_at
  };
}

// Couriers see a preview of a trip until they accept it: route area, type, weight and price only.
function addressArea(address) {
  const area = String(address || '').split(/[,،]/)[0].trim();
  return area.length > 30 ? `${area.slice(0, 30).trim()}…` : area;
}

function redactOrderForCourier(order) {
  if (!order) return order;
  return {
    ...order,
    clientName: '',
    clientPhone: '',
    receiverName: '',
    receiverPhone: '',
    notes: '',
    details: '',
    pickupAddress: addressArea(order.pickupAddress),
    dropoffAddress: addressArea(order.dropoffAddress)
  };
}

function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }

function haversineKm(a, b) {
  const R = 6371;
  const toRad = (d) => (Number(d) * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

function normalizePoint(lat, lng) {
  const la = Number(lat);
  const ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null;
  if (Math.abs(la) > 90 || Math.abs(ln) > 180) return null;
  if (la === 0 && ln === 0) return null;
  return { lat: Number(la.toFixed(6)), lng: Number(ln.toFixed(6)) };
}

// Route distance + drive time between the pickup and drop-off pins.
// Primary: OSRM road routing (no API key). Fallback: straight line x road factor.
const routeCache = new Map();
let lastRouteCallAt = 0;

async function routeBetween(pricing, pickup, dropoff) {
  const key = `${pickup.lat.toFixed(3)},${pickup.lng.toFixed(3)}|${dropoff.lat.toFixed(3)},${dropoff.lng.toFixed(3)}`;
  const cached = routeCache.get(key);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.value;

  let value = null;
  const base = String(pricing.routingUrl || DEFAULT_PRICING.routingUrl).replace(/\/+$/, '');
  if (/^https?:\/\//.test(base)) {
    const url = `${base}/${pickup.lng},${pickup.lat};${dropoff.lng},${dropoff.lat}?overview=false&alternatives=false&steps=false`;
    try {
      // Pace calls to the public routing service (~4 per second at most)
      const wait = Math.max(0, 250 - (Date.now() - lastRouteCallAt));
      if (wait) await new Promise((r) => setTimeout(r, wait));
      lastRouteCallAt = Date.now();
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5000),
        headers: { Accept: 'application/json', 'User-Agent': 'TrascoExpress/1.0 (delivery pricing)' }
      });
      if (res.ok) {
        const data = await res.json();
        const route = data && Array.isArray(data.routes) ? data.routes[0] : null;
        if (route && Number.isFinite(Number(route.distance)) && Number(route.distance) > 0) {
          value = {
            distanceKm: Math.max(0.1, Math.round(Number(route.distance) / 100) / 10),
            durationMin: Math.max(1, Math.round((Number(route.duration || 0) / 60) * Number(pricing.durationFactor || 1))),
            basis: 'route'
          };
        }
      }
    } catch (err) {
      console.warn('[TRASCO] routing lookup failed, using straight-line estimate:', err.message);
    }
  }

  if (!value) {
    const straight = haversineKm(pickup, dropoff);
    const km = Math.max(0.1, Math.round(straight * Number(pricing.roadFactor || 1.35) * 10) / 10);
    // ~21 km/h average city speed when no drive time is available
    value = { distanceKm: km, durationMin: Math.max(1, Math.round((km / 0.35))), basis: 'estimate' };
  }

  routeCache.set(key, { at: Date.now(), value });
  if (routeCache.size > 800) {
    for (const k of routeCache.keys()) { routeCache.delete(k); if (routeCache.size <= 600) break; }
  }
  return value;
}

// base + per km + per minute, floored at the minimum fare, plus the heavy surcharge.
// TRASCO keeps a flat fee per order; the courier keeps the rest.
function calculateFare(pricing, { distanceKm, durationMin, weightKg }) {
  const p = { ...DEFAULT_PRICING, ...(pricing || {}) };
  const km = Math.max(0, Number(distanceKm) || 0);
  const mins = Math.max(0, Number(durationMin) || 0);
  const kg = Math.max(0.5, Number(weightKg) || 1);

  const baseFare = round2(p.baseFare);
  const distanceFee = round2(km * Number(p.perKm));
  const timeFee = round2(mins * Number(p.perMin));
  const tripFare = round2(baseFare + distanceFee + timeFee);
  const minFare = round2(p.minFare);
  const minApplied = tripFare < minFare;
  const fareAfterMin = minApplied ? minFare : tripFare;
  const heavyThreshold = Number(p.heavyThresholdKg);
  const heavyKgOver = kg > heavyThreshold ? round2(kg - heavyThreshold) : 0;
  const heavyPerKg = round2(p.heavyPerKg);
  const heavyFee = heavyKgOver > 0 ? round2(heavyKgOver * heavyPerKg) : 0;
  const total = round2(fareAfterMin + heavyFee);

  const platformFee = Math.min(round2(p.platformFlatFee), total);
  const courierShare = round2(total - platformFee);
  const commissionPct = total > 0 ? round2((platformFee / total) * 100) : 0;

  return {
    baseFare,
    distanceFee,
    timeFee,
    tripFare,
    minFare,
    minApplied,
    minAdjustment: round2(fareAfterMin - tripFare),
    heavyFee,
    heavyApplied: heavyFee > 0,
    heavyKgOver,
    heavyPerKg,
    heavyThresholdKg: Number(p.heavyThresholdKg),
    total,
    platformFee,
    courierShare,
    commissionPct,
    distanceKm: round2(km),
    durationMin: Math.round(mins),
    weightKg: round2(kg)
  };
}

function saveDataUrlImage(dataUrl, prefix = 'img') {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (dataUrl.startsWith('/uploads/') || dataUrl.startsWith('/assets/')) return dataUrl;
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) throw new Error('Image exceeds 5MB limit');
  const filename = `${prefix}_${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
  return `/uploads/${filename}`;
}

function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function getAuthUser(req) {
  const hdr = req.headers.authorization || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7).trim() : '';
  const payload = verifyToken(token);
  if (!payload || !payload.uid) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(payload.uid) || null;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function serveStaticFile(res, baseDir, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(baseDir, safePath);
  if (!fullPath.startsWith(baseDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return false;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400'
  });
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

// ---- HTTP Request Router ----
const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  try {
    // CORS (useful if frontend hosted separately later)
    res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Serve uploaded images safely
    if (pathname.startsWith('/uploads/') && method === 'GET') {
      if (serveStaticFile(res, UPLOADS_DIR, pathname.slice('/uploads/'.length))) return;
      return sendJson(res, 404, { error: 'File not found' });
    }

    // API Routes
    if (pathname.startsWith('/api/')) {
      // Public Health Check
      if (pathname === '/api/health' && method === 'GET') {
        const users = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
        const orders = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
        return sendJson(res, 200, { ok: true, service: 'Trasco Express', users, orders, time: new Date().toISOString() });
      }

      // Public Config (logo, shipment types, commission %, payment transfer info)
      if (pathname === '/api/public/config' && method === 'GET') {
        return sendJson(res, 200, { settings: getAllSettings() });
      }

      // Auth: Login
      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const identifier = String(body.identifier || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!identifier || !password) return sendJson(res, 400, { error: 'يرجى إدخال البيانات كاملة' });
        const user = db.prepare('SELECT * FROM users WHERE lower(phone) = ? OR lower(email) = ?').get(identifier, identifier);
        if (!user || !verifyPassword(password, user.password_hash)) {
          return sendJson(res, 401, { error: 'بيانات الدخول غير صحيحة. تأكد من رقم الموبايل أو البريد الإلكتروني وكلمة المرور / Invalid login. Check your phone or email and password.' });
        }
        const token = signToken({ uid: user.id, role: user.role });
        return sendJson(res, 200, { token, user: sanitizeUser(user), settings: getAllSettings() });
      }

      // Auth: Register Client
      if (pathname === '/api/auth/register-client' && method === 'POST') {
        const b = await readJsonBody(req);
        const name = String(b.name || '').trim();
        const phone = String(b.phone || '').trim();
        const email = String(b.email || '').trim().toLowerCase();
        const password = String(b.password || '');
        if (!name || !phone || password.length < 3) {
          return sendJson(res, 400, { error: 'يرجى ملء الاسم والموبايل وكلمة المرور (3 أحرف على الأقل)' });
        }
        if (db.prepare('SELECT id FROM users WHERE phone = ?').get(phone)) {
          return sendJson(res, 409, { error: 'رقم الموبايل مسجل بالفعل' });
        }
        const id = `client-${Date.now()}`;
        db.prepare(`INSERT INTO users (id, role, name, phone, email, password_hash, city, address, status, created_at) VALUES (?, 'client', ?, ?, ?, ?, ?, ?, 'approved', ?)`)
          .run(id, name, phone, email, hashPassword(password), String(b.city || ''), String(b.address || ''), nowStamp().slice(0, 10));
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        return sendJson(res, 201, { token: signToken({ uid: id, role: 'client' }), user: sanitizeUser(user), settings: getAllSettings() });
      }

      // Auth: Register Courier (5 mandatory verification photos saved to uploads/)
      if (pathname === '/api/auth/register-courier' && method === 'POST') {
        const b = await readJsonBody(req);
        const name = String(b.name || '').trim();
        const phone = String(b.phone || '').trim();
        const email = String(b.email || '').trim().toLowerCase();
        const password = String(b.password || '');
        const vehicleType = String(b.vehicleType || '').trim();
        const plateNumber = String(b.plateNumber || '').trim();
        if (!name || !phone || !plateNumber || password.length < 3) {
          return sendJson(res, 400, { error: 'يرجى إكمال جميع البيانات الأساسية' });
        }
        if (db.prepare('SELECT id FROM users WHERE phone = ?').get(phone)) {
          return sendJson(res, 409, { error: 'رقم الموبايل مسجل بالفعل' });
        }
        const reqKeys = ['selfie', 'nationalId', 'drivingLicense', 'vehiclePhoto', 'vehicleLicense'];
        const docsIn = b.docs || {};
        const savedDocs = {};
        for (const k of reqKeys) {
          const url = saveDataUrlImage(docsIn[k], `doc_${k}`);
          if (!url) return sendJson(res, 400, { error: `الصورة المطلوبة مفقودة أو غير صالحة: ${k}` });
          savedDocs[k] = url;
        }
        const id = `courier-${Date.now()}`;
        db.prepare(`
          INSERT INTO users (id, role, name, phone, email, password_hash, city, vehicle_type, plate_number, status, docs_json, created_at)
          VALUES (?, 'courier', ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
        `).run(id, name, phone, email, hashPassword(password), String(b.city || ''), vehicleType, plateNumber, JSON.stringify(savedDocs), nowStamp().slice(0, 10));
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        return sendJson(res, 201, { token: signToken({ uid: id, role: 'courier' }), user: sanitizeUser(user), settings: getAllSettings() });
      }

      // Authenticated endpoints below
      const me = getAuthUser(req);
      if (!me) return sendJson(res, 401, { error: 'يجب تسجيل الدخول أولاً' });

      if (pathname === '/api/auth/me' && method === 'GET') {
        return sendJson(res, 200, { user: sanitizeUser(me), settings: getAllSettings() });
      }

      // Courier replaces doc & resubmits if rejected
      if (pathname === '/api/courier/resubmit' && method === 'POST' && me.role === 'courier') {
        const b = await readJsonBody(req);
        let docs = {};
        try { docs = JSON.parse(me.docs_json || '{}'); } catch {}
        for (const [k, v] of Object.entries(b.docs || {})) {
          if (['selfie', 'nationalId', 'drivingLicense', 'vehiclePhoto', 'vehicleLicense'].includes(k)) {
            const url = saveDataUrlImage(v, `doc_${k}`);
            if (url) docs[k] = url;
          }
        }
        db.prepare(`UPDATE users SET docs_json = ?, status = 'pending', rejection_reason = '' WHERE id = ?`).run(JSON.stringify(docs), me.id);
        return sendJson(res, 200, { user: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(me.id)) });
      }

      // Get Orders (role-scoped)
      if (pathname === '/api/orders' && method === 'GET') {
        let rows = [];
        let rejectedOrderIds = [];
        if (me.role === 'admin') {
          rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
        } else if (me.role === 'client') {
          rows = db.prepare('SELECT * FROM orders WHERE client_id = ? ORDER BY created_at DESC').all(me.id);
        } else if (me.role === 'courier') {
          if (me.status === 'approved') {
            rows = db.prepare("SELECT * FROM orders WHERE status = 'pending' OR courier_id = ? ORDER BY created_at DESC").all(me.id);
            rejectedOrderIds = db.prepare('SELECT order_id FROM rejected_trips WHERE courier_id = ?').all(me.id).map(r => r.order_id);
          } else {
            rows = [];
          }
        }
        const mappedOrders = rows.map(mapOrder);
        const visibleOrders = me.role === 'courier'
          ? mappedOrders.map(o => (o && o.status === 'pending' && o.courierId !== me.id) ? redactOrderForCourier(o) : o)
          : mappedOrders;
        return sendJson(res, 200, { orders: visibleOrders, rejectedOrderIds, settings: getAllSettings() });
      }

      // Live fare quote for the order form: distance + drive time -> breakdown
      if (pathname === '/api/price/quote' && method === 'POST') {
        const b = await readJsonBody(req);
        const settings = getAllSettings();
        const pickup = normalizePoint(b.pickupLat, b.pickupLng);
        const dropoff = normalizePoint(b.dropoffLat, b.dropoffLng);
        if (!pickup || !dropoff) {
          return sendJson(res, 400, { error: 'حدد موقع الاستلام وموقع التسليم على الخريطة لحساب السعر' });
        }
        const weight = Math.min(5000, Math.max(0.5, Number(b.weight) || 1));
        const route = await routeBetween(settings.pricing, pickup, dropoff);
        const fare = calculateFare(settings.pricing, {
          distanceKm: route.distanceKm,
          durationMin: route.durationMin,
          weightKg: weight
        });
        return sendJson(res, 200, { quote: { ...fare, basis: route.basis } });
      }

      // Client creates shipment order
      if (pathname === '/api/orders' && method === 'POST') {
        if (me.role !== 'client' && me.role !== 'admin') {
          return sendJson(res, 403, { error: 'فقط العميل يمكنه إنشاء طلب شحنة' });
        }
        const b = await readJsonBody(req);
        const settings = getAllSettings();
        const type = settings.shipmentTypes[b.type] ? b.type : 'city_light';
        const weight = Math.min(5000, Math.max(0.5, Number(b.weight) || 1));
        const pickupGov = String(b.pickupGov || '').trim();
        const dropoffGov = String(b.dropoffGov || '').trim();
        if (!pickupGov || !b.pickupAddress || !dropoffGov || !b.dropoffAddress || !b.details || !b.receiverName || !b.receiverPhone) {
          return sendJson(res, 400, { error: 'يرجى استكمال بيانات الشحنة والعنوان والمستلم' });
        }
        const pickup = normalizePoint(b.pickupLat, b.pickupLng);
        const dropoff = normalizePoint(b.dropoffLat, b.dropoffLng);
        if (!pickup || !dropoff) {
          return sendJson(res, 400, { error: 'يرجى تحديد موقع الاستلام وموقع التسليم على الخريطة أولاً' });
        }
        const route = await routeBetween(settings.pricing, pickup, dropoff);
        const fare = calculateFare(settings.pricing, {
          distanceKm: route.distanceKm,
          durationMin: route.durationMin,
          weightKg: weight
        });
        const count = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
        const id = `TRX-${1001 + count}-${crypto.randomInt(10, 99)}`;
        const ts = nowStamp();
        const payMethod = ['vodafone_cash', 'instapay', 'cash'].includes(b.paymentMethod) ? b.paymentMethod : 'cash';

        db.prepare(`
          INSERT INTO orders (id, client_id, courier_id, type, pickup_gov, pickup_address, dropoff_gov, dropoff_address, details, weight, notes, receiver_name, receiver_phone, payment_method, transfer_ref, price, commission_pct, commission_amount, courier_share, status, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, distance_km, duration_min, pricing_basis, base_fare, distance_fee, time_fee, heavy_fee, min_adjust, created_at, updated_at)
          VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id, me.id, type, pickupGov, String(b.pickupAddress).trim(), dropoffGov, String(b.dropoffAddress).trim(),
          String(b.details).trim(), weight, String(b.notes || '').trim(), String(b.receiverName).trim(), String(b.receiverPhone).trim(),
          payMethod, String(b.transferRef || '').trim(),
          fare.total, fare.commissionPct, fare.platformFee, fare.courierShare,
          pickup.lat, pickup.lng, dropoff.lat, dropoff.lng,
          fare.distanceKm, fare.durationMin, route.basis,
          fare.baseFare, fare.distanceFee, fare.timeFee, fare.heavyFee, fare.minAdjustment,
          ts, ts
        );
        return sendJson(res, 201, { order: mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id)) });
      }

      // Order proof photos (multi-angle): read all photos or add more for a stage
      const photoMatch = pathname.match(/^\/api\/orders\/([^/]+)\/photos$/);
      if (photoMatch) {
        const photoOrderId = decodeURIComponent(photoMatch[1]);
        const pOrd = db.prepare('SELECT * FROM orders WHERE id = ?').get(photoOrderId);
        if (!pOrd) return sendJson(res, 404, { error: 'الطلب غير موجود' });
        const canSee = me.role === 'admin' || pOrd.client_id === me.id || pOrd.courier_id === me.id;
        if (!canSee) return sendJson(res, 403, { error: 'غير مسموح بعرض صور هذا الطلب' });

        if (method === 'GET') {
          const rows = listOrderPhotos(photoOrderId);
          return sendJson(res, 200, { orderId: photoOrderId, photos: rows, grouped: groupOrderPhotos(rows) });
        }

        if (method === 'POST') {
          if (me.role !== 'admin' && pOrd.courier_id !== me.id) {
            return sendJson(res, 403, { error: 'فقط مندوب الطلب يمكنه إضافة الصور' });
          }
          const pb = await readJsonBody(req);
          const stage = pb.stage === 'pickup' ? 'pickup' : pb.stage === 'delivery' ? 'delivery' : '';
          if (!stage) return sendJson(res, 400, { error: 'مرحلة غير صالحة' });
          const added = saveStagePhotos(photoOrderId, stage, pb.photos || pb.photo);
          if (!added.length) return sendJson(res, 400, { error: 'يرجى إرفاق صورة صالحة' });
          if (stage === 'pickup' && !pOrd.pickup_photo) {
            db.prepare('UPDATE orders SET pickup_photo = ?, updated_at = ? WHERE id = ?').run(added[0], nowStamp(), photoOrderId);
          }
          if (stage === 'delivery' && !pOrd.delivery_photo) {
            db.prepare('UPDATE orders SET delivery_photo = ?, updated_at = ? WHERE id = ?').run(added[0], nowStamp(), photoOrderId);
          }
          const rows = listOrderPhotos(photoOrderId);
          return sendJson(res, 200, { orderId: photoOrderId, added, photos: rows, grouped: groupOrderPhotos(rows) });
        }
      }

      // Shipment location: courier reports the order's latest known point
      const locMatch = pathname.match(/^\/api\/orders\/([^/]+)\/location$/);
      if (locMatch && method === 'POST') {
        const locOrderId = decodeURIComponent(locMatch[1]);
        const lOrd = db.prepare('SELECT * FROM orders WHERE id = ?').get(locOrderId);
        if (!lOrd) return sendJson(res, 404, { error: 'الطلب غير موجود' });
        if (me.role !== 'admin' && lOrd.courier_id !== me.id) {
          return sendJson(res, 403, { error: 'فقط مندوب الطلب يمكنه تحديث الموقع' });
        }
        const lb = await readJsonBody(req);
        const lat = Number(lb.lat);
        const lng = Number(lb.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
          return sendJson(res, 400, { error: 'إحداثيات غير صالحة' });
        }
        db.prepare('UPDATE orders SET last_lat = ?, last_lng = ?, location_at = ? WHERE id = ?')
          .run(Number(lat.toFixed(6)), Number(lng.toFixed(6)), nowStamp(), locOrderId);
        return sendJson(res, 200, { order: mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(locOrderId)) });
      }

      // Dynamic order routes: /api/orders/:id/<action>
      const ordMatch = pathname.match(/^\/api\/orders\/([^/]+)\/([a-z-]+)$/);
      if (ordMatch && method === 'POST') {
        const orderId = decodeURIComponent(ordMatch[1]);
        const action = ordMatch[2];
        const ord = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
        if (!ord) return sendJson(res, 404, { error: 'الطلب غير موجود' });

        if (action === 'cancel') {
          if (me.role !== 'admin' && (me.id !== ord.client_id || ord.status !== 'pending')) {
            return sendJson(res, 403, { error: 'غير مسموح بإلغاء هذا الطلب' });
          }
          db.prepare("UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?").run(nowStamp(), orderId);
          return sendJson(res, 200, { order: mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)) });
        }

        if (action === 'accept') {
          if (me.role !== 'courier' || me.status !== 'approved') {
            return sendJson(res, 403, { error: 'حسابك غير معتمد بعد — لا يمكنك قبول الرحلات' });
          }
          // The price, the platform fee and the courier share were fixed when the order
          // was placed. Accepting never recomputes them from the current settings.
          const info = db.prepare("UPDATE orders SET courier_id = ?, status = 'accepted', updated_at = ? WHERE id = ? AND status = 'pending'")
            .run(me.id, nowStamp(), orderId);
          if (info.changes === 0) return sendJson(res, 409, { error: 'تم قبول هذه الرحلة بالفعل من مندوب آخر' });
          return sendJson(res, 200, { order: mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)) });
        }

        if (action === 'reject') {
          if (me.role !== 'courier' || me.status !== 'approved') return sendJson(res, 403, { error: 'غير مصرح' });
          db.prepare('INSERT OR IGNORE INTO rejected_trips (courier_id, order_id) VALUES (?, ?)').run(me.id, orderId);
          return sendJson(res, 200, { ok: true });
        }

        if (action === 'pickup') {
          if (me.role !== 'courier' || ord.courier_id !== me.id || ord.status !== 'accepted') {
            return sendJson(res, 403, { error: 'لا يمكن رفع صورة الاستلام في هذه المرحلة' });
          }
          const b = await readJsonBody(req);
          const saved = saveStagePhotos(orderId, 'pickup', b.photos || b.photo);
          if (!saved.length) return sendJson(res, 400, { error: 'يرجى إرفاق صورة استلام الشحنة' });
          db.prepare("UPDATE orders SET pickup_photo = ?, status = 'picked_up', updated_at = ? WHERE id = ?").run(saved[0], nowStamp(), orderId);
          return sendJson(res, 200, { order: mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)) });
        }

        if (action === 'on-the-way') {
          if (me.role !== 'courier' || ord.courier_id !== me.id || ord.status !== 'picked_up') {
            return sendJson(res, 403, { error: 'يجب رفع صورة الاستلام أولاً' });
          }
          db.prepare("UPDATE orders SET status = 'on_the_way', updated_at = ? WHERE id = ?").run(nowStamp(), orderId);
          return sendJson(res, 200, { order: mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)) });
        }

        if (action === 'deliver') {
          if (me.role !== 'courier' || ord.courier_id !== me.id || ord.status !== 'on_the_way') {
            return sendJson(res, 403, { error: 'لا يمكن تسليم الطلب في هذه المرحلة' });
          }
          const b = await readJsonBody(req);
          const savedPhotos = saveStagePhotos(orderId, 'delivery', b.photos || b.photo);
          if (!savedPhotos.length) return sendJson(res, 400, { error: 'يرجى إرفاق صورة إثبات التسليم' });

          const ts = nowStamp();
          const upd = db.prepare("UPDATE orders SET delivery_photo = ?, status = 'delivered', updated_at = ? WHERE id = ? AND status = 'on_the_way'").run(savedPhotos[0], ts, orderId);
          if (upd.changes === 0) return sendJson(res, 409, { error: 'تم تسليم الطلب بالفعل' });

          db.prepare(`UPDATE users SET wallet_balance = ROUND(wallet_balance + ?, 2), total_earned = ROUND(total_earned + ?, 2), total_commission_paid = ROUND(total_commission_paid + ?, 2), completed_count = completed_count + 1 WHERE id = ?`)
            .run(ord.courier_share, ord.courier_share, ord.commission_amount, me.id);
          db.prepare(`INSERT INTO transactions (id, order_id, courier_id, gross, commission_pct, platform_fee, courier_net, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(`TX-${Date.now()}`, orderId, me.id, ord.price, ord.commission_pct, ord.commission_amount, ord.courier_share, ts);

          return sendJson(res, 200, {
            order: mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)),
            user: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(me.id))
          });
        }
      }

      // Courier wallet & ledger
      if (pathname === '/api/wallet' && method === 'GET' && me.role === 'courier') {
        const tx = db.prepare('SELECT * FROM transactions WHERE courier_id = ? ORDER BY date DESC').all(me.id).map(t => ({
          id: t.id, orderId: t.order_id, courierId: t.courier_id, gross: Number(t.gross),
          commissionPct: Number(t.commission_pct), platformFee: Number(t.platform_fee),
          courierNet: Number(t.courier_net), date: t.date
        }));
        return sendJson(res, 200, { user: sanitizeUser(me), transactions: tx });
      }

      // ---- Admin Endpoints ----
      if (pathname.startsWith('/api/admin/')) {
        if (me.role !== 'admin') return sendJson(res, 403, { error: 'صلاحية الإدارة مطلوبة' });

        if (pathname === '/api/admin/overview' && method === 'GET') {
          const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all().map(sanitizeUser);
          const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all().map(mapOrder);
          const transactions = db.prepare('SELECT * FROM transactions ORDER BY date DESC').all().map(t => ({
            id: t.id, orderId: t.order_id, courierId: t.courier_id, gross: Number(t.gross),
            commissionPct: Number(t.commission_pct), platformFee: Number(t.platform_fee),
            courierNet: Number(t.courier_net), date: t.date
          }));
          return sendJson(res, 200, { users, orders, transactions, settings: getAllSettings() });
        }

        const cMatch = pathname.match(/^\/api\/admin\/couriers\/([^/]+)\/status$/);
        if (cMatch && method === 'POST') {
          const cid = decodeURIComponent(cMatch[1]);
          const b = await readJsonBody(req);
          if (!['approved', 'rejected', 'pending'].includes(b.status)) {
            return sendJson(res, 400, { error: 'حالة غير صالحة' });
          }
          const reason = b.status === 'rejected' ? String(b.rejectionReason || 'يرجى إعادة رفع صور أوضح').trim() : '';
          db.prepare("UPDATE users SET status = ?, rejection_reason = ? WHERE id = ? AND role = 'courier'").run(b.status, reason, cid);
          return sendJson(res, 200, { user: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(cid)) });
        }

        const oAdmMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)$/);
        if (oAdmMatch && method === 'PUT') {
          const oid = decodeURIComponent(oAdmMatch[1]);
          const b = await readJsonBody(req);
          const allowed = ['pending', 'accepted', 'picked_up', 'on_the_way', 'delivered', 'cancelled'];
          if (!allowed.includes(b.status)) return sendJson(res, 400, { error: 'حالة غير صالحة' });
          const cid = b.courierId || null;
          db.prepare('UPDATE orders SET courier_id = ?, status = ?, updated_at = ? WHERE id = ?').run(cid, b.status, nowStamp(), oid);
          return sendJson(res, 200, { order: mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(oid)) });
        }

        if (pathname === '/api/admin/settings' && method === 'PUT') {
          const b = await readJsonBody(req);
          if (b.commissionPct !== undefined) setSetting('commissionPct', Math.max(0, Math.min(60, Number(b.commissionPct) || 0)));
          if (b.vodafoneCash !== undefined) setSetting('vodafoneCash', String(b.vodafoneCash).trim());
          if (b.instapay !== undefined) setSetting('instapay', String(b.instapay).trim());
          if (b.walletHolder !== undefined) setSetting('walletHolder', String(b.walletHolder).trim());
          if (b.interGovSurcharge !== undefined) setSetting('interGovSurcharge', Math.max(0, Number(b.interGovSurcharge) || 0));
          if (b.shipmentTypes && typeof b.shipmentTypes === 'object') setSetting('shipmentTypes', b.shipmentTypes);
          if (b.pricing && typeof b.pricing === 'object') {
            const current = { ...DEFAULT_PRICING, ...(getSetting('pricing', {}) || {}) };
            const num = (key, min, max) => {
              if (b.pricing[key] === undefined) return;
              const v = Number(b.pricing[key]);
              if (!Number.isFinite(v)) return;
              current[key] = Math.min(max, Math.max(min, v));
            };
            num('baseFare', 0, 10000);
            num('perKm', 0, 1000);
            num('perMin', 0, 1000);
            num('minFare', 0, 10000);
            num('heavyPerKg', 0, 1000);
            num('heavyThresholdKg', 0, 500);
            num('platformFlatFee', 0, 10000);
            num('durationFactor', 0.5, 5);
            num('roadFactor', 1, 3);
            if (b.pricing.routingUrl !== undefined) {
              const url = String(b.pricing.routingUrl || '').trim() || DEFAULT_PRICING.routingUrl;
              current.routingUrl = /^https?:\/\//.test(url) ? url : DEFAULT_PRICING.routingUrl;
            }
            delete current.heavySurcharge; // replaced by the per-kg rate
            setSetting('pricing', current);
            // A saved pricing change must show on the very next quote: drop cached routes.
            routeCache.clear();
          }
          return sendJson(res, 200, { settings: getAllSettings() });
        }

        if (pathname === '/api/admin/logo' && method === 'POST') {
          const b = await readJsonBody(req);
          if (b.reset) {
            setSetting('logoUrl', '/assets/logo.jpg');
          } else {
            const url = saveDataUrlImage(b.logo, 'brand_logo');
            if (!url) return sendJson(res, 400, { error: 'صورة الشعار غير صالحة' });
            setSetting('logoUrl', url);
          }
          return sendJson(res, 200, { settings: getAllSettings() });
        }

        if (pathname === '/api/admin/password' && method === 'POST') {
          const b = await readJsonBody(req);
          const newPass = String(b.newPassword || '');
          if (newPass.length < 6) return sendJson(res, 400, { error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
          db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPass), me.id);
          return sendJson(res, 200, { ok: true });
        }
      }

      return sendJson(res, 404, { error: 'API route not found' });
    }

    // Serve Static Frontend
    const target = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (serveStaticFile(res, PUBLIC_DIR, target)) return;
    // Fallback to SPA index.html
    serveStaticFile(res, PUBLIC_DIR, 'index.html');
  } catch (err) {
    console.error('[Server Error]', err);
    if (!res.headersSent) sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Trasco Express server running on http://${HOST}:${PORT}`);
  console.log(`SQLite DB: ${DB_PATH}`);
});
