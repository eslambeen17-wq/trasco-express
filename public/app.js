// Trasco Express — تراسكو إكسبريس (Production API-Connected Frontend)
// Connects to real Node.js + SQLite backend (/api/...) so all users/phones share live data!

const TOKEN_KEY = 'trasco_auth_token';
const LANG_KEY = 'trasco_lang';

const GOVERNORATES = [
  'القاهرة (Cairo)', 'الجيزة (Giza)', 'الإسكندرية (Alexandria)', 'القليوبية (Qalyubia)',
  'الشرقية (Sharqia)', 'الدقهلية (Dakahlia)', 'الغربية (Gharbia)', 'المنوفية (Monufia)',
  'الإسماعيلية (Ismailia)', 'السويس (Suez)', 'بورسعيد (Port Said)', 'الفيوم (Fayoum)',
  'بني سويف (Beni Suef)', 'المنيا (Minya)', 'أسيوط (Assiut)', 'سوهاج (Sohag)',
  'الأقصر (Luxor)', 'أسوان (Aswan)'
];

let lang = localStorage.getItem(LANG_KEY) || 'ar';
let authToken = localStorage.getItem(TOKEN_KEY) || '';
let currentUser = null;
let settings = null;
let orders = [];
let rejectedOrderIds = [];
let walletTx = [];
let adminData = { users: [], orders: [], transactions: [] };
let adminTickets = [];
let adminOpenTickets = 0;

let currentScreen = 'login';
let clientTab = 'new';
let courierTab = 'available';
let adminTab = 'overview';
let adminCourierFilter = 'all';
let adminOrderFilter = 'all';
let adminOrderSearch = '';
let newOrderType = 'city_light';
let newOrderPayMethod = 'vodafone_cash';
let showRejectedTrips = false;
let regDocs = { selfie: null, nationalId: null, drivingLicense: null, vehiclePhoto: null, vehicleLicense: null };
let syncTimer = null;

// ---- i18n ----
const T = {
  ar: {
    brand: 'تراسكو إكسبريس', sub: 'Trasco Express • متصل مباشرة', live: 'متصل مباشر', logout: 'خروج', langBtn: 'EN', cur: 'ج.م',
    login: 'تسجيل الدخول', regClient: 'تسجيل عميل', regCourier: 'تسجيل مندوب',
    pending: 'قيد الانتظار', accepted: 'تم القبول', picked_up: 'تم الاستلام', on_the_way: 'في الطريق', delivered: 'تم التسليم', cancelled: 'ملغي',
    failed: 'تسليم متعذر', returned: 'مرتجع للمكتب',
    approved: 'معتمد', rejected: 'مرفوض',
    cash: 'الدفع عند الاستلام', vodafone_cash: 'فودافون كاش / محفظة', instapay: 'إنستاباي (InstaPay)',
    stepLabels: ['انتظار', 'قبول', 'استلام', 'في الطريق', 'تسليم'],
    docs: { selfie: 'صورة سيلفي للوجه', nationalId: 'صورة البطاقة الشخصية', drivingLicense: 'صورة رخصة القيادة', vehiclePhoto: 'صورة الموتوسيكل / العربية', vehicleLicense: 'صورة رخصة المركبة' }
  },
  en: {
    brand: 'Trasco Express', sub: 'تراسكو إكسبريس • Live Backend', live: 'Live', logout: 'Logout', langBtn: 'عربي', cur: 'EGP',
    login: 'Login', regClient: 'Register Client', regCourier: 'Register Courier',
    pending: 'Pending', accepted: 'Accepted', picked_up: 'Picked Up', on_the_way: 'On The Way', delivered: 'Delivered', cancelled: 'Cancelled',
    failed: 'Delivery Failed', returned: 'Returned',
    approved: 'Approved', rejected: 'Rejected',
    cash: 'Cash on Delivery', vodafone_cash: 'Vodafone Cash / Wallet', instapay: 'InstaPay',
    stepLabels: ['Pending', 'Accepted', 'Picked Up', 'On Way', 'Delivered'],
    docs: { selfie: 'Selfie Photo', nationalId: 'National ID Card', drivingLicense: 'Driving License', vehiclePhoto: 'Vehicle Photo', vehicleLicense: 'Vehicle License' }
  }
};
const t = k => (T[lang] && T[lang][k]) || T.ar[k] || k;
const tr = (ar, en) => lang === 'ar' ? ar : en;
const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const fmtMoney = n => `${Number.isInteger(Number(n||0)) ? Number(n||0) : Number(n||0).toFixed(2)} ${t('cur')}`;
const getTypeInfo = id => (settings?.shipmentTypes && settings.shipmentTypes[id]) || { id, icon: '📦', ar: id, en: id, basePrice: 45, perKg: 8, color: '#2a9cb4' };
const typeLabel = id => lang === 'ar' ? getTypeInfo(id).ar : getTypeInfo(id).en;

function showToast(msg, kind = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function copyText(text) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(tr('تم النسخ: ', 'Copied: ') + text, 'success')).catch(() => showToast(text));
  } else {
    showToast(text);
  }
}

function readImageAsDataUrl(file, maxDim = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No file'));
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
          else { w = Math.round(w * maxDim / h); h = maxDim; }
        }
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(ev.target.result);
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ---- Geolocation (courier -> shipment location) ----
function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new Error(tr('المتصفح لا يدعم تحديد الموقع', 'This browser does not support location')));
    }
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }),
      () => reject(new Error(tr('لم نتمكن من قراءة موقعك. اسمح للمتصفح بالوصول إلى الموقع.', 'Could not read your location. Allow location access in the browser.'))),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 20000 }
    );
  });
}

async function sendOrderLocation(id, silent = false) {
  try {
    const pos = await getPosition();
    await api(`/api/orders/${encodeURIComponent(id)}/location`, { method: 'POST', body: JSON.stringify(pos) });
    if (!silent) showToast(tr('تم تحديث موقع الشحنة', 'Shipment location updated'), 'success');
    return true;
  } catch (err) {
    if (!silent) showToast(err.message, 'warning');
    return false;
  }
}

async function manualLocate(id) {
  const ok = await sendOrderLocation(id);
  if (ok) await refreshData(true);
}

async function api(url, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const res = await fetch(url, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && authToken) {
      authToken = '';
      localStorage.removeItem(TOKEN_KEY);
      currentUser = null;
      currentScreen = 'login';
      stopSync();
      render();
    }
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

// ---- Distance-based pricing (order form) ----
let pickupPoint = null;
let dropoffPoint = null;
let pinMode = 'pickup';
let lastQuote = null;
let quoteSeq = 0;
let orderPickerMap = null;
let orderPickerLayers = { pickup: null, dropoff: null };

const fmtNum = (n, d = 2) => {
  const v = Number(n || 0);
  return Number.isInteger(v) ? String(v) : v.toFixed(d).replace(/0+$/, '').replace(/\.$/, '');
};

function resetPins() {
  pickupPoint = null;
  dropoffPoint = null;
  pinMode = 'pickup';
  lastQuote = null;
  orderPickerLayers = { pickup: null, dropoff: null };
  render();
}

function closeModal() { document.getElementById('modal-root').innerHTML = ''; }
function openModal({ title, bodyHtml, footerHtml = '', small = false }) {
  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this) closeModal()">
      <div class="modal ${small ? 'modal-sm' : ''}">
        <div class="modal-header">
          <h3>${title}</h3>
          <button type="button" class="modal-close" onclick="closeModal()">×</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    </div>`;
}
function viewImageModal(src, label) {
  openModal({
    title: esc(label),
    bodyHtml: `<div style="text-align:center;"><img src="${esc(src)}" alt="${esc(label)}" style="max-height:68vh;margin:0 auto;border-radius:12px;border:1px solid var(--border);" /></div>`,
    footerHtml: `<button class="btn btn-primary" onclick="closeModal()">${tr('إغلاق', 'Close')}</button>`
  });
}

// ---- Sync / Data Refresh ----
async function refreshData(silent = false) {
  try {
    if (!currentUser) {
      const cfg = await api('/api/public/config');
      settings = cfg.settings;
      if (!silent) render();
      return;
    }
    const me = await api('/api/auth/me');
    currentUser = me.user;
    settings = me.settings;

    if (currentUser.role === 'admin') {
      const data = await api('/api/admin/overview');
      adminData = { users: data.users, orders: data.orders, transactions: data.transactions };
      settings = data.settings;
      const tk = await api('/api/admin/tickets?status=open').catch(() => ({ tickets: [], openCount: 0 }));
      adminTickets = tk.tickets || [];
      adminOpenTickets = tk.openCount || 0;
    } else if (currentUser.role === 'client') {
      const data = await api('/api/orders');
      orders = data.orders;
      settings = data.settings;
    } else if (currentUser.role === 'courier') {
      const data = await api('/api/orders');
      orders = data.orders;
      rejectedOrderIds = data.rejectedOrderIds || [];
      settings = data.settings;
      const w = await api('/api/wallet');
      currentUser = w.user;
      walletTx = w.transactions || [];
    }
    render();
  } catch (err) {
    if (!silent) showToast(err.message, 'error');
  }
}

function startSync() {
  stopSync();
  syncTimer = setInterval(() => {
    // Only auto-refresh when user is not typing inside a form input or viewing a modal
    const modalOpen = document.getElementById('modal-root')?.innerHTML.trim();
    const activeTag = document.activeElement?.tagName;
    if (!modalOpen && !['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) && currentUser) {
      refreshData(true);
    }
  }, 6000);
}
function stopSync() { if (syncTimer) { clearInterval(syncTimer); syncTimer = null; } }

function toggleLang() {
  lang = lang === 'ar' ? 'en' : 'ar';
  localStorage.setItem(LANG_KEY, lang);
  render();
}

function goScreen(scr) {
  currentScreen = scr;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function logout() {
  authToken = '';
  localStorage.removeItem(TOKEN_KEY);
  currentUser = null;
  orders = [];
  walletTx = [];
  adminData = { users: [], orders: [], transactions: [] };
  adminTickets = [];
  adminOpenTickets = 0;
  supportMsgs = [];
  supportLoaded = false;
  supportOpen = false;
  const supHost = document.getElementById('support-widget');
  if (supHost) supHost.remove();
  stopSync();
  goScreen('login');
  showToast(tr('تم تسجيل الخروج', 'Logged out'));
}

// ---- Header ----
function renderHeader() {
  const logoSrc = settings?.logoUrl || '/assets/logo.jpg';
  const roleChip = currentUser
    ? `<span class="trial-pill" style="background:rgba(42,156,180,0.25);color:#b9f2ff;border-color:rgba(42,156,180,0.45);">${esc(currentUser.role === 'admin' ? tr('الإدارة', 'Admin') : currentUser.role === 'courier' ? tr('مندوب', 'Courier') : tr('عميل', 'Client'))}</span>`
    : '';
  document.getElementById('app-header').innerHTML = `
    <div class="app-header-inner">
      <div class="brand" style="cursor:pointer;" onclick="${currentUser ? 'refreshData()' : `goScreen('login')`}">
        <img src="${esc(logoSrc)}" alt="Trasco Express" class="brand-logo" />
        <div>
          <div class="brand-title">${t('brand')}</div>
          <div class="brand-sub">${t('sub')}</div>
        </div>
      </div>
      <div class="header-actions">
        <span class="trial-pill">● ${t('live')}</span>
        ${roleChip}
        ${currentUser ? `<button class="hdr-btn" onclick="refreshData();showToast('${esc(tr('تم تحديث البيانات','Refreshed'))}','success')">↻</button>` : ''}
        <button class="hdr-btn" onclick="toggleLang()">${t('langBtn')}</button>
        ${currentUser ? `<button class="hdr-btn hdr-btn-danger" onclick="logout()">${t('logout')}</button>` : ''}
      </div>
    </div>`;
}

function renderAuthTabs(active) {
  return `<div class="auth-tabs">
    <button type="button" class="auth-tab ${active === 'login' ? 'active' : ''}" onclick="goScreen('login')">${t('login')}</button>
    <button type="button" class="auth-tab ${active === 'register-client' ? 'active' : ''}" onclick="goScreen('register-client')">${t('regClient')}</button>
    <button type="button" class="auth-tab ${active === 'register-courier' ? 'active' : ''}" onclick="goScreen('register-courier')">${t('regCourier')}</button>
  </div>`;
}

// ---- Login & Registration ----
function renderLoginScreen() {
  const logoSrc = settings?.logoUrl || '/assets/logo.jpg';
  const pr = settings?.pricing || {};
  return `
    <div class="auth-shell">
      <section class="auth-hero">
        <div class="auth-logo-wrap">
          <img src="${esc(logoSrc)}" alt="Trasco Express" class="auth-logo" />
          <div>
            <h1>${t('brand')}</h1>
            <div class="text-sm" style="color:#8cd7e8;font-weight:700;">Trasco Express Logistics</div>
          </div>
        </div>
        <ul class="feature-list">
          <li><span class="feature-dot" style="background:#2a9cb4;"></span>${tr('4 أنواع شحن: داخل المدينة، خارج المدينة، دليفري عربية، محافظات', '4 types: Light City, Outside, Car Delivery, Inter-Governorate')}</li>
          <li><span class="feature-dot" style="background:#76b536;"></span>${tr('توثيق كامل للمندوبين بـ 5 صور ومراجعة الإدارة قبل العمل', '5-photo courier verification enforced by the server')}</li>
          <li><span class="feature-dot" style="background:#df7a38;"></span>${tr('تخزين حقيقي للصور على الخادم (استلام + تسليم + مستندات)', 'Real server-side image storage for IDs & proofs')}</li>
          <li><span class="feature-dot" style="background:#f5c542;"></span>${tr(`تسعير حسب المسافة: ${pr.baseFare ?? 16} ج.م + ${pr.perKm ?? 7} ج.م/كم + ${pr.perMin ?? 0.5} ج.م/دقيقة`, `Distance pricing: ${pr.baseFare ?? 16} EGP + ${pr.perKm ?? 7} EGP/km + ${pr.perMin ?? 0.5} EGP/min`)}</li>
        </ul>
      </section>

      <section class="auth-card">
        ${renderAuthTabs('login')}
        <h2 class="card-title mb-3">${tr('تسجيل الدخول إلى حسابك', 'Sign in to your account')}</h2>
        <form onsubmit="handleLogin(event)" class="form-grid">
          <div class="form-group">
            <label class="form-label">${tr('رقم الموبايل أو البريد الإلكتروني', 'Phone or Email')}</label>
            <input id="login-id" class="form-control" required placeholder="01000000001 / admin@trasco.eg" />
          </div>
          <div class="form-group">
            <label class="form-label">${tr('كلمة المرور', 'Password')}</label>
            <input id="login-pass" type="password" class="form-control" required placeholder="••••••" />
          </div>
          <button type="submit" class="btn btn-primary w-full">${t('login')}</button>
        </form>

      </section>
    </div>`;
}

async function quickLogin(identifier, password) {
  try {
    const res = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password }) });
    authToken = res.token; localStorage.setItem(TOKEN_KEY, authToken);
    currentUser = res.user; settings = res.settings;
    currentScreen = currentUser.role;
    startSync();
    await refreshData();
    showToast(tr('أهلاً بك يا ', 'Welcome, ') + currentUser.name, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const identifier = document.getElementById('login-id').value.trim();
  const password = document.getElementById('login-pass').value;
  await quickLogin(identifier, password);
}

function renderRegisterClientScreen() {
  return `<div class="auth-card wide">
    ${renderAuthTabs('register-client')}
    <h2 class="card-title mb-2">${tr('إنشاء حساب عميل جديد', 'Create New Client Account')}</h2>
    <form onsubmit="handleRegisterClient(event)" class="form-grid cols-2">
      <div class="form-group"><label class="form-label">${tr('الاسم الكامل *', 'Full Name *')}</label><input id="rc-name" class="form-control" required /></div>
      <div class="form-group"><label class="form-label">${tr('رقم الموبايل *', 'Phone *')}</label><input id="rc-phone" class="form-control" required placeholder="01XXXXXXXXX" /></div>
      <div class="form-group"><label class="form-label">${tr('البريد الإلكتروني', 'Email')}</label><input id="rc-email" type="email" class="form-control" /></div>
      <div class="form-group"><label class="form-label">${tr('المحافظة', 'Governorate')}</label><select id="rc-city" class="form-control">${GOVERNORATES.map(g=>`<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
      <div class="form-group" style="grid-column:1/-1;"><label class="form-label">${tr('العنوان الافتراضي', 'Default Address')}</label><input id="rc-addr" class="form-control" /></div>
      <div class="form-group" style="grid-column:1/-1;"><label class="form-label">${tr('كلمة المرور *', 'Password *')}</label><input id="rc-pass" type="password" class="form-control" required minlength="3" /></div>
      <div style="grid-column:1/-1;"><button type="submit" class="btn btn-primary w-full">${tr('إنشاء حساب العميل', 'Create Client Account')}</button></div>
    </form>
  </div>`;
}

async function handleRegisterClient(e) {
  e.preventDefault();
  try {
    const res = await api('/api/auth/register-client', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('rc-name').value.trim(),
        phone: document.getElementById('rc-phone').value.trim(),
        email: document.getElementById('rc-email').value.trim(),
        city: document.getElementById('rc-city').value,
        address: document.getElementById('rc-addr').value.trim(),
        password: document.getElementById('rc-pass').value
      })
    });
    authToken = res.token; localStorage.setItem(TOKEN_KEY, authToken);
    currentUser = res.user; settings = res.settings; currentScreen = 'client';
    startSync(); await refreshData();
    showToast(tr('تم تسجيل حساب العميل بنجاح!', 'Client registered!'), 'success');
  } catch (err) { showToast(err.message, 'error'); }
}

function renderRegisterCourierScreen() {
  const keys = ['selfie', 'nationalId', 'drivingLicense', 'vehiclePhoto', 'vehicleLicense'];
  return `<div class="auth-card wide">
    ${renderAuthTabs('register-courier')}
    <h2 class="card-title mb-2">${tr('تسجيل مندوب (كابتن) جديد', 'Register as Courier')}</h2>
    <div class="alert-banner alert-warning"><div class="text-sm"><strong>⚠️ ${tr('توثيق إلزامي:', 'Verification Required:')}</strong> ${tr('يجب رفع الـ 5 صور المطلوبة. تُحفظ الصور على الخادم ويظل حسابك "قيد المراجعة" حتى تعتمدك الإدارة.', 'Upload all 5 required photos. Account stays Pending Approval until Admin approves you.')}</div></div>
    <form onsubmit="handleRegisterCourier(event)" class="form-grid cols-2">
      <div class="form-group"><label class="form-label">${tr('الاسم الكامل *', 'Full Name *')}</label><input id="rk-name" class="form-control" required /></div>
      <div class="form-group"><label class="form-label">${tr('رقم الموبايل *', 'Phone *')}</label><input id="rk-phone" class="form-control" required /></div>
      <div class="form-group"><label class="form-label">${tr('البريد الإلكتروني', 'Email')}</label><input id="rk-email" type="email" class="form-control" /></div>
      <div class="form-group"><label class="form-label">${tr('المحافظة', 'Governorate')}</label><select id="rk-city" class="form-control">${GOVERNORATES.map(g=>`<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">${tr('نوع المركبة', 'Vehicle')}</label><select id="rk-vehicle" class="form-control"><option value="موتوسيكل / Motorcycle">${tr('موتوسيكل', 'Motorcycle')}</option><option value="سيارة / Car">${tr('سيارة', 'Car')}</option><option value="فان / Van">${tr('فان', 'Van')}</option></select></div>
      <div class="form-group"><label class="form-label">${tr('رقم اللوحة *', 'Plate Number *')}</label><input id="rk-plate" class="form-control" required /></div>
      <div class="form-group" style="grid-column:1/-1;"><label class="form-label">${tr('كلمة المرور *', 'Password *')}</label><input id="rk-pass" type="password" class="form-control" required minlength="3" /></div>
      <div style="grid-column:1/-1;">
        <strong class="text-sm" style="color:var(--navy);">📸 ${tr('صور التوثيق المطلوبة (5 صور إلزامية)', 'Required Verification Photos (5 mandatory)')}</strong>
        <div class="upload-grid mt-2">
          ${keys.map(k => `
            <div class="upload-box ${regDocs[k] ? 'has-file' : ''}">
              <div class="upload-box-head"><span class="upload-title">${t('docs')[k]} *</span><span class="badge ${regDocs[k] ? 'badge-approved' : 'badge-pending'}">${regDocs[k] ? tr('تم', 'OK') : tr('مطلوب', 'Req')}</span></div>
              ${regDocs[k] ? `<img src="${esc(regDocs[k])}" class="upload-preview" />` : ''}
              <label class="upload-trigger">📷 ${regDocs[k] ? tr('تغيير الصورة', 'Change') : tr('رفع / تصوير', 'Upload / Camera')}<input type="file" accept="image/*" capture="environment" class="hidden" onchange="onCourierDocSelected('${k}',this)" /></label>
            </div>`).join('')}
        </div>
      </div>
      <div style="grid-column:1/-1;"><button type="submit" class="btn btn-success w-full">${tr('إرسال الطلب لمراجعة الإدارة', 'Submit for Review')}</button></div>
    </form>
  </div>`;
}

async function onCourierDocSelected(k, input) {
  if (!input.files?.[0]) return;
  regDocs[k] = await readImageAsDataUrl(input.files[0]);
  render();
  showToast(tr('تم إرفاق: ', 'Attached: ') + t('docs')[k], 'success');
}

async function handleRegisterCourier(e) {
  e.preventDefault();
  if (Object.values(regDocs).some(v => !v)) {
    return showToast(tr('يرجى رفع جميع صور التوثيق الـ 5', 'Please upload all 5 verification photos'), 'warning');
  }
  try {
    const res = await api('/api/auth/register-courier', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('rk-name').value.trim(),
        phone: document.getElementById('rk-phone').value.trim(),
        email: document.getElementById('rk-email').value.trim(),
        city: document.getElementById('rk-city').value,
        vehicleType: document.getElementById('rk-vehicle').value,
        plateNumber: document.getElementById('rk-plate').value.trim(),
        password: document.getElementById('rk-pass').value,
        docs: regDocs
      })
    });
    regDocs = { selfie: null, nationalId: null, drivingLicense: null, vehiclePhoto: null, vehicleLicense: null };
    authToken = res.token; localStorage.setItem(TOKEN_KEY, authToken);
    currentUser = res.user; settings = res.settings; currentScreen = 'courier';
    startSync(); await refreshData();
    showToast(tr('تم إرسال طلبك! في انتظار موافقة الإدارة.', 'Submitted! Pending Admin approval.'), 'success');
  } catch (err) { showToast(err.message, 'error'); }
}

// ---- Reusable Components ----
function renderTimeline(status) {
  if (status === 'cancelled') return `<div class="badge badge-cancelled" style="justify-content:center;padding:0.4rem;">✖ ${tr('ملغي', 'Cancelled')}</div>`;
  const steps = ['pending', 'accepted', 'picked_up', 'on_the_way', 'delivered'];
  const idx = steps.indexOf(status);
  return `<div class="timeline">${steps.map((s,i)=>`<div class="t-step ${i<idx?'done':i===idx?'active':''}"><div class="t-bar"></div><span class="t-lbl">${t('stepLabels')[i]}</span></div>`).join('')}</div>`;
}
function photoUrls(o, stage) {
  const list = (o.photos && o.photos[stage]) ? o.photos[stage].map(p => p.url).filter(Boolean) : [];
  const single = stage === 'pickup' ? o.pickupPhoto : o.deliveryPhoto;
  if (!list.length && single) list.push(single);
  return list;
}
function renderProofStrip(o) {
  const groups = [
    { stage: 'pickup', label: '📷 ' + tr('صور الاستلام', 'Pickup photos') },
    { stage: 'delivery', label: '✅ ' + tr('صور التسليم', 'Delivery photos') }
  ];
  const blocks = groups.map(g => {
    const urls = photoUrls(o, g.stage);
    if (!urls.length) return '';
    return `<div class="proof-group">
      <div class="proof-group-head">${g.label} <span class="proof-count">${urls.length}</span></div>
      <div class="proof-strip">${urls.map((u, i) => `<div class="proof-thumb-card" onclick="viewImageModal('${esc(u)}','${esc(g.label + ' — ' + o.id + (urls.length > 1 ? ' #' + (i + 1) : ''))}')"><img src="${esc(u)}" /><span>${tr('صورة', 'Photo')} ${i + 1}</span></div>`).join('')}</div>
    </div>`;
  }).join('');
  if (!blocks) return '';
  return `<div class="proof-groups">${blocks}</div>`;
}
function renderPayBox() {
  if (!settings) return '';
  return `<div class="pay-box">
    <div class="text-xs fw-700" style="color:var(--navy);">💳 ${tr('بيانات التحويل الرسمية المعتمدة من الإدارة:', 'Official Transfer Details:')}</div>
    <div class="pay-row"><div><div class="text-xs text-muted fw-600">${tr('فودافون كاش / محفظة', 'Vodafone Cash / Wallet')}</div><div class="pay-num">${esc(settings.vodafoneCash)}</div></div><button type="button" class="btn btn-outline btn-sm" onclick="copyText('${esc(settings.vodafoneCash)}')">${tr('نسخ','Copy')}</button></div>
    <div class="text-xs text-muted">${tr('باسم:', 'Holder:')} <strong>${esc(settings.walletHolder)}</strong></div>
  </div>`;
}

// ---- Client Dashboard ----
function renderClientDashboard() {
  const active = orders.filter(o => !['delivered', 'cancelled'].includes(o.status)).length;
  const done = orders.filter(o => o.status === 'delivered').length;
  const totalSpent = orders.filter(o => o.status !== 'cancelled').reduce((a,b) => a + b.price, 0);
  return `
    <div class="kpi-grid">
      <div class="kpi-card"><span class="kpi-label">${tr('إجمالي طلباتي','My Orders')}</span><span class="kpi-value">${orders.length}</span><span class="kpi-sub">${esc(currentUser.name)}</span></div>
      <div class="kpi-card teal"><span class="kpi-label">${tr('نشطة','Active')}</span><span class="kpi-value">${active}</span><span class="kpi-sub">${tr('قيد التنفيذ','In progress')}</span></div>
      <div class="kpi-card lime"><span class="kpi-label">${tr('تم تسليمها','Delivered')}</span><span class="kpi-value">${done}</span><span class="kpi-sub">${tr('موثقة بالصور','Verified')}</span></div>
      <div class="kpi-card orange"><span class="kpi-label">${tr('إجمالي القيمة','Total')}</span><span class="kpi-value">${fmtMoney(totalSpent)}</span><span class="kpi-sub">${tr('كل الشحنات','All orders')}</span></div>
    </div>
    <div class="nav-tabs">
      <button class="nav-tab ${clientTab==='new'?'active':''}" onclick="clientTab='new';render();">➕ ${tr('طلب شحنة جديدة','New Shipment')}</button>
      <button class="nav-tab ${clientTab==='orders'?'active':''}" onclick="clientTab='orders';render();">📦 ${tr('شحناتي','My Shipments')} <span class="count-badge" style="background:var(--teal);">${orders.length}</span></button>
      <button class="nav-tab ${clientTab==='payments'?'active':''}" onclick="clientTab='payments';render();">💳 ${tr('بيانات التحويل','Payments')}</button>
    </div>
    ${clientTab==='new'?renderClientNewOrderForm():clientTab==='orders'?renderClientOrders():`<div class="card">${renderPayBox()}</div>`}
  `;
}

function renderClientNewOrderForm() {
  const types = Object.values(settings?.shipmentTypes || {});
  const pg0 = currentUser.city || GOVERNORATES[0];
  return `<div class="card">
    <div class="card-header"><h3 class="card-title">${tr('إنشاء طلب شحنة جديدة','Create Shipment Order')}</h3><span class="badge badge-approved">${tr('تسعير حسب المسافة','Distance-based pricing')}</span></div>
    <form onsubmit="handleCreateOrder(event)" class="form-grid">
      <div class="type-grid">
        ${types.map(tp=>`<button type="button" class="type-card ${newOrderType===tp.id?'selected':''}" onclick="newOrderType='${tp.id}';render();"><span class="type-icon">${tp.icon}</span><span class="type-name">${lang==='ar'?esc(tp.ar):esc(tp.en)}</span><span class="text-xs text-muted">${esc(tp.maxHint||'')}</span></button>`).join('')}
      </div>
      <div class="form-grid cols-2">
        <div class="form-group"><label class="form-label">${tr('محافظة الاستلام','Pickup Gov')}</label><select id="no-pgov" class="form-control">${GOVERNORATES.map(g=>`<option value="${esc(g)}" ${g===pg0?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
        <div class="form-group"><label class="form-label">${tr('عنوان الاستلام *','Pickup Address *')}</label><input id="no-paddr" class="form-control" required value="${esc(currentUser.address||'')}" /></div>
        <div class="form-group"><label class="form-label">${tr('محافظة التسليم','Drop-off Gov')}</label><select id="no-dgov" class="form-control">${GOVERNORATES.map(g=>`<option value="${esc(g)}" ${g===pg0?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
        <div class="form-group"><label class="form-label">${tr('عنوان التسليم *','Drop-off Address *')}</label><input id="no-daddr" class="form-control" required /></div>
        <div class="form-group"><label class="form-label">${tr('اسم المستلم *','Receiver Name *')}</label><input id="no-rname" class="form-control" required /></div>
        <div class="form-group"><label class="form-label">${tr('هاتف المستلم *','Receiver Phone *')}</label><input id="no-rphone" class="form-control" required placeholder="01XXXXXXXXX" /></div>
        <div class="form-group"><label class="form-label">${tr('الوزن (كجم) *','Weight (kg) *')}</label><input id="no-weight" type="number" min="0.5" step="0.5" value="2" class="form-control" required oninput="refreshQuote()" /></div>
        <div class="form-group"><label class="form-label">${tr('طريقة الدفع','Payment Method')}</label><select id="no-pay" class="form-control" onchange="newOrderPayMethod=this.value;document.getElementById('pay-wrap').classList.toggle('hidden',this.value==='cash');"><option value="vodafone_cash" ${newOrderPayMethod==='vodafone_cash'?'selected':''}>${t('vodafone_cash')}</option><option value="cash" ${newOrderPayMethod==='cash'?'selected':''}>${t('cash')}</option></select></div>
      </div>

      <div class="card" style="box-shadow:none;border:1px dashed var(--border);">
        <div class="card-header"><h3 class="card-title">📍 ${tr('موقع الاستلام وموقع التسليم','Pickup and drop-off points')}</h3></div>
        <div class="flex gap-2 flex-wrap mb-2">
          <button type="button" id="pin-btn-pickup" class="btn btn-sm ${pinMode==='pickup'?'btn-teal':'btn-outline'}" onclick="setPinMode('pickup')">📍 ${tr('موقع الاستلام','Pickup point')}</button>
          <button type="button" id="pin-btn-dropoff" class="btn btn-sm ${pinMode==='dropoff'?'btn-teal':'btn-outline'}" onclick="setPinMode('dropoff')">🏁 ${tr('موقع التسليم','Drop-off point')}</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="useMyLocation()">🎯 ${tr('استخدم موقعي الحالي','Use my current location')}</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="resetPins()">↺ ${tr('إعادة تعيين','Reset')}</button>
        </div>
        <div id="order-pick-map" class="map-box" style="height:280px;"></div>
        <div class="text-xs text-muted mt-2">${tr('اضغط على الخريطة لوضع النقطة المختارة. بدّل بين «موقع الاستلام» و«موقع التسليم» لتعديل أي نقطة.','Tap the map to place the selected point. Switch between Pickup and Drop-off to move each one.')}</div>
        <div class="text-xs fw-700 mt-2" id="pin-hint" style="color:var(--teal);"></div>
        <div class="list-stack mt-2" style="gap:0.35rem;" id="pin-status"></div>
      </div>

      <div class="form-group"><label class="form-label">${tr('تفاصيل الشحنة *','Shipment Details *')}</label><input id="no-details" class="form-control" required /></div>
      <div class="form-group"><label class="form-label">${tr('ملاحظات للمندوب','Notes')}</label><textarea id="no-notes" class="form-control"></textarea></div>
      <div class="form-group"><label class="form-label">${tr('في حاجة مرتجعة من العميل؟ (اختياري)','Anything to collect back from the customer? (optional)')}</label><input id="no-return" class="form-control" placeholder="${tr('مثال: استلام القطعة المرتجعة','e.g. collect the returned item')}" /></div>
      <div id="pay-wrap" class="${newOrderPayMethod==='cash'?'hidden':''}">${renderPayBox()}<div class="form-group mt-2"><label class="form-label">${tr('رقم مرجع التحويل (اختياري)','Transfer Reference')}</label><input id="no-ref" class="form-control" /></div></div>

      <div class="card" style="box-shadow:none;border:1px solid var(--border);">
        <div class="card-header"><h3 class="card-title">🧾 ${tr('تفاصيل السعر','Price breakdown')}</h3><span class="text-xs text-muted" id="quote-basis"></span></div>
        <div class="list-stack" style="gap:0.35rem;" id="quote-lines"></div>
        <div class="price-summary mt-2"><div><div class="text-sm fw-700">${tr('الإجمالي المستحق','Total')}</div><div class="text-xs" style="color:rgba(255,255,255,0.78);" id="quote-note"></div></div><div class="price-total" id="lp-tot">—</div></div>
      </div>
      <button type="submit" class="btn btn-success w-full" style="padding:0.8rem;">🚀 ${tr('تأكيد وإرسال طلب الشحنة','Submit Shipment Order')}</button>
    </form>
  </div>`;
}

// ---- Order form: pickup/drop-off pins, live distance quote ----
function setPinMode(mode) {
  pinMode = mode;
  updatePinButtons();
}

function updatePinButtons() {
  const ids = { pickup: 'pin-btn-pickup', dropoff: 'pin-btn-dropoff' };
  for (const mode of Object.keys(ids)) {
    const el = document.getElementById(ids[mode]);
    if (!el) continue;
    const on = pinMode === mode;
    el.classList.toggle('btn-teal', on);
    el.classList.toggle('btn-outline', !on);
  }
  const hint = document.getElementById('pin-hint');
  if (hint) {
    hint.textContent = pinMode === 'pickup'
      ? tr('الوضع الحالي: ضع موقع الاستلام','Now placing: pickup point')
      : tr('الوضع الحالي: ضع موقع التسليم','Now placing: drop-off point');
  }
}

function drawOrderPins() {
  if (!orderPickerMap || typeof L === 'undefined') return;
  for (const kind of ['pickup', 'dropoff']) {
    if (orderPickerLayers[kind]) {
      try { orderPickerMap.removeLayer(orderPickerLayers[kind]); } catch (e) {}
      orderPickerLayers[kind] = null;
    }
  }
  const add = (kind, point, color, label) => {
    if (!point) return;
    orderPickerLayers[kind] = L.circleMarker([point.lat, point.lng], {
      radius: 9, color: '#ffffff', weight: 2, fillColor: color, fillOpacity: 1
    }).addTo(orderPickerMap).bindTooltip(label);
  };
  add('pickup', pickupPoint, '#2a9cb4', tr('موقع الاستلام', 'Pickup'));
  add('dropoff', dropoffPoint, '#df7a38', tr('موقع التسليم', 'Drop-off'));
  if (pickupPoint && dropoffPoint) {
    try {
      orderPickerMap.fitBounds([[pickupPoint.lat, pickupPoint.lng], [dropoffPoint.lat, dropoffPoint.lng]], { padding: [30, 30], maxZoom: 16 });
    } catch (e) {}
  }
}

function mountOrderPicker() {
  const box = document.getElementById('order-pick-map');
  if (!box) {
    if (orderPickerMap) { try { orderPickerMap.remove(); } catch (e) {} orderPickerMap = null; }
    orderPickerLayers = { pickup: null, dropoff: null };
    return;
  }
  if (typeof L === 'undefined') return;
  if (orderPickerMap && orderPickerMap.getContainer() === box) { drawOrderPins(); updatePinButtons(); return; }
  if (orderPickerMap) { try { orderPickerMap.remove(); } catch (e) {} }
  const center = pickupPoint ? [pickupPoint.lat, pickupPoint.lng] : [30.0444, 31.2357];
  const map = L.map(box, { scrollWheelZoom: false }).setView(center, pickupPoint ? 14 : 11);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  map.on('click', (e) => placePin({ lat: e.latlng.lat, lng: e.latlng.lng }));
  orderPickerMap = map;
  orderPickerLayers = { pickup: null, dropoff: null };
  drawOrderPins();
  updatePinButtons();
  setTimeout(() => { try { map.invalidateSize(); } catch (e) {} }, 150);
}

function afterPinChange() {
  updatePinButtons();
  drawOrderPins();
  renderPinStatus();
  refreshQuote();
}

function placePin(point) {
  const p = { lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) };
  if (pinMode === 'pickup') {
    pickupPoint = p;
    if (!dropoffPoint) pinMode = 'dropoff';
  } else {
    dropoffPoint = p;
    if (!pickupPoint) pinMode = 'pickup';
  }
  afterPinChange();
}

async function useMyLocation() {
  try {
    const pos = await getPosition();
    if (pinMode === 'pickup') {
      pickupPoint = pos;
      if (!dropoffPoint) pinMode = 'dropoff';
    } else {
      dropoffPoint = pos;
      if (!pickupPoint) pinMode = 'pickup';
    }
    if (orderPickerMap) { try { orderPickerMap.setView([pos.lat, pos.lng], 15); } catch (e) {} }
    afterPinChange();
  } catch (err) { showToast(err.message, 'warning'); }
}

function renderPinStatus() {
  const box = document.getElementById('pin-status');
  if (!box) return;
  const line = (label, p) => `<div class="pay-row"><span class="text-xs fw-700">${label}</span><span class="text-xs" dir="ltr" style="font-variant-numeric:tabular-nums;">${p ? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` : tr('لم يُحدد بعد', 'Not set yet')}</span></div>`;
  box.innerHTML = line('📍 ' + tr('موقع الاستلام', 'Pickup point'), pickupPoint) + line('🏁 ' + tr('موقع التسليم', 'Drop-off point'), dropoffPoint);
}

async function refreshQuote() {
  const seq = ++quoteSeq;
  if (!pickupPoint || !dropoffPoint) {
    lastQuote = null;
    renderQuote(null);
    return;
  }
  renderQuote(null, tr('جاري حساب المسافة…', 'Calculating distance…'));
  const weight = Number(document.getElementById('no-weight')?.value) || 1;
  try {
    const data = await api('/api/price/quote', {
      method: 'POST',
      body: JSON.stringify({
        pickupLat: pickupPoint.lat, pickupLng: pickupPoint.lng,
        dropoffLat: dropoffPoint.lat, dropoffLng: dropoffPoint.lng,
        weight
      })
    });
    if (seq !== quoteSeq) return;
    lastQuote = data.quote;
    renderQuote(lastQuote);
  } catch (err) {
    if (seq !== quoteSeq) return;
    lastQuote = null;
    renderQuote(null, err.message);
  }
}

function renderQuote(q, message) {
  const lines = document.getElementById('quote-lines');
  const total = document.getElementById('lp-tot');
  const note = document.getElementById('quote-note');
  const basis = document.getElementById('quote-basis');
  if (!lines || !total) return;
  if (!q) {
    lines.innerHTML = `<div class="text-sm text-muted">${esc(message || tr('حدد موقع الاستلام وموقع التسليم على الخريطة لعرض السعر.', 'Set both points on the map to see the price.'))}</div>`;
    total.textContent = '—';
    if (note) note.textContent = '';
    if (basis) basis.textContent = '';
    return;
  }
  const p = settings?.pricing || {};
  const row = (label, sub, value) => `<div class="pay-row"><div><div class="text-sm fw-700">${label}</div>${sub ? `<div class="text-xs text-muted">${sub}</div>` : ''}</div><strong style="font-variant-numeric:tabular-nums;">${fmtMoney(value)}</strong></div>`;
  let html = '';
  html += row(tr('الأجرة الأساسية', 'Base fare'), '', q.baseFare);
  html += row(tr('المسافة', 'Distance'), `${fmtNum(q.distanceKm)} ${tr('كم', 'km')} × ${fmtMoney(p.perKm ?? 7)}`, q.distanceFee);
  html += row(tr('الوقت', 'Time'), `${fmtNum(q.durationMin, 0)} ${tr('دقيقة', 'min')} × ${fmtMoney(p.perMin ?? 0.5)}`, q.timeFee);
  if (q.minApplied) html += row(tr('فرق الحد الأدنى للأجرة', 'Minimum fare top-up'), `${tr('قبل الحد الأدنى', 'Before minimum')}: ${fmtMoney(q.tripFare)}`, q.minAdjustment);
  if (q.heavyApplied) html += row(tr('رسوم الوزن الثقيل', 'Heavy parcel surcharge'), `${fmtNum(q.heavyKgOver)} ${tr('كجم فوق', 'kg over')} ${fmtNum(q.heavyThresholdKg, 0)} × ${fmtMoney(q.heavyPerKg)}/${tr('كجم', 'kg')}`, q.heavyFee);
  lines.innerHTML = html;
  total.textContent = fmtMoney(q.total);
  if (note) note.textContent = `${fmtNum(q.distanceKm)} ${tr('كم', 'km')} • ${fmtNum(q.durationMin, 0)} ${tr('دقيقة', 'min')}`;
  if (basis) basis.textContent = q.basis === 'route' ? tr('مسافة الطريق الفعلية', 'Road distance') : tr('تقديري — تعذر حساب الطريق', 'Estimated — route unavailable');
}

async function handleCreateOrder(e) {
  e.preventDefault();
  if (!pickupPoint || !dropoffPoint) {
    showToast(tr('حدد موقع الاستلام وموقع التسليم على الخريطة أولاً', 'Set the pickup and drop-off points on the map first'), 'warning');
    return;
  }
  try {
    const res = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        type: newOrderType,
        pickupGov: document.getElementById('no-pgov').value,
        pickupAddress: document.getElementById('no-paddr').value.trim(),
        dropoffGov: document.getElementById('no-dgov').value,
        dropoffAddress: document.getElementById('no-daddr').value.trim(),
        pickupLat: pickupPoint.lat,
        pickupLng: pickupPoint.lng,
        dropoffLat: dropoffPoint.lat,
        dropoffLng: dropoffPoint.lng,
        receiverName: document.getElementById('no-rname').value.trim(),
        receiverPhone: document.getElementById('no-rphone').value.trim(),
        weight: Number(document.getElementById('no-weight').value) || 1,
        paymentMethod: newOrderPayMethod,
        transferRef: (document.getElementById('no-ref')?.value || '').trim(),
        details: document.getElementById('no-details').value.trim(),
        notes: document.getElementById('no-notes').value.trim(),
        returnItem: (document.getElementById('no-return')?.value || '').trim()
      })
    });
    pickupPoint = null;
    dropoffPoint = null;
    pinMode = 'pickup';
    lastQuote = null;
    clientTab = 'orders';
    await refreshData();
    showToast(tr(`تم إنشاء الشحنة ${res.order.id}!`, `Order ${res.order.id} created!`), 'success');
  } catch (err) { showToast(err.message, 'error'); }
}

function renderOrderFareLines(o) {
  if (!o.pricing) return '';
  const p = o.pricing;
  const parts = [];
  parts.push(`${tr('أساسي','Base')} ${fmtMoney(p.baseFare)}`);
  if (p.distanceKm != null) parts.push(`${tr('مسافة','Distance')} ${fmtNum(p.distanceKm)} ${tr('كم','km')}: ${fmtMoney(p.distanceFee)}`);
  if (p.durationMin != null) parts.push(`${tr('وقت','Time')} ${fmtNum(p.durationMin, 0)} ${tr('دقيقة','min')}: ${fmtMoney(p.timeFee)}`);
  if (p.minAdjustment > 0) parts.push(`${tr('حد أدنى','Minimum')}: ${fmtMoney(p.minAdjustment)}`);
  if (p.heavyFee > 0) parts.push(`${tr('وزن ثقيل','Heavy')}${p.heavyKgOver != null ? ` ${fmtNum(p.heavyKgOver)} ${tr('كجم','kg')} × ${fmtMoney(p.heavyPerKg)}` : ''}: ${fmtMoney(p.heavyFee)}`);
  return `<div class="text-xs text-muted" style="line-height:1.7;">🧾 ${parts.join(' • ')}</div>`;
}

function renderClientOrders() {
  if (!orders.length) return `<div class="empty-state"><div class="emoji">📦</div>${tr('لا توجد شحنات بعد.','No shipments yet.')}</div>`;
  return `<div class="list-stack">${orders.map(o => `
    <div class="shipment-card">
      <div class="shipment-head">
        <div class="flex items-center gap-2 flex-wrap"><span class="shipment-code">${esc(o.id)}</span><span class="badge" style="background:var(--surface-alt);border:1px solid var(--border);">${getTypeInfo(o.type).icon} ${esc(typeLabel(o.type))}</span></div>
        <span class="badge badge-${o.status}">${t(o.status)}</span>
      </div>
      ${renderTimeline(o.status)}
      ${o.lastLocation ? `<div class="map-card">
        <div class="map-head"><span>📍 ${tr('آخر موقع معروف للمندوب','Courier last known location')}</span><span class="text-xs text-muted">${esc(o.lastLocation.at || '')}</span></div>
        <div class="map-box" id="map-${esc(o.id)}"></div>
        <a class="map-link" href="https://www.openstreetmap.org/?mlat=${o.lastLocation.lat}&mlon=${o.lastLocation.lng}#map=16/${o.lastLocation.lat}/${o.lastLocation.lng}" target="_blank" rel="noopener">${tr('فتح في خريطة أكبر','Open larger map')}</a>
      </div>` : ''}
      <div class="route-box">
        <div class="route-line"><span class="dot-from"></span><div><strong>${tr('من:','From:')}</strong> ${esc(o.pickupGov)} — ${esc(o.pickupAddress)}</div></div>
        <div class="route-line"><span class="dot-to"></span><div><strong>${tr('إلى:','To:')}</strong> ${esc(o.dropoffGov)} — ${esc(o.dropoffAddress)}</div></div>
      </div>
      <div class="flex flex-wrap justify-between gap-2 text-sm"><span><strong>${tr('المستلم:','Receiver:')}</strong> ${esc(o.receiverName)} (${esc(o.receiverPhone)})</span><span><strong>${fmtMoney(o.price)}</strong> • ${o.weight} ${tr('كجم','kg')}${o.pricing && o.pricing.distanceKm != null ? ` • ${fmtNum(o.pricing.distanceKm)} ${tr('كم','km')}` : ''}</span></div>
      ${renderOrderFareLines(o)}
      <div class="text-xs text-muted flex flex-wrap justify-between gap-2"><span>💳 ${t(o.paymentMethod)} ${o.transferRef?`(${esc(o.transferRef)})`:''}</span><span>${o.courierName ? `🛵 ${esc(o.courierName)} (${esc(o.courierPhone)})` : tr('في انتظار مندوب معتمد','Waiting for courier')}</span></div>
      ${renderProofStrip(o)}
      ${o.status === 'pending' ? `<div class="flex justify-end"><button class="btn btn-danger btn-sm" onclick="cancelOrder('${esc(o.id)}')">${tr('إلغاء الطلب','Cancel')}</button></div>` : ''}
    </div>`).join('')}</div>`;
}
async function cancelOrder(id) {
  try { await api(`/api/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' }); await refreshData(); showToast(tr('تم الإلغاء','Cancelled'),'warning'); }
  catch (err) { showToast(err.message,'error'); }
}

// ---- Courier Dashboard ----
function renderCourierDashboard() {
  if (currentUser.status !== 'approved') {
    const isRej = currentUser.status === 'rejected';
    const keys = ['selfie','nationalId','drivingLicense','vehiclePhoto','vehicleLicense'];
    return `
      <div class="alert-banner ${isRej?'alert-danger':'alert-warning'}">
        <div>
          <h3 style="margin:0 0 0.3rem;">${isRej ? `✖ ${tr('تم رفض طلب التوثيق','Verification Rejected')}` : `⏳ ${tr('حسابك قيد مراجعة الإدارة (Pending Approval)','Account Pending Approval')}`}</h3>
          <div class="text-sm">${isRej ? esc(currentUser.rejectionReason) : tr('لا يمكنك قبول أي رحلات حتى توافق الإدارة على صورك ومستنداتك.','You cannot accept trips until Admin reviews and approves your documents.')}</div>
        </div>
        <span class="badge badge-${currentUser.status}">${t(currentUser.status)}</span>
      </div>
      <div class="card"><div class="card-header"><h3 class="card-title">${tr('المستندات المرفوعة','Uploaded Documents')}</h3></div>
        <div class="doc-grid">${keys.map(k=>`<div class="doc-card">${currentUser.docs?.[k]?`<img src="${esc(currentUser.docs[k])}" onclick="viewImageModal('${esc(currentUser.docs[k])}','${esc(t('docs')[k])}')" />`:''}<div class="doc-card-foot"><span>${t('docs')[k]}</span><span class="badge badge-pending">${isRej?tr('مطلوب تحديث','Update'):tr('قيد الفحص','Reviewing')}</span></div></div>`).join('')}</div>
      </div>`;
  }

  const avail = orders.filter(o => o.status === 'pending' && (showRejectedTrips || !rejectedOrderIds.includes(o.id)));
  const rejCount = orders.filter(o => o.status === 'pending' && rejectedOrderIds.includes(o.id)).length;
  const active = orders.filter(o => o.courierId === currentUser.id && ['accepted','picked_up','on_the_way'].includes(o.status));
  const history = orders.filter(o => o.courierId === currentUser.id && ['delivered','cancelled','failed','returned'].includes(o.status));
  const comm = Number(settings?.pricing?.platformFlatFee ?? 8);

  return `
    <div class="kpi-grid">
      <div class="kpi-card lime"><span class="kpi-label">${tr('رصيد المحفظة','Wallet Balance')}</span><span class="kpi-value">${fmtMoney(currentUser.walletBalance)}</span><span class="kpi-sub">${tr('صافي أرباحك','Net share')}</span></div>
      <div class="kpi-card teal"><span class="kpi-label">${tr('رحلات متاحة','Available')}</span><span class="kpi-value">${avail.length}</span><span class="kpi-sub">${tr('جاهزة للقبول','Ready')}</span></div>
      <div class="kpi-card orange"><span class="kpi-label">${tr('رحلات نشطة','Active')}</span><span class="kpi-value">${active.length}</span><span class="kpi-sub">${tr('قيد التنفيذ','Ongoing')}</span></div>
      <div class="kpi-card"><span class="kpi-label">${tr('رسوم تراسكو لكل طلب','Trasco fee per order')}</span><span class="kpi-value">${fmtMoney(comm)}</span><span class="kpi-sub">${tr('المكتمل:','Done:')} ${currentUser.completedCount||0}</span></div>
    </div>
    <div class="nav-tabs">
      <button class="nav-tab ${courierTab==='available'?'active':''}" onclick="courierTab='available';render();">🛵 ${tr('الرحلات المتاحة','Available')} <span class="count-badge">${avail.length}</span></button>
      <button class="nav-tab ${courierTab==='active'?'active':''}" onclick="courierTab='active';render();">📍 ${tr('رحلاتي الحالية','Active')} <span class="count-badge" style="background:var(--teal);">${active.length}</span></button>
      <button class="nav-tab ${courierTab==='wallet'?'active':''}" onclick="courierTab='wallet';render();">💰 ${tr('المحفظة والسجل','Wallet & History')}</button>
    </div>
    ${courierTab==='available'?renderCourierAvail(avail,rejCount,comm):courierTab==='active'?renderCourierActive(active):renderCourierWallet(history)}
  `;
}

function renderCourierAvail(trips, rejCount, pct) {
  if (!trips.length) return `<div class="empty-state"><div class="emoji">🛵</div>${tr('لا توجد رحلات متاحة الآن.','No available trips right now.')}</div>`;
  return `
    ${rejCount?`<div class="flex justify-end mb-2"><button class="btn btn-outline btn-sm" onclick="showRejectedTrips=!showRejectedTrips;render();">${showRejectedTrips?tr('إخفاء المرفوضة','Hide Rejected'):`${tr('إظهار المرفوضة','Show Rejected')} (${rejCount})`}</button></div>`:''}
    <div class="list-stack">${trips.map(o => {
      const net = Number(o.courierShare ?? o.price);
      const dist = (o.pricing && o.pricing.distanceKm != null)
        ? `${fmtNum(o.pricing.distanceKm)} ${tr('كم','km')} • ${fmtNum(o.pricing.durationMin, 0)} ${tr('دقيقة','min')}` : '';
      return `<div class="shipment-card">
        <div class="shipment-head">
          <div class="flex items-center gap-2 flex-wrap"><span class="shipment-code">${esc(o.id)}</span><span class="badge badge-accepted">${getTypeInfo(o.type).icon} ${esc(typeLabel(o.type))}</span></div>
          <span class="text-sm fw-800" style="color:var(--lime);">${tr('أرباحك:','You earn:')} ${fmtMoney(net)}</span>
        </div>
        <div class="route-box">
          <div class="route-line"><span class="dot-from"></span><div><strong>${tr('من:','From:')}</strong> ${esc(o.pickupGov)} — ${esc(o.pickupAddress)}</div></div>
          <div class="route-line"><span class="dot-to"></span><div><strong>${tr('إلى:','To:')}</strong> ${esc(o.dropoffGov)} — ${esc(o.dropoffAddress)}</div></div>
        </div>
        <div class="flex flex-wrap justify-between gap-2 text-sm text-muted">
          <span>${o.weight} ${tr('كجم','kg')}${dist ? ' • ' + dist : ''} • ${tr('إجمالي الشحنة:','Order total:')} ${fmtMoney(o.price)}</span>
          <div class="flex gap-2">
            <button class="btn btn-outline btn-sm" onclick="rejectTrip('${esc(o.id)}')">${tr('رفض','Reject')}</button>
            <button class="btn btn-success btn-sm" onclick="acceptTrip('${esc(o.id)}')">✓ ${tr('قبول الرحلة','Accept')}</button>
          </div>
        </div>
      </div>`;
    }).join('')}</div>`;
}
async function acceptTrip(id) {
  try { await api(`/api/orders/${encodeURIComponent(id)}/accept`, { method: 'POST' }); await sendOrderLocation(id, true); courierTab = 'active'; await refreshData(); showToast(tr('تم قبول الرحلة! ارفع صور الاستلام عند استلام الشحنة.','Trip accepted!'),'success'); }
  catch (err) { showToast(err.message,'error'); }
}
async function rejectTrip(id) {
  try { await api(`/api/orders/${encodeURIComponent(id)}/reject`, { method: 'POST' }); await refreshData(); showToast(tr('تم تخطي الرحلة','Skipped')); }
  catch (err) { showToast(err.message,'error'); }
}

function renderCourierActive(active) {
  if (!active.length) return `<div class="empty-state"><div class="emoji">📍</div>${tr('لا توجد رحلات نشطة.','No active trips.')}</div>`;
  return `<div class="list-stack">${active.map(o => {
    let act = '';
    if (o.status === 'accepted') {
      act = `<div class="alert-banner alert-warning" style="margin:0;"><div class="text-sm"><strong>1️⃣</strong> ${tr('التقط عدة صور للشحنة عند الاستلام (صورة واحدة على الأقل)','Take several pickup photos (at least one)')}</div><label class="btn btn-primary btn-sm" style="cursor:pointer;">📷 ${tr('تصوير / اختيار صور الاستلام','Take / choose pickup photos')}<input type="file" accept="image/*" capture="environment" multiple class="hidden" onchange="uploadStagePhotos('${esc(o.id)}','pickup',this)" /></label></div>`;
    } else if (o.status === 'picked_up') {
      act = `<div class="flex justify-between gap-2 flex-wrap"><label class="btn btn-outline btn-sm" style="cursor:pointer;">➕ ${tr('إضافة صور استلام','Add pickup photos')}<input type="file" accept="image/*" capture="environment" multiple class="hidden" onchange="addStagePhotos('${esc(o.id)}','pickup',this)" /></label><button class="btn btn-warning btn-sm" onclick="markOnWay('${esc(o.id)}')">🚚 ${tr('تم التحرك — في الطريق للمستلم','Mark On The Way')}</button></div>`;
    } else if (o.status === 'on_the_way') {
      act = `<div class="alert-banner alert-success" style="margin:0;"><div class="text-sm"><strong>🏁</strong> ${tr('التقط عدة صور عند التسليم لإيداع الربح في محفظتك','Take several delivery photos to credit your wallet')}</div><label class="btn btn-success btn-sm" style="cursor:pointer;">✅ ${tr('تصوير / اختيار صور التسليم','Take / choose delivery photos')}<input type="file" accept="image/*" capture="environment" multiple class="hidden" onchange="uploadStagePhotos('${esc(o.id)}','delivery',this)" /></label></div>`;
    }
    return `<div class="shipment-card">
      <div class="shipment-head"><div class="flex items-center gap-2"><span class="shipment-code">${esc(o.id)}</span><span class="badge badge-${o.status}">${t(o.status)}</span></div><span class="text-sm fw-800" style="color:var(--lime);">${fmtMoney(o.courierShare)}</span></div>
      ${renderTimeline(o.status)}
      <div class="route-box">
        <div class="route-line"><span class="dot-from"></span><div>${esc(o.pickupGov)} — ${esc(o.pickupAddress)}</div></div>
        <div class="route-line"><span class="dot-to"></span><div>${esc(o.dropoffGov)} — ${esc(o.dropoffAddress)}</div></div>
      </div>
      <div class="text-sm"><strong>${tr('المستلم:','Receiver:')}</strong> ${esc(o.receiverName)} (<a href="tel:${esc(o.receiverPhone)}" style="color:var(--teal);font-weight:700;">${esc(o.receiverPhone)}</a>)</div>
      ${o.returnItem ? `<div class="text-sm" style="color:var(--orange);font-weight:700;">↩ ${tr('المرتجع:','Return:')} ${esc(o.returnItem)}</div>` : ''}
      ${renderProofStrip(o)}
      <div class="flex flex-wrap justify-between items-center gap-2 text-xs text-muted">
        <span>${o.lastLocation ? `📍 ${esc(o.lastLocation.at)}` : tr('لم يُسجَّل موقع بعد','No location recorded yet')}</span>
        <button class="btn btn-outline btn-sm" onclick="manualLocate('${esc(o.id)}')">📍 ${tr('تحديث موقعي','Update my location')}</button>
      </div>
      ${act}
    </div>`;
  }).join('')}</div>`;
}
async function uploadProof(id, stage, input) {
  if (!input.files?.[0]) return;
  try {
    const photo = await readImageAsDataUrl(input.files[0]);
    await api(`/api/orders/${encodeURIComponent(id)}/${stage}`, { method: 'POST', body: JSON.stringify({ photo }) });
    await refreshData();
    showToast(stage === 'pickup' ? tr('تم رفع صورة الاستلام!','Pickup verified!') : tr('تم التسليم وإضافة الربح للمحفظة!','Delivered & credited!'), 'success');
  } catch (err) { showToast(err.message, 'error'); }
}
async function uploadStagePhotos(id, stage, input) {
  const files = Array.from(input.files || []);
  if (!files.length) return;
  try {
    const photos = [];
    for (const f of files) photos.push(await readImageAsDataUrl(f));
    const endpoint = stage === 'pickup' ? 'pickup' : 'deliver';
    await api(`/api/orders/${encodeURIComponent(id)}/${endpoint}`, { method: 'POST', body: JSON.stringify({ photos }) });
    await sendOrderLocation(id, true);
    await refreshData();
    const n = photos.length;
    showToast(stage === 'pickup'
      ? tr(`تم رفع ${n} صورة استلام!`, `${n} pickup photo(s) uploaded!`)
      : tr(`تم التسليم بـ ${n} صورة وإضافة الربح للمحفظة!`, `Delivered with ${n} photo(s) & credited!`), 'success');
  } catch (err) { showToast(err.message, 'error'); }
}
async function addStagePhotos(id, stage, input) {
  const files = Array.from(input.files || []);
  if (!files.length) return;
  try {
    const photos = [];
    for (const f of files) photos.push(await readImageAsDataUrl(f));
    await api(`/api/orders/${encodeURIComponent(id)}/photos`, { method: 'POST', body: JSON.stringify({ stage, photos }) });
    await refreshData();
    showToast(tr(`تمت إضافة ${photos.length} صورة`, `${photos.length} photo(s) added`), 'success');
  } catch (err) { showToast(err.message, 'error'); }
}
async function markOnWay(id) {
  try { await api(`/api/orders/${encodeURIComponent(id)}/on-the-way`, { method: 'POST' }); await sendOrderLocation(id, true); await refreshData(); showToast(tr('في الطريق للمستلم','On the way'),'success'); }
  catch (err) { showToast(err.message,'error'); }
}

function renderCourierWallet(history) {
  return `<div class="dash-grid cols-2">
    <div class="card"><div class="card-header"><h3 class="card-title">${tr('ملخص المحفظة','Wallet Summary')}</h3></div>
      <div class="list-stack" style="gap:0.5rem;">
        <div class="pay-row"><span>${tr('الرصيد المتاح','Available')}</span><strong style="color:var(--lime);">${fmtMoney(currentUser.walletBalance)}</strong></div>
        <div class="pay-row"><span>${tr('إجمالي الأرباح','Total Earned')}</span><strong>${fmtMoney(currentUser.totalEarned)}</strong></div>
        <div class="pay-row"><span>${tr('العمولات المخصومة','Commission')}</span><strong style="color:var(--orange);">${fmtMoney(currentUser.totalCommissionPaid)}</strong></div>
        <div class="pay-row"><span>${tr('رحلات مكتملة','Completed')}</span><strong>${currentUser.completedCount||0}</strong></div>
      </div>
    </div>
    <div class="card"><div class="card-header"><h3 class="card-title">${tr('آخر المعاملات','Transactions')}</h3></div>
      ${!walletTx.length?`<div class="text-sm text-muted">${tr('لا توجد معاملات بعد','No transactions')}</div>`:`<div class="list-stack" style="gap:0.5rem;">${walletTx.map(tx=>`<div class="pay-row"><div><div class="fw-700 text-sm">${esc(tx.orderId)}</div><div class="text-xs text-muted">${esc(tx.date)} • ${tx.commissionPct}%</div></div><strong style="color:var(--lime);">+${fmtMoney(tx.courierNet)}</strong></div>`).join('')}</div>`}
    </div>
  </div>`;
}

// ---- Admin Dashboard ----
function renderAdminDashboard() {
  const clients = adminData.users.filter(u => u.role === 'client');
  const couriers = adminData.users.filter(u => u.role === 'courier');
  const pendC = couriers.filter(u => u.status === 'pending');
  const deliv = adminData.orders.filter(o => o.status === 'delivered');
  const active = adminData.orders.filter(o => !['delivered','cancelled','returned'].includes(o.status));
  const vol = deliv.reduce((a,b) => a + b.price, 0);
  const earn = adminData.transactions.reduce((a,b) => a + b.platformFee, 0);

  return `
    <div class="kpi-grid">
      <div class="kpi-card lime"><span class="kpi-label">${tr('أرباح المنصة (الرسوم)','Platform Earnings')}</span><span class="kpi-value">${fmtMoney(earn)}</span><span class="kpi-sub">${fmtMoney(settings?.pricing?.platformFlatFee ?? 8)} / ${tr('طلب','order')}</span></div>
      <div class="kpi-card teal"><span class="kpi-label">${tr('المبيعات المكتملة','Delivered Volume')}</span><span class="kpi-value">${fmtMoney(vol)}</span><span class="kpi-sub">${deliv.length} ${tr('شحنة','orders')}</span></div>
      <div class="kpi-card orange"><span class="kpi-label">${tr('مندوبون للمراجعة','Pending Couriers')}</span><span class="kpi-value">${pendC.length}</span><span class="kpi-sub">${tr('الإجمالي:','Total:')} ${couriers.length}</span></div>
      <div class="kpi-card"><span class="kpi-label">${tr('العملاء / النشطة','Clients / Active')}</span><span class="kpi-value">${clients.length} / ${active.length}</span><span class="kpi-sub">${tr('كل الشحنات:','Orders:')} ${adminData.orders.length}</span></div>
    </div>
    <div class="nav-tabs">
      <button class="nav-tab ${adminTab==='overview'?'active':''}" onclick="adminTab='overview';render();">📊 ${tr('نظرة عامة','Overview')}</button>
      <button class="nav-tab ${adminTab==='support'?'active':''}" onclick="adminTab='support';render();">💬 ${tr('الدعم','Support')} ${adminOpenTickets?`<span class="count-badge">${adminOpenTickets}</span>`:''}</button>
      <button class="nav-tab ${adminTab==='couriers'?'active':''}" onclick="adminTab='couriers';render();">🛵 ${tr('المندوبين والتوثيق','Couriers')} ${pendC.length?`<span class="count-badge">${pendC.length}</span>`:''}</button>
      <button class="nav-tab ${adminTab==='orders'?'active':''}" onclick="adminTab='orders';render();">📦 ${tr('كل الشحنات','Shipments')}</button>
      <button class="nav-tab ${adminTab==='clients'?'active':''}" onclick="adminTab='clients';render();">👥 ${tr('العملاء','Clients')}</button>
      <button class="nav-tab ${adminTab==='settings'?'active':''}" onclick="adminTab='settings';render();">⚙️ ${tr('المالية والإعدادات','Settings')}</button>
    </div>
    ${adminTab==='overview'?renderAdmOverview(pendC,active):adminTab==='couriers'?renderAdmCouriers(couriers):adminTab==='orders'?renderAdmOrders():adminTab==='clients'?renderAdmClients(clients):adminTab==='support'?renderAdmSupport():renderAdmSettings()}
  `;
}

function renderAdmOverview(pendC, active) {
  const types = Object.values(settings?.shipmentTypes || {});
  const maxTotal = Math.max(1, ...types.map(tp => adminData.orders.filter(o => o.type === tp.id && o.status !== 'cancelled').reduce((a,b) => a + b.price, 0)));
  return `
    ${adminOpenTickets ? `<div class="alert-banner alert-warning"><div><strong>💬 ${tr(`يوجد ${adminOpenTickets} تذكرة دعم مفتوحة!`, `${adminOpenTickets} open support ticket(s)!`)}</strong></div><button class="btn btn-warning btn-sm" onclick="adminTab='support';render();">${tr('عرض التذاكر','View tickets')}</button></div>` : ''}
    ${pendC.length ? `<div class="alert-banner alert-warning"><div><strong>🔔 ${tr(`يوجد ${pendC.length} مندوب بانتظار المراجعة!`, `${pendC.length} courier(s) awaiting approval!`)}</strong></div><button class="btn btn-warning btn-sm" onclick="adminTab='couriers';adminCourierFilter='pending';render();">${tr('مراجعة الآن','Review Now')}</button></div>` : ''}
    <div class="dash-grid cols-2">
      <div class="card"><div class="card-header"><h3 class="card-title">${tr('الإيرادات حسب نوع الشحنة','Revenue by Type')}</h3></div>
        ${types.map(tp => {
          const m = adminData.orders.filter(o => o.type === tp.id && o.status !== 'cancelled'), sum = m.reduce((a,b) => a + b.price, 0);
          return `<div class="bar-row"><div class="bar-meta"><span>${tp.icon} ${lang==='ar'?esc(tp.ar):esc(tp.en)} (${m.length})</span><span>${fmtMoney(sum)}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.round(sum/maxTotal*100)}%;background:${tp.color};"></div></div></div>`;
        }).join('')}
      </div>
      <div class="card"><div class="card-header"><h3 class="card-title">${tr('ملخص المالية','Finance Summary')}</h3><button class="btn btn-outline btn-sm" onclick="adminTab='settings';render();">${tr('تعديل','Edit')}</button></div>
        <div class="list-stack" style="gap:0.5rem;">
          <div class="pay-row"><span>${tr('رسوم تراسكو لكل طلب','Trasco fee per order')}</span><strong>${fmtMoney(settings?.pricing?.platformFlatFee ?? 8)}</strong></div>
          <div class="pay-row"><span>${tr('سعر الكيلومتر','Price per km')}</span><strong>${fmtMoney(settings?.pricing?.perKm ?? 7)}</strong></div>
          <div class="pay-row"><span>${tr('فودافون كاش','Vodafone Cash')}</span><span class="pay-num">${esc(settings?.vodafoneCash)}</span></div>
          <div class="pay-row"><span>${tr('الشحنات النشطة','Active')}</span><strong>${active.length}</strong></div>
        </div>
      </div>
    </div>`;
}

function renderAdmCouriers(couriers) {
  const list = adminCourierFilter === 'all' ? couriers : couriers.filter(c => c.status === adminCourierFilter);
  return `<div class="card">
    <div class="card-header"><h3 class="card-title">${tr('المندوبين والتوثيق','Couriers')}</h3>
      <div class="flex gap-1 flex-wrap">${['all','pending','approved','rejected'].map(f=>`<button class="btn btn-sm ${adminCourierFilter===f?'btn-primary':'btn-outline'}" onclick="adminCourierFilter='${f}';render();">${f==='all'?tr('الكل','All'):t(f)}</button>`).join('')}</div>
    </div>
    <div class="table-wrap"><table><thead><tr><th>${tr('المندوب','Courier')}</th><th>${tr('المركبة','Vehicle')}</th><th>${tr('المحفظة','Wallet')}</th><th>${tr('الحالة','Status')}</th><th>${tr('مراجعة','Action')}</th></tr></thead><tbody>
      ${list.map(c=>`<tr><td><div class="flex items-center gap-2">${c.docs?.selfie?`<img src="${esc(c.docs.selfie)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;"/>`:''}<div><div class="fw-700">${esc(c.name)}</div><div class="text-xs text-muted">${esc(c.phone)}</div></div></div></td><td>${esc(c.vehicleType)}<div class="text-xs text-muted">${esc(c.plateNumber)}</div></td><td class="fw-700" style="color:var(--lime);">${fmtMoney(c.walletBalance)}</td><td><span class="badge badge-${c.status}">${t(c.status)}</span></td><td><button class="btn btn-teal btn-sm" onclick="openCourierReviewModal('${esc(c.id)}')">🔍 ${tr('مراجعة الصور','Review')}</button></td></tr>`).join('')}
    </tbody></table></div>
  </div>`;
}

function openCourierReviewModal(cid) {
  const c = adminData.users.find(u => u.id === cid); if (!c) return;
  const keys = ['selfie','nationalId','drivingLicense','vehiclePhoto','vehicleLicense'];
  openModal({
    title: `${tr('مراجعة مستندات:','Review Docs:')} ${esc(c.name)}`,
    bodyHtml: `<div class="doc-grid">${keys.map(k=>`<div class="doc-card">${c.docs?.[k]?`<img src="${esc(c.docs[k])}" onclick="viewImageModal('${esc(c.docs[k])}','${esc(t('docs')[k])}')" />`:''}<div class="doc-card-foot"><span>${t('docs')[k]}</span></div></div>`).join('')}</div>
      <div class="form-group mt-3"><label class="form-label">${tr('سبب الرفض (إن وجد)','Rejection Reason')}</label><input id="rej-rsn" class="form-control" value="${esc(c.rejectionReason||'')}" /></div>`,
    footerHtml: `<button class="btn btn-outline" onclick="closeModal()">${tr('إغلاق','Close')}</button><button class="btn btn-danger" onclick="setCourierStatus('${esc(c.id)}','rejected')">✖ ${tr('رفض','Reject')}</button><button class="btn btn-success" onclick="setCourierStatus('${esc(c.id)}','approved')">✓ ${tr('موافقة وتفعيل','Approve')}</button>`
  });
}
async function setCourierStatus(cid, status) {
  try {
    const rejectionReason = document.getElementById('rej-rsn')?.value.trim() || '';
    await api(`/api/admin/couriers/${encodeURIComponent(cid)}/status`, { method: 'POST', body: JSON.stringify({ status, rejectionReason }) });
    closeModal(); await refreshData();
    showToast(status === 'approved' ? tr('تم اعتماد وتفعيل المندوب!','Courier approved!') : tr('تم رفض المندوب','Rejected'), status === 'approved' ? 'success' : 'warning');
  } catch (err) { showToast(err.message,'error'); }
}

function renderAdmOrders() {
  const q = adminOrderSearch.trim().toLowerCase();
  const list = adminData.orders.filter(o => (adminOrderFilter==='all'||o.status===adminOrderFilter) && (!q || `${o.id} ${o.receiverName} ${o.pickupGov} ${o.dropoffGov}`.toLowerCase().includes(q)));
  return `<div class="card">
    <div class="filter-row"><input class="form-control" style="max-width:260px;" placeholder="${tr('بحث...','Search...')}" value="${esc(adminOrderSearch)}" oninput="adminOrderSearch=this.value;render();" />
      <select class="form-control" style="max-width:180px;" onchange="adminOrderFilter=this.value;render();"><option value="all">${tr('كل الحالات','All')}</option>${['pending','accepted','picked_up','on_the_way','delivered','cancelled','failed','returned'].map(s=>`<option value="${s}" ${adminOrderFilter===s?'selected':''}>${t(s)}</option>`).join('')}</select>
    </div>
    <div class="table-wrap"><table><thead><tr><th>${tr('الكود','ID')}</th><th>${tr('المسار','Route')}</th><th>${tr('العميل / المندوب','Client / Courier')}</th><th>${tr('السعر / العمولة','Price / Fee')}</th><th>${tr('الحالة','Status')}</th><th>${tr('عرض','View')}</th></tr></thead><tbody>
      ${list.map(o=>`<tr><td class="fw-800" dir="ltr">${esc(o.id)}</td><td>${getTypeInfo(o.type).icon} ${esc(o.pickupGov)} → ${esc(o.dropoffGov)}</td><td class="text-xs">${esc(o.clientName)} / ${esc(o.courierName||'—')}</td><td><strong>${fmtMoney(o.price)}</strong><div class="text-xs" style="color:var(--lime);">${fmtMoney(o.commissionAmount)} (${o.commissionPct}%)</div></td><td><span class="badge badge-${o.status}">${t(o.status)}</span></td><td><button class="btn btn-outline btn-sm" onclick="openOrdModal('${esc(o.id)}')">${tr('عرض','View')}</button></td></tr>`).join('')}
    </tbody></table></div>
  </div>`;
}
function openOrdModal(oid) {
  const o = adminData.orders.find(x => x.id === oid); if (!o) return;
  const appC = adminData.users.filter(u => u.role === 'courier' && u.status === 'approved');
  openModal({
    title: `${tr('تفاصيل الشحنة','Order')} ${esc(o.id)}`,
    bodyHtml: `${renderTimeline(o.status)}<div class="route-box mt-3"><div>${esc(o.pickupGov)} — ${esc(o.pickupAddress)}</div><div>${esc(o.dropoffGov)} — ${esc(o.dropoffAddress)}</div></div>
      <div class="text-sm mt-2"><strong>${esc(o.receiverName)}</strong> (${esc(o.receiverPhone)}) • ${fmtMoney(o.price)} • ${t(o.paymentMethod)} ${o.transferRef?`(${esc(o.transferRef)})`:''}</div>
      <div class="mt-2">${renderProofStrip(o)||`<div class="text-xs text-muted">${tr('لا توجد صور إثبات بعد.','No proofs yet.')}</div>`}</div>
      <div class="form-grid cols-2 mt-3">
        <div class="form-group"><label class="form-label">${tr('تعيين مندوب','Assign Courier')}</label><select id="ao-c" class="form-control"><option value="">—</option>${appC.map(c=>`<option value="${esc(c.id)}" ${o.courierId===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="form-group"><label class="form-label">${tr('الحالة','Status')}</label><select id="ao-s" class="form-control">${['pending','accepted','picked_up','on_the_way','delivered','cancelled','failed','returned'].map(s=>`<option value="${s}" ${o.status===s?'selected':''}>${t(s)}</option>`).join('')}</select></div>
      </div>
      <div class="form-grid cols-2 mt-3">
        <div class="form-group"><label class="form-label">${tr('المرتجع المطلوب من العميل','Item to collect back')}</label><input id="ao-r" class="form-control" value="${esc(o.returnItem||'')}" placeholder="${tr('سيبه فاضي لو مفيش','leave empty if none')}" /></div>
        <div class="form-group"><label class="form-label">${tr('سبب التعذر','Failure reason')}</label><input class="form-control" value="${esc(o.failReason||'')}" disabled /></div>
        <div class="form-group"><label class="form-label">${tr('مكان التسليم المسجل (عنوان الشحنة)','Recorded delivery place (the shipment address)')}</label><input class="form-control" value="${esc(o.deliveryAddress||o.dropoffAddress||'')}" disabled /></div>
      </div>`,
    footerHtml: `<button class="btn btn-outline" onclick="closeModal()">${tr('إغلاق','Close')}</button><button class="btn btn-primary" onclick="saveAdmOrd('${esc(o.id)}')">${tr('حفظ','Save')}</button>`
  });
}
async function saveAdmOrd(oid) {
  try {
    await api(`/api/admin/orders/${encodeURIComponent(oid)}`, { method: 'PUT', body: JSON.stringify({ courierId: document.getElementById('ao-c').value || null, status: document.getElementById('ao-s').value, returnItem: document.getElementById('ao-r')?.value || '' }) });
    closeModal(); await refreshData(); showToast(tr('تم تحديث الطلب','Updated'),'success');
  } catch (err) { showToast(err.message,'error'); }
}

function renderAdmClients(clients) {
  return `<div class="card"><div class="card-header"><h3 class="card-title">${tr('العملاء المسجلون','Clients')} (${clients.length})</h3></div>
    <div class="table-wrap"><table><thead><tr><th>${tr('الاسم','Name')}</th><th>${tr('الهاتف','Phone')}</th><th>${tr('المدينة','City')}</th><th>${tr('الطلبات','Orders')}</th></tr></thead><tbody>
      ${clients.map(c=>`<tr><td class="fw-700">${esc(c.name)}</td><td>${esc(c.phone)}</td><td>${esc(c.city)}</td><td>${adminData.orders.filter(o=>o.clientId===c.id).length}</td></tr>`).join('')}
    </tbody></table></div>
  </div>`;
}

function renderAdmSettings() {
  const s = settings;
  const pr = s.pricing || {};
  return `<div class="dash-grid cols-2">
    <div class="card"><div class="card-header"><h3 class="card-title">💰 ${tr('حسابات التحويل','Payout Accounts')}</h3></div>
      <form onsubmit="saveFinance(event)" class="form-grid">
        <div class="form-group"><label class="form-label">${tr('رقم فودافون كاش / المحفظة','Vodafone Cash')}</label><input id="set-vf" class="form-control" dir="ltr" value="${esc(s.vodafoneCash)}" required /></div>
        <div class="form-group"><label class="form-label">${tr('اسم صاحب الحساب','Account Holder')}</label><input id="set-holder" class="form-control" value="${esc(s.walletHolder)}" required /></div>
        <button type="submit" class="btn btn-success w-full">${tr('حفظ على الخادم','Save to Server')}</button>
      </form>
      <form onsubmit="changeAdminPass(event)" class="form-grid mt-4" style="border-top:1px solid var(--border);padding-top:0.85rem;">
        <div class="form-group"><label class="form-label">🔒 ${tr('تغيير كلمة مرور الأدمن','Change Admin Password')}</label><input id="new-admin-pw" type="password" minlength="6" class="form-control" placeholder="${tr('6 أحرف على الأقل','Min 6 chars')}" required /></div>
        <button type="submit" class="btn btn-primary w-full">${tr('تحديث كلمة المرور','Update Password')}</button>
      </form>
    </div>

    <div class="card"><div class="card-header"><h3 class="card-title">🎨 ${tr('شعار الشركة','Company Logo')}</h3></div>
      <div class="logo-editor-box mb-3">
        <img src="${esc(s.logoUrl||'/assets/logo.jpg')}" />
        <div><div class="fw-700 text-sm mb-2">${tr('شعار Trasco Express','Company Logo')}</div><div class="flex gap-2 flex-wrap"><label class="btn btn-primary btn-sm" style="cursor:pointer;">📤 ${tr('رفع شعار','Upload')}<input type="file" accept="image/*" class="hidden" onchange="uploadLogo(this)" /></label><button type="button" class="btn btn-outline btn-sm" onclick="resetLogo()">${tr('استعادة','Reset')}</button></div></div>
      </div>
      <div class="text-xs text-muted">${tr('الأسعار كلها في بطاقة «تسعير المسافة» بالجوار.','All fares live in the distance pricing card next to this one.')}</div>
      <div class="text-xs text-muted" style="border-top:1px solid var(--border);margin-top:0.75rem;padding-top:0.75rem;line-height:1.7;">
        <div class="fw-700 mb-1">${tr('معلومات النظام (تظهر للإدارة فقط)','System info (admin only)')}</div>
        ${tr('النسخة الحقيقية الكاملة متصلة بخادم وقاعدة بيانات SQLite مشتركة — كل طلب ومندوب وصورة محفوظة على الخادم وتظهر لكل المستخدمين مباشرة.','Real full-stack edition powered by a live server & shared SQLite database — orders, wallets, approvals, and photos sync across all users.')}
      </div>
    </div>

    <div class="card" style="grid-column:1/-1;">
      <div class="card-header"><h3 class="card-title">💵 ${tr('تسعير المسافة','Distance Pricing')}</h3><span class="badge badge-approved">${tr('يُطبَّق على الطلبات الجديدة فقط','New orders only')}</span></div>
      <form onsubmit="savePricing(event)" class="form-grid cols-2">
        <div class="form-group"><label class="form-label">${tr('الأجرة الأساسية (ج.م)','Base fare (EGP)')}</label><input id="pr-base" type="number" min="0" step="0.5" class="form-control" value="${pr.baseFare}" required /></div>
        <div class="form-group"><label class="form-label">${tr('سعر الكيلومتر (ج.م)','Price per km (EGP)')}</label><input id="pr-km" type="number" min="0" step="0.25" class="form-control" value="${pr.perKm}" required /></div>
        <div class="form-group"><label class="form-label">${tr('سعر الدقيقة (ج.م)','Price per minute (EGP)')}</label><input id="pr-min" type="number" min="0" step="0.25" class="form-control" value="${pr.perMin}" required /></div>
        <div class="form-group"><label class="form-label">${tr('الحد الأدنى للأجرة (ج.م)','Minimum fare (EGP)')}</label><input id="pr-minfare" type="number" min="0" step="0.5" class="form-control" value="${pr.minFare}" required /></div>
        <div class="form-group"><label class="form-label">${tr('حد الوزن الثقيل (كجم)','Heavy weight threshold (kg)')}</label><input id="pr-heavykg" type="number" min="0" step="0.5" class="form-control" value="${pr.heavyThresholdKg}" required /></div>
        <div class="form-group"><label class="form-label">${tr('رسوم الوزن الثقيل (ج.م لكل كجم فوق الحد)','Heavy surcharge (EGP per kg above the threshold)')}</label><input id="pr-heavy" type="number" min="0" step="0.25" class="form-control" value="${pr.heavyPerKg}" required /></div>
        <div class="form-group"><label class="form-label">${tr('رسوم تراسكو لكل طلب (ج.م)','Trasco fee per order (EGP)')}</label><input id="pr-fee" type="number" min="0" step="0.5" class="form-control" value="${pr.platformFlatFee}" required /></div>
        <div class="form-group"><label class="form-label">${tr('معامل تصحيح وقت الطريق','Drive-time factor')}</label><input id="pr-durfactor" type="number" min="0.5" max="5" step="0.05" class="form-control" value="${pr.durationFactor ?? 1}" required /></div>
        <div class="form-group"><label class="form-label">${tr('معامل تقدير المسافة عند تعذر الطريق','Road factor (fallback)')}</label><input id="pr-roadfactor" type="number" min="1" max="3" step="0.05" class="form-control" value="${pr.roadFactor}" required /></div>
        <div class="form-group" style="grid-column:1/-1;"><label class="form-label">${tr('خدمة حساب المسارات (OSRM)','Routing service URL (OSRM)')}</label><input id="pr-route-url" class="form-control" dir="ltr" value="${esc(pr.routingUrl||'')}" /></div>
        <div class="text-xs text-muted" style="grid-column:1/-1;">${tr('السعر = الأساسية + (كم × سعر الكيلومتر) + (دقائق × سعر الدقيقة)، ولا يقل عن الحد الأدنى، ثم تُضاف رسوم الوزن الثقيل عن كل كجم فوق الحد. التغيير لا يمس أي طلب سابق.','Fare = base + (km × per km) + (minutes × per minute), never below the minimum, then the heavy surcharge is added. Changes never affect existing orders.')}</div>
        <button type="submit" class="btn btn-teal w-full" style="grid-column:1/-1;">${tr('حفظ التسعير','Save Pricing')}</button>
      </form>
    </div>
  </div>`;
}
async function saveFinance(e) {
  e.preventDefault();
  try {
    await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ vodafoneCash: document.getElementById('set-vf').value.trim(), walletHolder: document.getElementById('set-holder').value.trim() }) });
    await refreshData(); showToast(tr('تم حفظ الإعدادات على الخادم!','Saved to server!'),'success');
  } catch (err) { showToast(err.message,'error'); }
}
async function savePricing(e) {
  e.preventDefault();
  const num = id => Number(document.getElementById(id).value) || 0;
  const pricing = {
    baseFare: num('pr-base'),
    perKm: num('pr-km'),
    perMin: num('pr-min'),
    minFare: num('pr-minfare'),
    heavyThresholdKg: num('pr-heavykg'),
    heavyPerKg: num('pr-heavy'),
    platformFlatFee: num('pr-fee'),
    durationFactor: num('pr-durfactor') || 1,
    roadFactor: num('pr-roadfactor') || 1.35,
    routingUrl: document.getElementById('pr-route-url').value.trim()
  };
  try {
    await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ pricing }) });
    await refreshData();
    showToast(tr('تم حفظ التسعير — الطلبات الجديدة فقط','Pricing saved — applies to new orders only'),'success');
  } catch (err) { showToast(err.message,'error'); }
}
async function saveRatesLegacyRemoved() {}
async function uploadLogo(input) {
  if (!input.files?.[0]) return;
  try { const logo = await readImageAsDataUrl(input.files[0], 300, 0.85); await api('/api/admin/logo', { method: 'POST', body: JSON.stringify({ logo }) }); await refreshData(); showToast(tr('تم تغيير الشعار!','Logo updated!'),'success'); }
  catch (err) { showToast(err.message,'error'); }
}
async function resetLogo() {
  try { await api('/api/admin/logo', { method: 'POST', body: JSON.stringify({ reset: true }) }); await refreshData(); showToast(tr('تمت استعادة الشعار','Logo reset')); }
  catch (err) { showToast(err.message,'error'); }
}
async function changeAdminPass(e) {
  e.preventDefault();
  try { await api('/api/admin/password', { method: 'POST', body: JSON.stringify({ newPassword: document.getElementById('new-admin-pw').value }) }); document.getElementById('new-admin-pw').value = ''; showToast(tr('تم تغيير كلمة مرور الإدارة بنجاح!','Admin password updated!'),'success'); }
  catch (err) { showToast(err.message,'error'); }
}

// ---- Shipment location map (Leaflet + OpenStreetMap tiles, no API key) ----
let clientMaps = {};
function mountClientMaps() {
  if (typeof L === 'undefined' || !currentUser || currentUser.role !== 'client') return;
  const seen = {};
  for (const o of orders) {
    const box = document.getElementById('map-' + o.id);
    const loc = o.lastLocation;
    if (!box || !loc) continue;
    seen[o.id] = true;
    const prev = clientMaps[o.id];
    let center = [loc.lat, loc.lng], zoom = 15;
    if (prev) {
      try { const c = prev.map.getCenter(); center = [c.lat, c.lng]; zoom = prev.map.getZoom(); } catch (e) {}
      try { prev.map.remove(); } catch (e) {}
    }
    try {
      const map = L.map(box, { scrollWheelZoom: false }).setView(center, zoom);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      const marker = L.marker([loc.lat, loc.lng]).addTo(map);
      marker.bindPopup(tr('آخر موقع للمندوب', 'Courier last location') + (loc.at ? ' — ' + loc.at : ''));
      clientMaps[o.id] = { map, marker };
      setTimeout(() => { try { map.invalidateSize(); } catch (e) {} }, 150);
    } catch (e) {}
  }
  for (const key of Object.keys(clientMaps)) {
    if (!seen[key]) { try { clientMaps[key].map.remove(); } catch (e) {} delete clientMaps[key]; }
  }
}

function render() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  renderHeader();
  const m = document.getElementById('app-main');
  if (currentScreen === 'login') m.innerHTML = renderLoginScreen();
  else if (currentScreen === 'register-client') m.innerHTML = renderRegisterClientScreen();
  else if (currentScreen === 'register-courier') m.innerHTML = renderRegisterCourierScreen();
  else if (currentScreen === 'client') m.innerHTML = renderClientDashboard();
  else if (currentScreen === 'courier') m.innerHTML = renderCourierDashboard();
  else if (currentScreen === 'admin') m.innerHTML = renderAdminDashboard();
  if (currentScreen === 'client' && clientTab === 'new') {
    mountOrderPicker();
    renderPinStatus();
    updatePinButtons();
    renderQuote(lastQuote);
  }
  if (currentScreen === 'client') mountClientMaps();
  mountSupportWidget();
}

// Boot
(async function init() {
  try {
    const cfg = await api('/api/public/config');
    settings = cfg.settings;
    if (authToken) {
      const me = await api('/api/auth/me');
      currentUser = me.user; settings = me.settings;
      currentScreen = currentUser.role;
      startSync();
      await refreshData();
      return;
    }
  } catch (e) {}
  render();
})();

// ---- Support chat widget ----
let supportOpen = false;
let supportBusy = false;
let supportLoaded = false;
let supportMsgs = [];
let supportEnabled = true;
let supportRenderedLang = '';

function mountSupportWidget() {
  const host = document.getElementById('support-widget');
  if (!currentUser || currentUser.role === 'admin') { if (host) host.remove(); return; }
  if (!host) {
    const div = document.createElement('div');
    div.id = 'support-widget';
    document.body.appendChild(div);
    renderSupportWidget();
  } else if (supportRenderedLang && supportRenderedLang !== lang) {
    renderSupportWidget();
  }
  if (!supportLoaded) { supportLoaded = true; loadSupportHistory(); }
}

function renderSupportWidget() {
  const host = document.getElementById('support-widget');
  if (!host) return;
  supportRenderedLang = lang;
  const rows = supportMsgs.map(m => `<div class="sup-row ${m.role === 'user' ? 'me' : 'bot'}"><div class="sup-bubble">${esc(m.content).replace(/\n/g, '<br>')}</div></div>`).join('');
  host.innerHTML = `
    ${supportOpen ? `
      <div class="sup-panel">
        <div class="sup-head"><span style="display:inline-flex;align-items:center;gap:6px;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-4.2-1L3 20l1.2-4.3A8.4 8.4 0 0 1 3 11.5a8.4 8.4 0 0 1 9-8.4 8.4 8.4 0 0 1 9 8.4z"/></svg> ${tr('الدعم','Support')}</span><button class="sup-x" type="button" onclick="closeSupport()">✕</button></div>
        <div class="sup-body" id="sup-body">${rows || `<div class="sup-row bot"><div class="sup-bubble">${tr('أهلاً! اسألني عن شحنتك أو عن تركيب التطبيق أو التسجيل كمندوب.','Hi! Ask me about your shipment, the app, or courier signup.')}</div></div>`}</div>
        <form class="sup-form" onsubmit="sendSupport(event)">
          <input id="sup-input" class="form-control" placeholder="${tr('اكتب رسالتك...','Type your message...')}" maxlength="800" autocomplete="off" />
          <button class="btn btn-primary btn-sm" type="submit" ${supportBusy ? 'disabled' : ''}>${supportBusy ? '…' : tr('إرسال','Send')}</button>
        </form>
        <button class="sup-ticket" type="button" onclick="escalateSupport()">${tr('محتاج أكلم حد من الفريق','Talk to a human')}</button>
      </div>` : ''}
    <button class="sup-fab" type="button" onclick="toggleSupport()" aria-label="${tr('الدعم','Support')}"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-4.2-1L3 20l1.2-4.3A8.4 8.4 0 0 1 3 11.5a8.4 8.4 0 0 1 9-8.4 8.4 8.4 0 0 1 9 8.4z"/></svg></button>
  `;
  const body = document.getElementById('sup-body');
  if (body) body.scrollTop = body.scrollHeight;
}

function toggleSupport() {
  supportOpen = !supportOpen;
  renderSupportWidget();
  if (supportOpen) {
    const input = document.getElementById('sup-input');
    if (input) input.focus();
  }
}

function closeSupport() {
  supportOpen = false;
  renderSupportWidget();
}

async function loadSupportHistory() {
  try {
    const data = await api('/api/support/history');
    supportEnabled = data.enabled !== false;
    supportMsgs = (data.messages || []).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));
    renderSupportWidget();
  } catch (err) { /* keep the widget quiet if history cannot load */ }
}

async function sendSupport(e) {
  if (e) e.preventDefault();
  const input = document.getElementById('sup-input');
  const text = (input && input.value || '').trim();
  if (!text || supportBusy) return;
  supportMsgs.push({ role: 'user', content: text });
  supportBusy = true;
  renderSupportWidget();
  try {
    const data = await api('/api/support/chat', { method: 'POST', body: JSON.stringify({ message: text }) });
    supportMsgs.push({ role: 'assistant', content: data.reply });
  } catch (err) {
    supportMsgs.push({ role: 'assistant', content: err.message || tr('حصل خطأ، جرّب تاني.','Something went wrong, try again.') });
  }
  supportBusy = false;
  renderSupportWidget();
  const box = document.getElementById('sup-body');
  if (box) box.scrollTop = box.scrollHeight;
}

async function escalateSupport() {
  if (supportBusy) return;
  const lastUser = [...supportMsgs].reverse().find(m => m.role === 'user');
  supportBusy = true;
  renderSupportWidget();
  try {
    const data = await api('/api/support/ticket', {
      method: 'POST',
      body: JSON.stringify({ category: 'other', summary: lastUser ? lastUser.content : 'طلب تواصل من العميل' })
    });
    supportMsgs.push({ role: 'assistant', content: tr(`تمام، فتحت تذكرة رقم ${data.ticket.id}. حد من الفريق هيكلمك في أقرب وقت.`, `Done, ticket ${data.ticket.id} is open. Someone from the team will contact you shortly.`) });
  } catch (err) {
    supportMsgs.push({ role: 'assistant', content: err.message || tr('مش قادر أفتح تذكرة دلوقتي.','Could not open a ticket right now.') });
  }
  supportBusy = false;
  renderSupportWidget();
}

function renderAdmSupport() {
  if (!adminTickets.length) {
    return `<div class="card"><div class="card-header"><h3 class="card-title">💬 ${tr('تذاكر الدعم','Support tickets')}</h3></div>
      <p class="text-muted" style="padding:0.5rem 0;">${tr('مفيش تذاكر مفتوحة دلوقتي.','No open tickets right now.')}</p></div>`;
  }
  return `<div class="card"><div class="card-header"><h3 class="card-title">💬 ${tr('تذاكر الدعم المفتوحة','Open support tickets')}</h3><span class="text-muted">${adminTickets.length}</span></div>
    <div class="ticket-list">${adminTickets.map(t => `
      <div class="ticket-card">
        <div class="ticket-top">
          <strong>${esc(t.user_name || '—')}</strong>
          ${t.user_phone ? `<a class="ticket-phone" href="tel:${esc(t.user_phone)}" dir="ltr">${esc(t.user_phone)}</a>` : ''}
          ${t.order_id ? `<span class="ticket-badge">${esc(t.order_id)}</span>` : ''}
          <span class="ticket-badge ticket-cat">${esc(t.category || 'other')}</span>
        </div>
        <div class="ticket-msg">${esc(t.summary || '')}</div>
        <div class="ticket-foot">
          <span class="text-xs text-muted">${esc(String(t.created_at || '').replace('T', ' ').slice(0, 16))}</span>
          <button class="btn btn-outline btn-sm" onclick="closeTicket('${esc(t.id)}')">${tr('إغلاق التذكرة','Close ticket')}</button>
        </div>
      </div>`).join('')}</div></div>`;
}

async function closeTicket(id) {
  try {
    await api(`/api/admin/tickets/${encodeURIComponent(id)}/close`, { method: 'POST' });
    showToast(tr('تم إغلاق التذكرة','Ticket closed'), 'success');
    await refreshData(true);
  } catch (err) { showToast(err.message, 'error'); }
}
