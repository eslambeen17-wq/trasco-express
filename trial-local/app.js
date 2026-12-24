// Trasco Express — تراسكو إكسبريس
// Complete Interactive Application Logic (Client, Courier, Admin)

let state = loadState();
let currentUser = null;
let currentScreen = 'login'; // login | register-client | register-courier | client | courier | admin
let clientTab = 'new';       // new | orders | payments
let courierTab = 'available';// available | active | wallet
let adminTab = 'overview';   // overview | couriers | orders | clients | settings
let adminCourierFilter = 'all';
let adminOrderFilter = 'all';
let adminOrderSearch = '';

// Temporary form state for uploads
let regDocs = {
  selfie: null,
  nationalId: null,
  drivingLicense: null,
  vehiclePhoto: null,
  vehicleLicense: null
};
let newOrderType = 'city_light';
let newOrderPayMethod = 'vodafone_cash';
let showRejectedTrips = false;

// ---- Translation Helper ----
const T = {
  ar: {
    brand: 'تراسكو إكسبريس',
    brandSub: 'Trasco Express • توصيل وشحن',
    trial: 'نسخة تجريبية',
    logout: 'خروج',
    langBtn: 'EN',
    currency: 'ج.م',
    login: 'تسجيل الدخول',
    regClient: 'تسجيل عميل',
    regCourier: 'تسجيل مندوب',
    pending: 'قيد الانتظار',
    accepted: 'تم القبول',
    picked_up: 'تم الاستلام',
    on_the_way: 'في الطريق',
    delivered: 'تم التسليم',
    cancelled: 'ملغي',
    approved: 'معتمد',
    rejected: 'مرفوض',
    cash: 'الدفع عند الاستلام',
    vodafone_cash: 'فودافون كاش / محفظة',
    instapay: 'إنستاباي (InstaPay)',
    stepLabels: ['انتظار', 'قبول', 'استلام', 'في الطريق', 'تسليم'],
    docLabels: {
      selfie: 'صورة سيلفي للوجه',
      nationalId: 'صورة البطاقة الشخصية',
      drivingLicense: 'صورة رخصة القيادة',
      vehiclePhoto: 'صورة الموتوسيكل / العربية',
      vehicleLicense: 'صورة رخصة المركبة'
    }
  },
  en: {
    brand: 'Trasco Express',
    brandSub: 'تراسكو إكسبريس • Delivery & Shipping',
    trial: 'Trial Version',
    logout: 'Logout',
    langBtn: 'عربي',
    currency: 'EGP',
    login: 'Login',
    regClient: 'Register Client',
    regCourier: 'Register Courier',
    pending: 'Pending',
    accepted: 'Accepted',
    picked_up: 'Picked Up',
    on_the_way: 'On The Way',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    approved: 'Approved',
    rejected: 'Rejected',
    cash: 'Cash on Delivery',
    vodafone_cash: 'Vodafone Cash / Wallet',
    instapay: 'InstaPay',
    stepLabels: ['Pending', 'Accepted', 'Picked Up', 'On Way', 'Delivered'],
    docLabels: {
      selfie: 'Selfie Face Photo',
      nationalId: 'National ID Card',
      drivingLicense: 'Driving License',
      vehiclePhoto: 'Vehicle Photo',
      vehicleLicense: 'Vehicle License'
    }
  }
};

function t(key) {
  return (T[state.lang] && T[state.lang][key]) || T.ar[key] || key;
}

function tr(ar, en) {
  return state.lang === 'ar' ? ar : en;
}

function fmtMoney(n) {
  const num = Number(n || 0);
  const rounded = Number.isInteger(num) ? num : num.toFixed(2);
  return `${rounded} ${t('currency')}`;
}

function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nowStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getUserById(id) {
  return state.users.find(u => u.id === id) || null;
}

function getTypeInfo(typeId) {
  return state.settings.shipmentTypes[typeId] || DEFAULT_SHIPMENT_TYPES.city_light;
}

function typeLabel(typeId) {
  const info = getTypeInfo(typeId);
  return state.lang === 'ar' ? info.ar : info.en;
}

function showToast(msg, kind = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast(tr('تم النسخ: ', 'Copied: ') + text, 'success');
    }).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const inp = document.createElement('input');
  inp.value = text;
  document.body.appendChild(inp);
  inp.select();
  document.execCommand('copy');
  inp.remove();
  showToast(tr('تم النسخ: ', 'Copied: ') + text, 'success');
}

// Compress uploaded images cleanly so localStorage can store them safely
function readImageAsDataUrl(file, maxDim = 800, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No file'));
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(ev.target.result);
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function applyDirection() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
}

function persist() {
  saveState(state);
}

// ---- Modals ----
function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
}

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
    </div>
  `;
}

function viewImageModal(src, label) {
  openModal({
    title: esc(label),
    bodyHtml: `<div style="text-align:center;">
      <img src="${esc(src)}" alt="${esc(label)}" style="max-height:68vh;margin:0 auto;border-radius:12px;border:1px solid var(--border);" />
    </div>`,
    footerHtml: `<button class="btn btn-primary" onclick="closeModal()">${tr('إغلاق', 'Close')}</button>`
  });
}

// ---- Header ----
function renderHeader() {
  const hdr = document.getElementById('app-header');
  const logoSrc = state.settings.logoDataUrl || DEMO_ASSETS.logo;
  let roleChip = '';
  if (currentUser) {
    const rName = currentUser.role === 'admin'
      ? tr('الإدارة', 'Admin')
      : currentUser.role === 'courier'
        ? tr('مندوب', 'Courier')
        : tr('عميل', 'Client');
    roleChip = `<span class="trial-pill" style="background:rgba(42,156,180,0.25);color:#b9f2ff;border-color:rgba(42,156,180,0.45);">${esc(rName)}</span>`;
  }
  hdr.innerHTML = `
    <div class="app-header-inner">
      <div class="brand" style="cursor:pointer;" onclick="${currentUser ? '' : `goScreen('login')`}">
        <img src="${esc(logoSrc)}" alt="Trasco Express" class="brand-logo" />
        <div>
          <div class="brand-title">${t('brand')}</div>
          <div class="brand-sub">${t('brandSub')}</div>
        </div>
      </div>
      <div class="header-actions">
        <span class="trial-pill">${t('trial')}</span>
        ${roleChip}
        <button class="hdr-btn" id="btn-toggle-lang" onclick="toggleLang()">${t('langBtn')}</button>
        ${currentUser ? `<button class="hdr-btn hdr-btn-danger" id="btn-logout" onclick="logout()">${t('logout')}</button>` : ''}
      </div>
    </div>
  `;
}

function toggleLang() {
  state.lang = state.lang === 'ar' ? 'en' : 'ar';
  applyDirection();
  persist();
  render();
}

function goScreen(screen) {
  currentScreen = screen;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function logout() {
  currentUser = null;
  goScreen('login');
  showToast(tr('تم تسجيل الخروج بنجاح', 'Logged out successfully'));
}

// ---- Main Render Router ----
function render() {
  applyDirection();
  renderHeader();
  const main = document.getElementById('app-main');
  if (currentScreen === 'login') main.innerHTML = renderLoginScreen();
  else if (currentScreen === 'register-client') main.innerHTML = renderRegisterClientScreen();
  else if (currentScreen === 'register-courier') main.innerHTML = renderRegisterCourierScreen();
  else if (currentScreen === 'client') main.innerHTML = renderClientDashboard();
  else if (currentScreen === 'courier') main.innerHTML = renderCourierDashboard();
  else if (currentScreen === 'admin') main.innerHTML = renderAdminDashboard();
  bindDynamicInputs();
}

function renderAuthTabs(active) {
  return `
    <div class="auth-tabs">
      <button type="button" class="auth-tab ${active === 'login' ? 'active' : ''}" onclick="goScreen('login')">${t('login')}</button>
      <button type="button" class="auth-tab ${active === 'register-client' ? 'active' : ''}" onclick="goScreen('register-client')">${t('regClient')}</button>
      <button type="button" class="auth-tab ${active === 'register-courier' ? 'active' : ''}" onclick="goScreen('register-courier')">${t('regCourier')}</button>
    </div>
  `;
}

// ---- Screen 1: Login ----
function renderLoginScreen() {
  const logoSrc = state.settings.logoDataUrl || DEMO_ASSETS.logo;
  return `
    <div class="auth-shell">
      <section class="auth-hero">
        <div class="auth-logo-wrap">
          <img src="${esc(logoSrc)}" alt="Trasco Express Logo" class="auth-logo" />
          <div>
            <h1>${t('brand')}</h1>
            <div class="text-sm" style="color:#8cd7e8;font-weight:700;">Trasco Express Logistics</div>
          </div>
        </div>
        <p>${tr(
          'منصة توصيل وشحن متكاملة تربط العميل والمندوب والإدارة في نظام واحد سريع، آمن، وواضح الحسابات.',
          'Complete delivery & shipping platform connecting Clients, Couriers, and Admin in one fast, transparent system.'
        )}</p>
        <ul class="feature-list">
          <li><span class="feature-dot" style="background:#2a9cb4;"></span>${tr('4 أنواع شحن: خفيفة، خارج المدينة، دليفري عربية، شحن محافظات', '4 shipment types: Light City, Outside, Car Delivery, Inter-Governorate')}</li>
          <li><span class="feature-dot" style="background:#76b536;"></span>${tr('توثيق كامل للمندوبين بالصور ومراجعة الإدارة قبل العمل', 'Full courier photo verification reviewed by Admin before working')}</li>
          <li><span class="feature-dot" style="background:#df7a38;"></span>${tr('إثبات استلام وتسليم بالصور لكل شحنة خطوة بخطوة', 'Mandatory pickup & delivery photo proofs for every order')}</li>
          <li><span class="feature-dot" style="background:#f5c542;"></span>${tr(`نظام عمولة مرن (${state.settings.commissionPct}%) + فودافون كاش وإنستاباي`, `Flexible commission (${state.settings.commissionPct}%) + Vodafone Cash & InstaPay`)}</li>
        </ul>
      </section>

      <section class="auth-card">
        ${renderAuthTabs('login')}
        <h2 class="card-title mb-3">${tr('تسجيل الدخول إلى حسابك', 'Sign in to your account')}</h2>
        <form onsubmit="handleLogin(event)" class="form-grid">
          <div class="form-group">
            <label class="form-label">${tr('رقم الموبايل أو البريد الإلكتروني', 'Phone or Email')}</label>
            <input id="login-id" class="form-control" required placeholder="01000000001 / sara@demo.eg" value="" />
          </div>
          <div class="form-group">
            <label class="form-label">${tr('كلمة المرور', 'Password')}</label>
            <input id="login-pass" type="password" class="form-control" required placeholder="••••••" value="" />
          </div>
          <button type="submit" id="btn-login-submit" class="btn btn-primary w-full">${t('login')}</button>
        </form>

        <div class="demo-box">
          <div class="text-xs fw-700 text-muted">${tr('دخول تجريبي سريع بضغطة واحدة (كلمة المرور: 123):', 'Quick one-tap Demo Login (password: 123):')}</div>
          <div class="demo-grid">
            <button type="button" class="demo-btn" id="demo-admin" onclick="quickLogin('admin-1')">
              <strong>👑 ${tr('الإدارة (Admin)', 'Admin Supervisor')}</strong>
              <span>admin@trasco.eg</span>
            </button>
            <button type="button" class="demo-btn" id="demo-client" onclick="quickLogin('client-1')">
              <strong>📦 ${tr('عميل (سارة)', 'Client (Sara)')}</strong>
              <span>sara@demo.eg</span>
            </button>
            <button type="button" class="demo-btn" id="demo-courier-ok" onclick="quickLogin('courier-1')">
              <strong>🛵 ${tr('مندوب معتمد (محمد)', 'Approved Courier')}</strong>
              <span>mohamed@demo.eg</span>
            </button>
            <button type="button" class="demo-btn" id="demo-courier-pend" onclick="quickLogin('courier-2')">
              <strong>⏳ ${tr('مندوب قيد المراجعة', 'Pending Courier')}</strong>
              <span>karim@demo.eg</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  `;
}

function quickLogin(userId) {
  const u = getUserById(userId);
  if (!u) return;
  currentUser = u;
  goScreen(u.role);
  showToast(tr('أهلاً بك يا ', 'Welcome, ') + u.name, 'success');
}

function handleLogin(e) {
  e.preventDefault();
  const id = document.getElementById('login-id').value.trim().toLowerCase();
  const pass = document.getElementById('login-pass').value;
  const user = state.users.find(u =>
    (u.phone.toLowerCase() === id || (u.email || '').toLowerCase() === id) && u.password === pass
  );
  if (!user) {
    showToast(tr('بيانات الدخول غير صحيحة. جرّب الدخول التجريبي السريع.', 'Invalid credentials. Try the quick demo buttons.'), 'error');
    return;
  }
  currentUser = user;
  goScreen(user.role);
  showToast(tr('تم تسجيل الدخول بنجاح', 'Signed in successfully'), 'success');
}

// ---- Screen 2: Register as Client ----
function renderRegisterClientScreen() {
  return `
    <div class="auth-card wide">
      ${renderAuthTabs('register-client')}
      <h2 class="card-title mb-2">${tr('إنشاء حساب عميل جديد', 'Create New Client Account')}</h2>
      <p class="text-sm text-muted mb-4">${tr('سجّل الآن وابدأ في طلب شحناتك وتتبعها بالصور لحظة بلحظة.', 'Register now to create shipment orders and track photo proofs.')}</p>
      <form onsubmit="handleRegisterClient(event)" class="form-grid cols-2">
        <div class="form-group">
          <label class="form-label">${tr('الاسم الكامل *', 'Full Name *')}</label>
          <input id="rc-name" class="form-control" required placeholder="${tr('مثال: عمر حسن', 'e.g. Omar Hassan')}" />
        </div>
        <div class="form-group">
          <label class="form-label">${tr('رقم الموبايل *', 'Phone Number *')}</label>
          <input id="rc-phone" class="form-control" required placeholder="01XXXXXXXXX" />
        </div>
        <div class="form-group">
          <label class="form-label">${tr('البريد الإلكتروني', 'Email (optional)')}</label>
          <input id="rc-email" type="email" class="form-control" placeholder="name@example.com" />
        </div>
        <div class="form-group">
          <label class="form-label">${tr('المحافظة *', 'Governorate *')}</label>
          <select id="rc-city" class="form-control">
            ${GOVERNORATES.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="grid-column: 1 / -1;">
          <label class="form-label">${tr('العنوان الافتراضي', 'Default Address')}</label>
          <input id="rc-addr" class="form-control" placeholder="${tr('الحي، الشارع، رقم العمارة', 'District, street, building')}" />
        </div>
        <div class="form-group" style="grid-column: 1 / -1;">
          <label class="form-label">${tr('كلمة المرور *', 'Password *')}</label>
          <input id="rc-pass" type="password" class="form-control" required minlength="3" placeholder="••••••" />
        </div>
        <div style="grid-column: 1 / -1;">
          <button type="submit" class="btn btn-primary w-full">${tr('إنشاء حساب العميل', 'Create Client Account')}</button>
        </div>
      </form>
    </div>
  `;
}

function handleRegisterClient(e) {
  e.preventDefault();
  const user = {
    id: 'client-' + Date.now(),
    role: 'client',
    name: document.getElementById('rc-name').value.trim(),
    phone: document.getElementById('rc-phone').value.trim(),
    email: document.getElementById('rc-email').value.trim(),
    city: document.getElementById('rc-city').value,
    address: document.getElementById('rc-addr').value.trim(),
    password: document.getElementById('rc-pass').value,
    createdAt: nowStamp().slice(0, 10)
  };
  state.users.push(user);
  persist();
  currentUser = user;
  goScreen('client');
  showToast(tr('تم إنشاء حساب العميل بنجاح!', 'Client account created!'), 'success');
}

// ---- Screen 3: Register as Courier (With Mandatory Verification Uploads) ----
function renderRegisterCourierScreen() {
  const docKeys = ['selfie', 'nationalId', 'drivingLicense', 'vehiclePhoto', 'vehicleLicense'];
  return `
    <div class="auth-card wide">
      ${renderAuthTabs('register-courier')}
      <h2 class="card-title mb-2">${tr('تسجيل مندوب (كابتن) جديد', 'Register as Courier (Driver)')}</h2>
      <div class="alert-banner alert-warning">
        <div class="text-sm">
          <strong>⚠️ ${tr('توثيق الحساب إلزامي:', 'Verification Required:')}</strong>
          ${tr(
            'يجب رفع جميع الصور المطلوبة. سيظل حسابك "في انتظار موافقة الإدارة" ولن تتمكن من قبول رحلات حتى تراجع الإدارة الصور وتوافق عليك.',
            'You must upload all required verification photos. Your account stays "Pending Approval" until Admin reviews and approves you.'
          )}
        </div>
      </div>

      <form onsubmit="handleRegisterCourier(event)" class="form-grid cols-2">
        <div class="form-group">
          <label class="form-label">${tr('الاسم الكامل *', 'Full Name *')}</label>
          <input id="rk-name" class="form-control" required placeholder="${tr('الاسم كما في البطاقة', 'Full legal name')}" />
        </div>
        <div class="form-group">
          <label class="form-label">${tr('رقم الموبايل *', 'Phone Number *')}</label>
          <input id="rk-phone" class="form-control" required placeholder="01XXXXXXXXX" />
        </div>
        <div class="form-group">
          <label class="form-label">${tr('البريد الإلكتروني', 'Email')}</label>
          <input id="rk-email" type="email" class="form-control" placeholder="driver@example.com" />
        </div>
        <div class="form-group">
          <label class="form-label">${tr('المحافظة *', 'Governorate *')}</label>
          <select id="rk-city" class="form-control">
            ${GOVERNORATES.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">${tr('نوع المركبة *', 'Vehicle Type *')}</label>
          <select id="rk-vehicle" class="form-control">
            <option value="موتوسيكل / Motorcycle">${tr('موتوسيكل', 'Motorcycle')}</option>
            <option value="سيارة / Car">${tr('سيارة (دليفري عربية)', 'Car')}</option>
            <option value="فان / Van">${tr('فان / نقل خفيف', 'Van / Light Truck')}</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">${tr('رقم اللوحة *', 'Plate Number *')}</label>
          <input id="rk-plate" class="form-control" required placeholder="${tr('مثال: ط ر ق 482', 'e.g. ABC 123')}" />
        </div>
        <div class="form-group" style="grid-column: 1 / -1;">
          <label class="form-label">${tr('كلمة المرور *', 'Password *')}</label>
          <input id="rk-pass" type="password" class="form-control" required minlength="3" placeholder="••••••" />
        </div>

        <div style="grid-column: 1 / -1; margin-top: 0.35rem;">
          <div class="flex items-center justify-between flex-wrap gap-2 mb-2">
            <strong class="text-sm" style="color:var(--navy);">📸 ${tr('صور التوثيق المطلوبة (5 صور إلزامية)', 'Required Verification Photos (5 mandatory)')}</strong>
            <button type="button" class="btn btn-outline btn-sm" onclick="fillDemoCourierDocs()">
              ✨ ${tr('تعبئة صور تجريبية للاختبار', 'Auto-fill Demo Photos')}
            </button>
          </div>
          <div class="upload-grid">
            ${docKeys.map(k => `
              <div class="upload-box ${regDocs[k] ? 'has-file' : ''}" id="ubox-${k}">
                <div class="upload-box-head">
                  <span class="upload-title">${t('docLabels')[k]} *</span>
                  <span class="badge ${regDocs[k] ? 'badge-approved' : 'badge-pending'}">${regDocs[k] ? tr('تم الرفع', 'Uploaded') : tr('مطلوب', 'Required')}</span>
                </div>
                ${regDocs[k] ? `<img src="${esc(regDocs[k])}" class="upload-preview" alt="${esc(t('docLabels')[k])}" />` : ''}
                <label class="upload-trigger">
                  📷 ${regDocs[k] ? tr('تغيير الصورة', 'Change Photo') : tr('رفع / تصوير', 'Upload / Camera')}
                  <input type="file" accept="image/*" capture="environment" class="hidden" onchange="onCourierDocSelected('${k}', this)" />
                </label>
              </div>
            `).join('')}
          </div>
        </div>

        <div style="grid-column: 1 / -1; margin-top: 0.4rem;">
          <button type="submit" class="btn btn-success w-full">${tr('إرسال طلب التسجيل للمراجعة', 'Submit Registration for Review')}</button>
        </div>
      </form>
    </div>
  `;
}

async function onCourierDocSelected(key, input) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    regDocs[key] = await readImageAsDataUrl(file, 720, 0.72);
    render();
    showToast(tr('تم إرفاق الصورة: ', 'Photo attached: ') + t('docLabels')[key], 'success');
  } catch (err) {
    showToast(tr('تعذر قراءة الصورة', 'Could not read image'), 'error');
  }
}

function fillDemoCourierDocs() {
  regDocs = {
    selfie: DEMO_ASSETS.selfie,
    nationalId: DEMO_ASSETS.idCard,
    drivingLicense: DEMO_ASSETS.drivingLicense,
    vehiclePhoto: DEMO_ASSETS.bike,
    vehicleLicense: DEMO_ASSETS.vehicleLicense
  };
  render();
  showToast(tr('تمت تعبئة صور تجريبية للتجربة السريعة', 'Sample demo photos filled for testing'), 'success');
}

function handleRegisterCourier(e) {
  e.preventDefault();
  const missing = Object.keys(regDocs).filter(k => !regDocs[k]);
  if (missing.length > 0) {
    showToast(tr('يرجى رفع جميع صور التوثيق الـ 5 (أو اضغط تعبئة صور تجريبية)', 'Please upload all 5 verification photos (or click Auto-fill Demo Photos)'), 'warning');
    return;
  }
  const user = {
    id: 'courier-' + Date.now(),
    role: 'courier',
    name: document.getElementById('rk-name').value.trim(),
    phone: document.getElementById('rk-phone').value.trim(),
    email: document.getElementById('rk-email').value.trim(),
    city: document.getElementById('rk-city').value,
    vehicleType: document.getElementById('rk-vehicle').value,
    plateNumber: document.getElementById('rk-plate').value.trim(),
    password: document.getElementById('rk-pass').value,
    status: 'pending',
    rejectionReason: '',
    walletBalance: 0,
    totalEarned: 0,
    totalCommissionPaid: 0,
    completedCount: 0,
    rejectedOrderIds: [],
    docs: { ...regDocs },
    createdAt: nowStamp().slice(0, 10)
  };
  state.users.push(user);
  regDocs = { selfie: null, nationalId: null, drivingLicense: null, vehiclePhoto: null, vehicleLicense: null };
  persist();
  currentUser = user;
  goScreen('courier');
  showToast(tr('تم إرسال طلبك بنجاح! في انتظار موافقة الإدارة.', 'Submitted! Waiting for Admin approval.'), 'success');
}

// ---- Reusable Order Timeline & Proof Strip ----
function renderTimeline(status) {
  if (status === 'cancelled') {
    return `<div class="badge badge-cancelled" style="justify-content:center;padding:0.4rem;">✖ ${tr('تم إلغاء الطلب', 'Order Cancelled')}</div>`;
  }
  const steps = ['pending', 'accepted', 'picked_up', 'on_the_way', 'delivered'];
  const idx = steps.indexOf(status);
  const labels = t('stepLabels');
  return `
    <div class="timeline">
      ${steps.map((s, i) => `
        <div class="t-step ${i < idx ? 'done' : i === idx ? 'active' : ''}">
          <div class="t-bar"></div>
          <span class="t-lbl">${labels[i]}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function renderProofStrip(order) {
  if (!order.pickupPhoto && !order.deliveryPhoto) return '';
  return `
    <div class="proof-strip">
      ${order.pickupPhoto ? `
        <div class="proof-thumb-card" onclick="viewImageModal('${esc(order.pickupPhoto)}', '${esc(tr('صورة الاستلام — ', 'Pickup Proof — ') + order.id)}')">
          <img src="${esc(order.pickupPhoto)}" alt="Pickup proof" />
          <span>📷 ${tr('صورة الاستلام', 'Pickup Proof')}</span>
        </div>` : ''}
      ${order.deliveryPhoto ? `
        <div class="proof-thumb-card" onclick="viewImageModal('${esc(order.deliveryPhoto)}', '${esc(tr('صورة التسليم — ', 'Delivery Proof — ') + order.id)}')">
          <img src="${esc(order.deliveryPhoto)}" alt="Delivery proof" />
          <span>✅ ${tr('صورة التسليم', 'Delivery Proof')}</span>
        </div>` : ''}
    </div>
  `;
}

function renderPaymentInstructionsBox() {
  const s = state.settings;
  return `
    <div class="pay-box">
      <div class="text-xs fw-700" style="color:var(--navy);">💳 ${tr('بيانات التحويل الرسمية المعتمدة من الإدارة:', 'Official Transfer Details (set by Admin):')}</div>
      <div class="pay-row">
        <div>
          <div class="text-xs text-muted fw-600">${tr('فودافون كاش / محفظة إلكترونية', 'Vodafone Cash / Mobile Wallet')}</div>
          <div class="pay-num">${esc(s.vodafoneCash)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="copyText('${esc(s.vodafoneCash)}')">${tr('نسخ الرقم', 'Copy')}</button>
      </div>
      <div class="pay-row">
        <div>
          <div class="text-xs text-muted fw-600">InstaPay</div>
          <div class="pay-num">${esc(s.instapay)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="copyText('${esc(s.instapay)}')">${tr('نسخ الحساب', 'Copy')}</button>
      </div>
      <div class="text-xs text-muted">${tr('باسم:', 'Holder:')} <strong>${esc(s.walletHolder)}</strong></div>
    </div>
  `;
}

// ---- Screen 4: Client Dashboard ----
function renderClientDashboard() {
  const myOrders = state.orders.filter(o => o.clientId === currentUser.id);
  const activeCount = myOrders.filter(o => !['delivered', 'cancelled'].includes(o.status)).length;
  const deliveredCount = myOrders.filter(o => o.status === 'delivered').length;
  const totalSpent = myOrders.filter(o => o.status !== 'cancelled').reduce((a, b) => a + Number(b.price), 0);

  return `
    <div class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">${tr('إجمالي طلباتي', 'My Orders')}</span>
        <span class="kpi-value">${myOrders.length}</span>
        <span class="kpi-sub">${esc(currentUser.name)}</span>
      </div>
      <div class="kpi-card teal">
        <span class="kpi-label">${tr('طلبات نشطة', 'Active Orders')}</span>
        <span class="kpi-value">${activeCount}</span>
        <span class="kpi-sub">${tr('قيد التنفيذ', 'In progress')}</span>
      </div>
      <div class="kpi-card lime">
        <span class="kpi-label">${tr('تم تسليمها', 'Delivered')}</span>
        <span class="kpi-value">${deliveredCount}</span>
        <span class="kpi-sub">${tr('موثقة بالصور', 'Photo-verified')}</span>
      </div>
      <div class="kpi-card orange">
        <span class="kpi-label">${tr('إجمالي قيمة الشحنات', 'Total Volume')}</span>
        <span class="kpi-value">${fmtMoney(totalSpent)}</span>
        <span class="kpi-sub">${tr('شامل التوصيل', 'All orders')}</span>
      </div>
    </div>

    <div class="nav-tabs">
      <button class="nav-tab ${clientTab === 'new' ? 'active' : ''}" onclick="clientTab='new';render();">➕ ${tr('طلب شحنة جديدة', 'New Shipment')}</button>
      <button class="nav-tab ${clientTab === 'orders' ? 'active' : ''}" onclick="clientTab='orders';render();">📦 ${tr('شحناتي', 'My Shipments')} <span class="count-badge" style="background:var(--teal);">${myOrders.length}</span></button>
      <button class="nav-tab ${clientTab === 'payments' ? 'active' : ''}" onclick="clientTab='payments';render();">💳 ${tr('طرق التحويل والدفع', 'Payment Info')}</button>
    </div>

    ${clientTab === 'new' ? renderClientNewOrderForm() : ''}
    ${clientTab === 'orders' ? renderClientOrdersList(myOrders) : ''}
    ${clientTab === 'payments' ? `<div class="card"><div class="card-header"><h3 class="card-title">${tr('بيانات التحويل والدفع', 'Payment & Transfer Methods')}</h3></div>${renderPaymentInstructionsBox()}</div>` : ''}
  `;
}

function renderClientNewOrderForm() {
  const types = Object.values(state.settings.shipmentTypes);
  const pickupGovDefault = currentUser.city || GOVERNORATES[0];
  const calc = calculatePrice(state.settings, newOrderType, 2, pickupGovDefault, pickupGovDefault);

  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${tr('إنشاء طلب شحنة جديدة', 'Create Shipment Order')}</h3>
        <span class="badge badge-approved">${tr('حساب السعر فوري', 'Live Pricing')}</span>
      </div>

      <form onsubmit="handleCreateOrder(event)" class="form-grid">
        <div class="form-group">
          <label class="form-label">${tr('اختر نوع الشحنة', 'Select Shipment Type')}</label>
          <div class="type-grid">
            ${types.map(tp => `
              <button type="button" class="type-card ${newOrderType === tp.id ? 'selected' : ''}" onclick="newOrderType='${tp.id}';render();">
                <span class="type-icon">${tp.icon}</span>
                <span class="type-name">${state.lang === 'ar' ? esc(tp.ar) : esc(tp.en)}</span>
                <span class="type-price">${tr('يبدأ من', 'From')} ${fmtMoney(tp.basePrice)}</span>
                <span class="text-xs text-muted">+ ${fmtMoney(tp.perKg)}/${tr('كجم', 'kg')}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="form-group">
            <label class="form-label">${tr('محافظة الاستلام (Pickup)', 'Pickup Governorate')}</label>
            <select id="no-pgov" class="form-control" onchange="updateLivePrice()">
              ${GOVERNORATES.map(g => `<option value="${esc(g)}" ${g === pickupGovDefault ? 'selected' : ''}>${esc(g)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">${tr('عنوان الاستلام بالتفصيل *', 'Pickup Address *')}</label>
            <input id="no-paddr" class="form-control" required value="${esc(currentUser.address || '')}" placeholder="${tr('المنطقة، الشارع، رقم العمارة', 'Area, street, building')}" />
          </div>

          <div class="form-group">
            <label class="form-label">${tr('محافظة التسليم (Drop-off)', 'Drop-off Governorate')}</label>
            <select id="no-dgov" class="form-control" onchange="updateLivePrice()">
              ${GOVERNORATES.map(g => `<option value="${esc(g)}" ${g === pickupGovDefault ? 'selected' : ''}>${esc(g)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">${tr('عنوان التسليم بالتفصيل *', 'Drop-off Address *')}</label>
            <input id="no-daddr" class="form-control" required placeholder="${tr('المنطقة، الشارع، الشقة', 'Area, street, flat')}" />
          </div>

          <div class="form-group">
            <label class="form-label">${tr('اسم المستلم *', 'Receiver Name *')}</label>
            <input id="no-rname" class="form-control" required placeholder="${tr('اسم الشخص المستلم', 'Receiver full name')}" />
          </div>
          <div class="form-group">
            <label class="form-label">${tr('رقم هاتف المستلم *', 'Receiver Phone *')}</label>
            <input id="no-rphone" class="form-control" required placeholder="01XXXXXXXXX" />
          </div>

          <div class="form-group">
            <label class="form-label">${tr('الوزن التقريبي (كجم) *', 'Weight (kg) *')}</label>
            <input id="no-weight" type="number" min="0.5" max="500" step="0.5" value="2" class="form-control" required oninput="updateLivePrice()" />
          </div>
          <div class="form-group">
            <label class="form-label">${tr('طريقة الدفع', 'Payment Method')}</label>
            <select id="no-pay" class="form-control" onchange="newOrderPayMethod=this.value;togglePayBox();">
              <option value="vodafone_cash" ${newOrderPayMethod === 'vodafone_cash' ? 'selected' : ''}>${t('vodafone_cash')}</option>
              <option value="instapay" ${newOrderPayMethod === 'instapay' ? 'selected' : ''}>${t('instapay')}</option>
              <option value="cash" ${newOrderPayMethod === 'cash' ? 'selected' : ''}>${t('cash')}</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">${tr('تفاصيل الشحنة *', 'Shipment Details *')}</label>
          <input id="no-details" class="form-control" required placeholder="${tr('مثال: كرتونة ملابس / مستندات / جهاز إلكتروني', 'e.g. Clothes box / Documents / Electronics')}" />
        </div>

        <div class="form-group">
          <label class="form-label">${tr('ملاحظات للمندوب', 'Notes for Courier')}</label>
          <textarea id="no-notes" class="form-control" placeholder="${tr('مواعيد التواجد أو تنبيهات (قابل للكسر...)', 'Timing or handling notes...')}"></textarea>
        </div>

        <div id="pay-instructions-wrap" class="${newOrderPayMethod === 'cash' ? 'hidden' : ''}">
          ${renderPaymentInstructionsBox()}
          <div class="form-group mt-2">
            <label class="form-label">${tr('رقم مرجع التحويل (اختياري)', 'Transfer Reference (optional)')}</label>
            <input id="no-ref" class="form-control" placeholder="VF-123456 / IP-123456" />
          </div>
        </div>

        <div class="price-summary" id="live-price-box">
          <div>
            <div class="text-sm fw-700">${tr('السعر التقديري للشحنة', 'Estimated Shipment Price')}</div>
            <div class="text-xs" style="color:rgba(255,255,255,0.78);" id="live-price-breakdown">
              ${tr('سعر أساسي:', 'Base:')} ${fmtMoney(calc.basePrice)} + ${tr('الوزن:', 'Weight:')} ${fmtMoney(calc.weightFee)}
            </div>
          </div>
          <div class="price-total" id="live-price-total">${fmtMoney(calc.total)}</div>
        </div>

        <button type="submit" id="btn-create-order" class="btn btn-success w-full" style="padding:0.8rem;">
          🚀 ${tr('تأكيد وإرسال طلب الشحنة', 'Confirm & Submit Shipment Order')}
        </button>
      </form>
    </div>
  `;
}

function togglePayBox() {
  const wrap = document.getElementById('pay-instructions-wrap');
  if (wrap) wrap.classList.toggle('hidden', newOrderPayMethod === 'cash');
}

function updateLivePrice() {
  const wEl = document.getElementById('no-weight');
  const pEl = document.getElementById('no-pgov');
  const dEl = document.getElementById('no-dgov');
  if (!wEl) return;
  const calc = calculatePrice(state.settings, newOrderType, wEl.value, pEl?.value, dEl?.value);
  const totalEl = document.getElementById('live-price-total');
  const breakEl = document.getElementById('live-price-breakdown');
  if (totalEl) totalEl.textContent = fmtMoney(calc.total);
  if (breakEl) {
    let txt = `${tr('سعر أساسي:', 'Base:')} ${fmtMoney(calc.basePrice)} + ${tr('الوزن:', 'Weight:')} ${fmtMoney(calc.weightFee)}`;
    if (calc.crossGov > 0) txt += ` + ${tr('فرق محافظات:', 'Inter-Gov:')} ${fmtMoney(calc.crossGov)}`;
    breakEl.textContent = txt;
  }
}

function handleCreateOrder(e) {
  e.preventDefault();
  const pgov = document.getElementById('no-pgov').value;
  const dgov = document.getElementById('no-dgov').value;
  const weight = Number(document.getElementById('no-weight').value) || 1;
  const calc = calculatePrice(state.settings, newOrderType, weight, pgov, dgov);
  const nextNum = 1001 + state.orders.length + Math.floor(Math.random() * 50);

  const order = {
    id: `TRX-${nextNum}`,
    clientId: currentUser.id,
    courierId: null,
    type: newOrderType,
    pickupGov: pgov,
    pickupAddress: document.getElementById('no-paddr').value.trim(),
    dropoffGov: dgov,
    dropoffAddress: document.getElementById('no-daddr').value.trim(),
    details: document.getElementById('no-details').value.trim(),
    weight,
    notes: document.getElementById('no-notes').value.trim(),
    receiverName: document.getElementById('no-rname').value.trim(),
    receiverPhone: document.getElementById('no-rphone').value.trim(),
    paymentMethod: newOrderPayMethod,
    transferRef: (document.getElementById('no-ref')?.value || '').trim(),
    price: calc.total,
    commissionPct: calc.commissionPct,
    commissionAmount: calc.commissionAmount,
    courierShare: calc.courierShare,
    status: 'pending',
    pickupPhoto: null,
    deliveryPhoto: null,
    createdAt: nowStamp()
  };

  state.orders.unshift(order);
  persist();
  clientTab = 'orders';
  render();
  showToast(tr(`تم إنشاء الشحنة ${order.id} وفي انتظار قبول مندوب`, `Order ${order.id} created! Waiting for a courier.`), 'success');
}

function renderClientOrdersList(orders) {
  if (!orders.length) {
    return `<div class="empty-state"><div class="emoji">📦</div><div>${tr('لا توجد شحنات حتى الآن. أنشئ أول شحنة لك!', 'No shipments yet. Create your first order!')}</div></div>`;
  }
  return `
    <div class="list-stack">
      ${orders.map(o => {
        const courier = o.courierId ? getUserById(o.courierId) : null;
        return `
          <div class="shipment-card">
            <div class="shipment-head">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="shipment-code">${esc(o.id)}</span>
                <span class="badge" style="background:var(--surface-alt);color:var(--navy);border:1px solid var(--border);">${getTypeInfo(o.type).icon} ${esc(typeLabel(o.type))}</span>
              </div>
              <span class="badge badge-${o.status}">${t(o.status)}</span>
            </div>

            ${renderTimeline(o.status)}

            <div class="route-box">
              <div class="route-line"><span class="dot-from"></span><div><strong>${tr('من:', 'From:')}</strong> ${esc(o.pickupGov)} — ${esc(o.pickupAddress)}</div></div>
              <div class="route-line"><span class="dot-to"></span><div><strong>${tr('إلى:', 'To:')}</strong> ${esc(o.dropoffGov)} — ${esc(o.dropoffAddress)}</div></div>
            </div>

            <div class="flex flex-wrap justify-between gap-2 text-sm">
              <div><strong>${tr('المستلم:', 'Receiver:')}</strong> ${esc(o.receiverName)} (${esc(o.receiverPhone)})</div>
              <div><strong>${tr('السعر:', 'Price:')}</strong> <span class="fw-800" style="color:var(--navy);">${fmtMoney(o.price)}</span> • ${o.weight} ${tr('كجم', 'kg')}</div>
            </div>
            <div class="text-sm text-muted">
              <strong>${tr('التفاصيل:', 'Details:')}</strong> ${esc(o.details)}
              ${o.notes ? ` • <strong>${tr('ملاحظات:', 'Notes:')}</strong> ${esc(o.notes)}` : ''}
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>💳 ${t(o.paymentMethod)} ${o.transferRef ? `(${esc(o.transferRef)})` : ''}</span>
              <span>${courier ? `🛵 ${tr('المندوب:', 'Courier:')} <strong>${esc(courier.name)}</strong> (${esc(courier.phone)})` : tr('في انتظار قبول مندوب معتمد', 'Waiting for an approved courier')}</span>
            </div>

            ${renderProofStrip(o)}

            ${o.status === 'pending' ? `
              <div class="flex justify-end">
                <button class="btn btn-danger btn-sm" onclick="cancelOrder('${esc(o.id)}')">${tr('إلغاء الطلب', 'Cancel Order')}</button>
              </div>` : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function cancelOrder(orderId) {
  const o = state.orders.find(x => x.id === orderId);
  if (!o) return;
  o.status = 'cancelled';
  persist();
  render();
  showToast(tr('تم إلغاء الطلب ', 'Cancelled order ') + orderId, 'warning');
}

// ---- Screen 5: Courier Dashboard ----
function renderCourierDashboard() {
  // Always refresh reference from state in case Admin approved/rejected live
  currentUser = getUserById(currentUser.id) || currentUser;

  if (currentUser.status !== 'approved') {
    return renderCourierVerificationGate();
  }

  const available = state.orders.filter(o =>
    o.status === 'pending' &&
    (showRejectedTrips || !(currentUser.rejectedOrderIds || []).includes(o.id))
  );
  const rejectedCount = state.orders.filter(o =>
    o.status === 'pending' && (currentUser.rejectedOrderIds || []).includes(o.id)
  ).length;
  const active = state.orders.filter(o =>
    o.courierId === currentUser.id && ['accepted', 'picked_up', 'on_the_way'].includes(o.status)
  );
  const history = state.orders.filter(o =>
    o.courierId === currentUser.id && ['delivered', 'cancelled'].includes(o.status)
  );

  return `
    <div class="kpi-grid">
      <div class="kpi-card lime">
        <span class="kpi-label">${tr('رصيد المحفظة المتاح', 'Wallet Balance')}</span>
        <span class="kpi-value">${fmtMoney(currentUser.walletBalance)}</span>
        <span class="kpi-sub">${tr('صافي أرباحك', 'Your net share')}</span>
      </div>
      <div class="kpi-card teal">
        <span class="kpi-label">${tr('رحلات متاحة الآن', 'Available Trips')}</span>
        <span class="kpi-value">${available.length}</span>
        <span class="kpi-sub">${tr('جاهزة للقبول', 'Ready to accept')}</span>
      </div>
      <div class="kpi-card orange">
        <span class="kpi-label">${tr('رحلات جارية', 'Active Trips')}</span>
        <span class="kpi-value">${active.length}</span>
        <span class="kpi-sub">${tr('قيد التنفيذ', 'In progress')}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">${tr('نسبة عمولة المنصة', 'Platform Commission')}</span>
        <span class="kpi-value">${state.settings.commissionPct}%</span>
        <span class="kpi-sub">${tr('المنجز:', 'Completed:')} ${currentUser.completedCount || 0}</span>
      </div>
    </div>

    <div class="nav-tabs">
      <button class="nav-tab ${courierTab === 'available' ? 'active' : ''}" onclick="courierTab='available';render();">🛵 ${tr('الرحلات المتاحة', 'Available Trips')} <span class="count-badge">${available.length}</span></button>
      <button class="nav-tab ${courierTab === 'active' ? 'active' : ''}" onclick="courierTab='active';render();">📍 ${tr('رحلاتي الحالية', 'Active Trips')} <span class="count-badge" style="background:var(--teal);">${active.length}</span></button>
      <button class="nav-tab ${courierTab === 'wallet' ? 'active' : ''}" onclick="courierTab='wallet';render();">💰 ${tr('المحفظة والسجل', 'Wallet & History')}</button>
    </div>

    ${courierTab === 'available' ? renderCourierAvailable(available, rejectedCount) : ''}
    ${courierTab === 'active' ? renderCourierActive(active) : ''}
    ${courierTab === 'wallet' ? renderCourierWallet(history) : ''}
  `;
}

function renderCourierVerificationGate() {
  const isRejected = currentUser.status === 'rejected';
  const docKeys = ['selfie', 'nationalId', 'drivingLicense', 'vehiclePhoto', 'vehicleLicense'];
  return `
    <div class="alert-banner ${isRejected ? 'alert-danger' : 'alert-warning'}">
      <div>
        <h3 style="margin:0 0 0.35rem;font-size:1.08rem;">
          ${isRejected
            ? `✖ ${tr('تم رفض طلب التوثيق — يرجى مراجعة السبب', 'Verification Rejected — Please review reason')}`
            : `⏳ ${tr('حسابك قيد مراجعة الإدارة (Pending Approval)', 'Account Pending Admin Approval')}`}
        </h3>
        <div class="text-sm">
          ${isRejected
            ? `${tr('السبب:', 'Reason:')} <strong>${esc(currentUser.rejectionReason || tr('يرجى إعادة رفع صور أوضح', 'Please re-upload clearer photos'))}</strong>`
            : tr('لا يمكنك قبول أو تنفيذ أي رحلات حتى تقوم الإدارة بمراجعة صورك الشخصية ورخصتك والموافقة على حسابك.', 'You cannot accept trips or work until Admin reviews your photos and approves your account.')}
        </div>
      </div>
      <span class="badge badge-${currentUser.status}">${t(currentUser.status)}</span>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${tr('المستندات المرفوعة للمراجعة', 'Submitted Verification Documents')}</h3>
        <span class="text-xs text-muted">${esc(currentUser.vehicleType)} • ${esc(currentUser.plateNumber)}</span>
      </div>
      <div class="doc-grid">
        ${docKeys.map(k => {
          const src = currentUser.docs && currentUser.docs[k];
          return `
            <div class="doc-card">
              ${src ? `<img src="${esc(src)}" alt="${esc(t('docLabels')[k])}" onclick="viewImageModal('${esc(src)}', '${esc(t('docLabels')[k])}')" />` : `<div style="padding:2rem;text-align:center;" class="text-muted">${tr('غير مرفوعة', 'Missing')}</div>`}
              <div class="doc-card-foot">
                <span>${t('docLabels')[k]}</span>
                ${isRejected ? `
                  <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                    ${tr('تحديث', 'Replace')}
                    <input type="file" accept="image/*" class="hidden" onchange="replaceMyDoc('${k}', this)" />
                  </label>` : `<span class="badge badge-pending">${tr('قيد الفحص', 'Reviewing')}</span>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
      ${isRejected ? `
        <div class="mt-4 flex justify-end">
          <button class="btn btn-primary" onclick="resubmitVerification()">${tr('إعادة إرسال طلب التوثيق للمراجعة', 'Resubmit for Approval')}</button>
        </div>` : ''}
      <div class="text-xs text-muted mt-3">
        💡 ${tr('للتجربة الآن: سجّل دخولك كـ Admin من شاشة الدخول ووافق على هذا الحساب ليعمل فوراً!', 'To test right now: switch to Admin account and approve this courier to unlock trips immediately!')}
      </div>
    </div>
  `;
}

async function replaceMyDoc(key, input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const u = getUserById(currentUser.id);
  u.docs[key] = await readImageAsDataUrl(file, 720, 0.72);
  persist();
  render();
  showToast(tr('تم تحديث الصورة', 'Document updated'), 'success');
}

function resubmitVerification() {
  const u = getUserById(currentUser.id);
  u.status = 'pending';
  u.rejectionReason = '';
  persist();
  render();
  showToast(tr('تمت إعادة إرسال طلب التوثيق للمراجعة', 'Resubmitted for Admin review'), 'success');
}

function renderCourierAvailable(trips, rejectedCount) {
  return `
    ${rejectedCount > 0 ? `
      <div class="flex justify-end mb-2">
        <button class="btn btn-outline btn-sm" onclick="showRejectedTrips=!showRejectedTrips;render();">
          ${showRejectedTrips ? tr('إخفاء الرحلات المرفوضة', 'Hide Rejected') : `${tr('إظهار الرحلات التي رفضتها', 'Show Rejected Trips')} (${rejectedCount})`}
        </button>
      </div>` : ''}
    ${!trips.length ? `<div class="empty-state"><div class="emoji">🛵</div><div>${tr('لا توجد رحلات متاحة حالياً. انتظر طلبات جديدة من العملاء!', 'No available trips right now. Check back soon!')}</div></div>` : `
      <div class="list-stack">
        ${trips.map(o => {
          const client = getUserById(o.clientId);
          const pct = Number(state.settings.commissionPct);
          const estFee = Number(((o.price * pct) / 100).toFixed(2));
          const estNet = Number((o.price - estFee).toFixed(2));
          return `
            <div class="shipment-card">
              <div class="shipment-head">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="shipment-code">${esc(o.id)}</span>
                  <span class="badge badge-accepted">${getTypeInfo(o.type).icon} ${esc(typeLabel(o.type))}</span>
                  <span class="badge" style="background:var(--surface-alt);color:var(--navy);">${o.weight} ${tr('كجم', 'kg')}</span>
                </div>
                <div class="text-sm fw-800" style="color:var(--lime);">${tr('صافي ربحك:', 'Your Share:')} ${fmtMoney(estNet)}</div>
              </div>
              <div class="route-box">
                <div class="route-line"><span class="dot-from"></span><div><strong>${tr('استلام:', 'Pickup:')}</strong> ${esc(o.pickupGov)} — ${esc(o.pickupAddress)}</div></div>
                <div class="route-line"><span class="dot-to"></span><div><strong>${tr('تسليم:', 'Drop-off:')}</strong> ${esc(o.dropoffGov)} — ${esc(o.dropoffAddress)}</div></div>
              </div>
              <div class="flex flex-wrap justify-between gap-2 text-sm text-muted">
                <span><strong>${tr('الشحنة:', 'Item:')}</strong> ${esc(o.details)}</span>
                <span>${tr('سعر الشحنة:', 'Order Price:')} <strong>${fmtMoney(o.price)}</strong> (${tr('عمولة المنصة', 'Fee')} ${pct}%: ${fmtMoney(estFee)})</span>
              </div>
              ${o.notes ? `<div class="text-xs" style="color:var(--orange);font-weight:700;">📝 ${esc(o.notes)}</div>` : ''}
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs text-muted">${tr('العميل:', 'Client:')} ${esc(client ? client.name : '—')} • 💳 ${t(o.paymentMethod)}</span>
                <div class="flex gap-2">
                  <button class="btn btn-outline btn-sm" onclick="rejectTrip('${esc(o.id)}')">${tr('رفض', 'Reject')}</button>
                  <button class="btn btn-success btn-sm" id="accept-${esc(o.id)}" onclick="acceptTrip('${esc(o.id)}')">✓ ${tr('قبول الرحلة', 'Accept Trip')}</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function acceptTrip(orderId) {
  const o = state.orders.find(x => x.id === orderId);
  if (!o || o.status !== 'pending') return;
  const pct = Number(state.settings.commissionPct);
  o.courierId = currentUser.id;
  o.status = 'accepted';
  o.commissionPct = pct;
  o.commissionAmount = Number(((o.price * pct) / 100).toFixed(2));
  o.courierShare = Number((o.price - o.commissionAmount).toFixed(2));
  persist();
  courierTab = 'active';
  render();
  showToast(tr(`تم قبول الرحلة ${o.id}! يرجى رفع صورة الاستلام عند استلام الشحنة.`, `Accepted ${o.id}! Upload pickup photo upon collection.`), 'success');
}

function rejectTrip(orderId) {
  const u = getUserById(currentUser.id);
  if (!u.rejectedOrderIds) u.rejectedOrderIds = [];
  if (!u.rejectedOrderIds.includes(orderId)) u.rejectedOrderIds.push(orderId);
  persist();
  render();
  showToast(tr('تم تخطي الرحلة', 'Trip rejected/hidden'), 'info');
}

function renderCourierActive(active) {
  if (!active.length) {
    return `<div class="empty-state"><div class="emoji">📍</div><div>${tr('لا توجد رحلات نشطة حالياً. اقبل رحلة من قائمة الرحلات المتاحة!', 'No active trips. Accept a trip from Available Trips!')}</div></div>`;
  }
  return `
    <div class="list-stack">
      ${active.map(o => {
        let actionHtml = '';
        if (o.status === 'accepted') {
          actionHtml = `
            <div class="alert-banner alert-warning" style="margin:0;">
              <div class="text-sm"><strong>1️⃣ ${tr('الخطوة التالية:', 'Next Step:')}</strong> ${tr('عند استلام الشحنة من العميل، يجب تصوير/رفع صورة الشحنة لإثبات الاستلام.', 'Take/upload a photo of the shipment upon pickup.')}</div>
              <div class="flex gap-2 flex-wrap">
                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                  📷 ${tr('رفع صورة الاستلام', 'Upload Pickup Photo')}
                  <input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadProofPhoto('${esc(o.id)}', 'pickup', this)" />
                </label>
                <button class="btn btn-outline btn-sm" onclick="useDemoProof('${esc(o.id)}', 'pickup')">✨ ${tr('صورة تجريبية', 'Demo Photo')}</button>
              </div>
            </div>`;
        } else if (o.status === 'picked_up') {
          actionHtml = `
            <div class="flex justify-end gap-2">
              <button class="btn btn-warning btn-sm" onclick="markOnTheWay('${esc(o.id)}')">🚚 ${tr('تم التحرك — في الطريق للمستلم', 'Start Moving — On The Way')}</button>
            </div>`;
        } else if (o.status === 'on_the_way') {
          actionHtml = `
            <div class="alert-banner alert-success" style="margin:0;">
              <div class="text-sm"><strong>🏁 ${tr('تأكيد التسليم:', 'Confirm Delivery:')}</strong> ${tr('ارفع صورة إثبات التسليم لإغلاق الطلب وإضافة صافي ربحك للمحفظة.', 'Upload delivery proof photo to complete order & credit your wallet.')}</div>
              <div class="flex gap-2 flex-wrap">
                <label class="btn btn-success btn-sm" style="cursor:pointer;">
                  ✅ ${tr('رفع صورة التسليم وإنهاء الرحلة', 'Upload Delivery Proof')}
                  <input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadProofPhoto('${esc(o.id)}', 'delivery', this)" />
                </label>
                <button class="btn btn-outline btn-sm" onclick="useDemoProof('${esc(o.id)}', 'delivery')">✨ ${tr('صورة تجريبية', 'Demo Photo')}</button>
              </div>
            </div>`;
        }

        return `
          <div class="shipment-card">
            <div class="shipment-head">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="shipment-code">${esc(o.id)}</span>
                <span class="badge badge-${o.status}">${t(o.status)}</span>
              </div>
              <span class="text-sm fw-800" style="color:var(--lime);">${tr('صافي ربحك:', 'Net:')} ${fmtMoney(o.courierShare)}</span>
            </div>
            ${renderTimeline(o.status)}
            <div class="route-box">
              <div class="route-line"><span class="dot-from"></span><div><strong>${tr('من:', 'From:')}</strong> ${esc(o.pickupGov)} — ${esc(o.pickupAddress)}</div></div>
              <div class="route-line"><span class="dot-to"></span><div><strong>${tr('إلى:', 'To:')}</strong> ${esc(o.dropoffGov)} — ${esc(o.dropoffAddress)}</div></div>
            </div>
            <div class="text-sm">
              <strong>${tr('المستلم:', 'Receiver:')}</strong> ${esc(o.receiverName)} — <a href="tel:${esc(o.receiverPhone)}" style="color:var(--teal);font-weight:700;direction:ltr;display:inline-block;">${esc(o.receiverPhone)}</a>
              • <strong>${tr('الدفع:', 'Pay:')}</strong> ${t(o.paymentMethod)} (${fmtMoney(o.price)})
            </div>
            ${renderProofStrip(o)}
            ${actionHtml}
          </div>
        `;
      }).join('')}
    </div>
  `;
}

async function uploadProofPhoto(orderId, stage, input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const dataUrl = await readImageAsDataUrl(file, 760, 0.72);
  applyOrderProof(orderId, stage, dataUrl);
}

function useDemoProof(orderId, stage) {
  applyOrderProof(orderId, stage, stage === 'pickup' ? DEMO_ASSETS.pickup : DEMO_ASSETS.delivery);
}

function applyOrderProof(orderId, stage, dataUrl) {
  const o = state.orders.find(x => x.id === orderId);
  if (!o) return;
  if (stage === 'pickup') {
    o.pickupPhoto = dataUrl;
    o.status = 'picked_up';
    persist();
    render();
    showToast(tr('تم رفع صورة الاستلام بنجاح!', 'Pickup proof uploaded!'), 'success');
  } else {
    o.deliveryPhoto = dataUrl;
    o.status = 'delivered';
    const courier = getUserById(o.courierId);
    if (courier) {
      courier.walletBalance = Number(((courier.walletBalance || 0) + o.courierShare).toFixed(2));
      courier.totalEarned = Number(((courier.totalEarned || 0) + o.courierShare).toFixed(2));
      courier.totalCommissionPaid = Number(((courier.totalCommissionPaid || 0) + o.commissionAmount).toFixed(2));
      courier.completedCount = (courier.completedCount || 0) + 1;
    }
    state.transactions.unshift({
      id: 'TX-' + (200 + state.transactions.length + 1),
      orderId: o.id,
      courierId: o.courierId,
      gross: o.price,
      commissionPct: o.commissionPct,
      platformFee: o.commissionAmount,
      courierNet: o.courierShare,
      date: nowStamp()
    });
    persist();
    render();
    showToast(tr(`تم تسليم الطلب ${o.id} وإضافة ${fmtMoney(o.courierShare)} لمحفظتك!`, `Delivered ${o.id}! Added ${fmtMoney(o.courierShare)} to wallet.`), 'success');
  }
}

function markOnTheWay(orderId) {
  const o = state.orders.find(x => x.id === orderId);
  if (!o) return;
  o.status = 'on_the_way';
  persist();
  render();
  showToast(tr('تم تحديث الحالة: في الطريق', 'Status updated: On The Way'), 'success');
}

function renderCourierWallet(history) {
  const myTx = state.transactions.filter(tx => tx.courierId === currentUser.id);
  return `
    <div class="dash-grid cols-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${tr('ملخص المحفظة المالية', 'Wallet Summary')}</h3></div>
        <div class="list-stack" style="gap:0.55rem;">
          <div class="pay-row"><span>${tr('الرصيد المتاح', 'Available Balance')}</span><strong style="color:var(--lime);font-size:1.1rem;">${fmtMoney(currentUser.walletBalance)}</strong></div>
          <div class="pay-row"><span>${tr('إجمالي الأرباح الصافية', 'Total Net Earned')}</span><strong>${fmtMoney(currentUser.totalEarned)}</strong></div>
          <div class="pay-row"><span>${tr('إجمالي عمولات المنصة المخصومة', 'Commission Deducted')}</span><strong style="color:var(--orange);">${fmtMoney(currentUser.totalCommissionPaid)}</strong></div>
          <div class="pay-row"><span>${tr('الرحلات المكتملة', 'Completed Trips')}</span><strong>${currentUser.completedCount || 0}</strong></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">${tr('آخر المعاملات المالية', 'Recent Transactions')}</h3></div>
        ${!myTx.length ? `<div class="text-sm text-muted">${tr('لا توجد معاملات بعد.', 'No transactions yet.')}</div>` : `
          <div class="list-stack" style="gap:0.5rem;">
            ${myTx.map(tx => `
              <div class="pay-row">
                <div>
                  <div class="fw-700 text-sm">${esc(tx.orderId)}</div>
                  <div class="text-xs text-muted">${esc(tx.date)} • ${tr('الإجمالي:', 'Gross:')} ${fmtMoney(tx.gross)} • ${tx.commissionPct}%</div>
                </div>
                <strong style="color:var(--lime);">+ ${fmtMoney(tx.courierNet)}</strong>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>

    <div class="card mt-3">
      <div class="card-header"><h3 class="card-title">${tr('سجل الرحلات المكتملة وإثباتات الصور', 'Completed Trips & Proofs')}</h3></div>
      ${!history.length ? `<div class="text-sm text-muted">${tr('لا توجد رحلات مكتملة بعد.', 'No completed trips yet.')}</div>` : `
        <div class="list-stack">
          ${history.map(o => `
            <div class="shipment-card">
              <div class="shipment-head">
                <span class="shipment-code">${esc(o.id)}</span>
                <span class="badge badge-${o.status}">${t(o.status)}</span>
              </div>
              <div class="text-sm">${esc(o.pickupGov)} → ${esc(o.dropoffGov)} • <strong>${fmtMoney(o.courierShare)}</strong> ${tr('صافي', 'net')}</div>
              ${renderProofStrip(o)}
            </div>
          `).join('')}
        </div>
      `}
    </div>
  `;
}

// ---- Screen 6: Admin Dashboard ----
function renderAdminDashboard() {
  const clients = state.users.filter(u => u.role === 'client');
  const couriers = state.users.filter(u => u.role === 'courier');
  const pendingCouriers = couriers.filter(u => u.status === 'pending');
  const deliveredOrders = state.orders.filter(o => o.status === 'delivered');
  const activeOrders = state.orders.filter(o => !['delivered', 'cancelled'].includes(o.status));
  const grossVolume = deliveredOrders.reduce((s, o) => s + Number(o.price), 0);
  const platformEarnings = state.transactions.reduce((s, tx) => s + Number(tx.platformFee), 0);

  return `
    <div class="kpi-grid">
      <div class="kpi-card lime">
        <span class="kpi-label">${tr('أرباح المنصة (العمولة)', 'Platform Earnings')}</span>
        <span class="kpi-value">${fmtMoney(platformEarnings)}</span>
        <span class="kpi-sub">${tr('النسبة الحالية:', 'Commission:')} ${state.settings.commissionPct}%</span>
      </div>
      <div class="kpi-card teal">
        <span class="kpi-label">${tr('حجم المبيعات المكتملة', 'Completed Volume')}</span>
        <span class="kpi-value">${fmtMoney(grossVolume)}</span>
        <span class="kpi-sub">${deliveredOrders.length} ${tr('شحنة مسلمة', 'delivered')}</span>
      </div>
      <div class="kpi-card orange">
        <span class="kpi-label">${tr('مندوبون بانتظار الموافقة', 'Pending Couriers')}</span>
        <span class="kpi-value">${pendingCouriers.length}</span>
        <span class="kpi-sub">${tr('إجمالي المندوبين:', 'Total couriers:')} ${couriers.length}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">${tr('العملاء والشحنات النشطة', 'Clients / Active')}</span>
        <span class="kpi-value">${clients.length} / ${activeOrders.length}</span>
        <span class="kpi-sub">${tr('إجمالي الشحنات:', 'All orders:')} ${state.orders.length}</span>
      </div>
    </div>

    <div class="nav-tabs">
      <button class="nav-tab ${adminTab === 'overview' ? 'active' : ''}" onclick="adminTab='overview';render();">📊 ${tr('نظرة عامة', 'Overview')}</button>
      <button class="nav-tab ${adminTab === 'couriers' ? 'active' : ''}" onclick="adminTab='couriers';render();">🛵 ${tr('المندوبين والتوثيق', 'Couriers')} ${pendingCouriers.length ? `<span class="count-badge">${pendingCouriers.length}</span>` : ''}</button>
      <button class="nav-tab ${adminTab === 'orders' ? 'active' : ''}" onclick="adminTab='orders';render();">📦 ${tr('كل الشحنات', 'Shipments')}</button>
      <button class="nav-tab ${adminTab === 'clients' ? 'active' : ''}" onclick="adminTab='clients';render();">👥 ${tr('العملاء', 'Clients')}</button>
      <button class="nav-tab ${adminTab === 'settings' ? 'active' : ''}" onclick="adminTab='settings';render();">⚙️ ${tr('المالية والإعدادات', 'Finance & Settings')}</button>
    </div>

    ${adminTab === 'overview' ? renderAdminOverview(pendingCouriers, activeOrders) : ''}
    ${adminTab === 'couriers' ? renderAdminCouriers(couriers) : ''}
    ${adminTab === 'orders' ? renderAdminOrders() : ''}
    ${adminTab === 'clients' ? renderAdminClients(clients) : ''}
    ${adminTab === 'settings' ? renderAdminSettings() : ''}
  `;
}

function renderAdminOverview(pendingCouriers, activeOrders) {
  const types = Object.values(state.settings.shipmentTypes);
  const maxTotal = Math.max(1, ...types.map(tp => state.orders.filter(o => o.type === tp.id).reduce((a, b) => a + b.price, 0)));

  return `
    ${pendingCouriers.length ? `
      <div class="alert-banner alert-warning">
        <div>
          <strong>🔔 ${tr(`يوجد ${pendingCouriers.length} مندوب بانتظار مراجعة الصور والموافقة!`, `${pendingCouriers.length} courier(s) waiting for photo verification!`)}</strong>
          <div class="text-sm">${tr('لن يستطيع المندوب العمل حتى تعتمد الإدارة مستنداته.', 'Couriers cannot work until Admin reviews and approves their documents.')}</div>
        </div>
        <button class="btn btn-warning btn-sm" onclick="adminTab='couriers';adminCourierFilter='pending';render();">${tr('مراجعة الآن', 'Review Now')}</button>
      </div>` : ''}

    <div class="dash-grid cols-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${tr('توزيع الإيرادات حسب نوع الشحنة', 'Revenue by Shipment Type')}</h3></div>
        ${types.map(tp => {
          const matched = state.orders.filter(o => o.type === tp.id && o.status !== 'cancelled');
          const sum = matched.reduce((a, b) => a + b.price, 0);
          const pct = Math.round((sum / maxTotal) * 100);
          return `
            <div class="bar-row">
              <div class="bar-meta">
                <span>${tp.icon} ${state.lang === 'ar' ? esc(tp.ar) : esc(tp.en)} (${matched.length})</span>
                <span>${fmtMoney(sum)}</span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${tp.color};"></div></div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${tr('ملخص التحويلات والعمولة الحالية', 'Commission & Payment Summary')}</h3>
          <button class="btn btn-outline btn-sm" onclick="adminTab='settings';render();">${tr('تعديل', 'Edit')}</button>
        </div>
        <div class="list-stack" style="gap:0.55rem;">
          <div class="pay-row"><span>${tr('نسبة عمولة المنصة', 'Platform Commission %')}</span><strong style="color:var(--navy);font-size:1.1rem;">${state.settings.commissionPct}%</strong></div>
          <div class="pay-row"><span>${tr('فودافون كاش', 'Vodafone Cash')}</span><span class="pay-num">${esc(state.settings.vodafoneCash)}</span></div>
          <div class="pay-row"><span>InstaPay</span><span class="pay-num">${esc(state.settings.instapay)}</span></div>
          <div class="pay-row"><span>${tr('الشحنات النشطة الآن', 'Active Shipments')}</span><strong>${activeOrders.length}</strong></div>
        </div>
      </div>
    </div>
  `;
}

function renderAdminCouriers(couriers) {
  const filtered = adminCourierFilter === 'all' ? couriers : couriers.filter(c => c.status === adminCourierFilter);
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${tr('إدارة المندوبين ومراجعة التوثيق', 'Couriers & Photo Verification')}</h3>
        <div class="flex gap-1 flex-wrap">
          ${['all', 'pending', 'approved', 'rejected'].map(f => `
            <button class="btn btn-sm ${adminCourierFilter === f ? 'btn-primary' : 'btn-outline'}" onclick="adminCourierFilter='${f}';render();">
              ${f === 'all' ? tr('الكل', 'All') : t(f)}
            </button>
          `).join('')}
        </div>
      </div>

      ${!filtered.length ? `<div class="empty-state">${tr('لا يوجد مندوبون في هذه الفئة.', 'No couriers match this filter.')}</div>` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${tr('المندوب', 'Courier')}</th>
                <th>${tr('المركبة واللوحة', 'Vehicle & Plate')}</th>
                <th>${tr('المحفظة', 'Wallet')}</th>
                <th>${tr('المنجز', 'Done')}</th>
                <th>${tr('الحالة', 'Status')}</th>
                <th>${tr('الإجراء', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(c => `
                <tr>
                  <td>
                    <div class="flex items-center gap-2">
                      ${c.docs?.selfie ? `<img src="${esc(c.docs.selfie)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid var(--border);" />` : ''}
                      <div>
                        <div class="fw-700">${esc(c.name)}</div>
                        <div class="text-xs text-muted">${esc(c.phone)}</div>
                      </div>
                    </div>
                  </td>
                  <td>${esc(c.vehicleType)}<div class="text-xs text-muted">${esc(c.plateNumber)}</div></td>
                  <td class="fw-700" style="color:var(--lime);">${fmtMoney(c.walletBalance)}</td>
                  <td>${c.completedCount || 0}</td>
                  <td><span class="badge badge-${c.status}">${t(c.status)}</span></td>
                  <td>
                    <button class="btn btn-teal btn-sm" id="review-${esc(c.id)}" onclick="openCourierReviewModal('${esc(c.id)}')">
                      🔍 ${tr('مراجعة الصور', 'Review Photos')}
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>
  `;
}

function openCourierReviewModal(courierId) {
  const c = getUserById(courierId);
  if (!c) return;
  const docKeys = ['selfie', 'nationalId', 'drivingLicense', 'vehiclePhoto', 'vehicleLicense'];
  openModal({
    title: `${tr('مراجعة مستندات المندوب:', 'Review Courier Docs:')} ${esc(c.name)}`,
    bodyHtml: `
      <div class="flex flex-wrap justify-between gap-2 mb-3 text-sm">
        <div><strong>${tr('الهاتف:', 'Phone:')}</strong> ${esc(c.phone)} • <strong>${tr('المدينة:', 'City:')}</strong> ${esc(c.city)}</div>
        <div><strong>${tr('المركبة:', 'Vehicle:')}</strong> ${esc(c.vehicleType)} (${esc(c.plateNumber)})</div>
      </div>
      <div class="doc-grid">
        ${docKeys.map(k => {
          const src = c.docs && c.docs[k];
          return `
            <div class="doc-card">
              ${src ? `<img src="${esc(src)}" alt="${esc(t('docLabels')[k])}" onclick="viewImageModal('${esc(src)}', '${esc(t('docLabels')[k])}')" />` : `<div style="padding:2rem;text-align:center;" class="text-muted">—</div>`}
              <div class="doc-card-foot"><span>${t('docLabels')[k]}</span><span class="text-xs text-muted">🔍 ${tr('تكبير', 'Zoom')}</span></div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="form-group mt-3">
        <label class="form-label">${tr('سبب الرفض (في حالة الرفض فقط)', 'Rejection Reason (only if rejecting)')}</label>
        <input id="admin-reject-reason" class="form-control" value="${esc(c.rejectionReason || '')}" placeholder="${tr('مثال: صورة البطاقة غير واضحة', 'e.g. National ID photo blurry')}" />
      </div>
    `,
    footerHtml: `
      <button class="btn btn-outline" onclick="closeModal()">${tr('إغلاق', 'Close')}</button>
      <button class="btn btn-danger" onclick="setCourierStatus('${esc(c.id)}', 'rejected')">✖ ${tr('رفض', 'Reject')}</button>
      <button class="btn btn-success" onclick="setCourierStatus('${esc(c.id)}', 'approved')">✓ ${tr('موافقة وتفعيل الحساب', 'Approve & Activate')}</button>
    `
  });
}

function setCourierStatus(courierId, status) {
  const c = getUserById(courierId);
  if (!c) return;
  c.status = status;
  c.rejectionReason = status === 'rejected'
    ? (document.getElementById('admin-reject-reason')?.value.trim() || tr('يرجى مراجعة المستندات وإعادة الرفع', 'Please re-upload clearer documents'))
    : '';
  persist();
  closeModal();
  render();
  showToast(status === 'approved'
    ? tr(`تم اعتماد المندوب ${c.name} بنجاح!`, `Approved courier ${c.name}!`)
    : tr(`تم رفض المندوب ${c.name}`, `Rejected courier ${c.name}`), status === 'approved' ? 'success' : 'warning');
}

function renderAdminOrders() {
  const search = adminOrderSearch.trim().toLowerCase();
  const filtered = state.orders.filter(o => {
    if (adminOrderFilter !== 'all' && o.status !== adminOrderFilter) return false;
    if (search) {
      const hay = `${o.id} ${o.receiverName} ${o.receiverPhone} ${o.pickupGov} ${o.dropoffGov} ${o.details}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${tr('جميع الشحنات والمتابعة', 'All Shipments Supervision')}</h3>
      </div>
      <div class="filter-row">
        <input class="form-control" style="max-width:260px;" placeholder="${tr('بحث برقم الشحنة أو الاسم...', 'Search code, receiver, city...')}" value="${esc(adminOrderSearch)}" oninput="adminOrderSearch=this.value;renderAdminOrdersTableOnly();" />
        <select class="form-control" style="max-width:190px;" onchange="adminOrderFilter=this.value;render();">
          <option value="all" ${adminOrderFilter === 'all' ? 'selected' : ''}>${tr('كل الحالات', 'All Statuses')}</option>
          ${['pending', 'accepted', 'picked_up', 'on_the_way', 'delivered', 'cancelled'].map(s => `<option value="${s}" ${adminOrderFilter === s ? 'selected' : ''}>${t(s)}</option>`).join('')}
        </select>
      </div>
      <div id="admin-orders-table-wrap">${buildAdminOrdersTable(filtered)}</div>
    </div>
  `;
}

function renderAdminOrdersTableOnly() {
  const wrap = document.getElementById('admin-orders-table-wrap');
  if (!wrap) return;
  const search = adminOrderSearch.trim().toLowerCase();
  const filtered = state.orders.filter(o => {
    if (adminOrderFilter !== 'all' && o.status !== adminOrderFilter) return false;
    if (search) {
      const hay = `${o.id} ${o.receiverName} ${o.receiverPhone} ${o.pickupGov} ${o.dropoffGov} ${o.details}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
  wrap.innerHTML = buildAdminOrdersTable(filtered);
}

function buildAdminOrdersTable(orders) {
  if (!orders.length) return `<div class="empty-state">${tr('لا توجد شحنات مطابقة.', 'No matching shipments.')}</div>`;
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>${tr('رقم الشحنة', 'Code')}</th>
            <th>${tr('النوع والمسار', 'Type & Route')}</th>
            <th>${tr('العميل / المندوب', 'Client / Courier')}</th>
            <th>${tr('السعر / العمولة', 'Price / Fee')}</th>
            <th>${tr('الحالة', 'Status')}</th>
            <th>${tr('تفاصيل', 'View')}</th>
          </tr>
        </thead>
        <tbody>
          ${orders.map(o => {
            const cl = getUserById(o.clientId);
            const cr = o.courierId ? getUserById(o.courierId) : null;
            return `
              <tr>
                <td class="fw-800" style="direction:ltr;">${esc(o.id)}</td>
                <td>
                  <div>${getTypeInfo(o.type).icon} ${esc(typeLabel(o.type))}</div>
                  <div class="text-xs text-muted">${esc(o.pickupGov)} → ${esc(o.dropoffGov)}</div>
                </td>
                <td>
                  <div class="text-xs"><strong>${tr('عميل:', 'C:')}</strong> ${esc(cl ? cl.name : '—')}</div>
                  <div class="text-xs text-muted"><strong>${tr('مندوب:', 'D:')}</strong> ${esc(cr ? cr.name : '—')}</div>
                </td>
                <td>
                  <div class="fw-700">${fmtMoney(o.price)}</div>
                  <div class="text-xs" style="color:var(--lime);">${tr('عمولة:', 'Fee:')} ${fmtMoney(o.commissionAmount)} (${o.commissionPct}%)</div>
                </td>
                <td><span class="badge badge-${o.status}">${t(o.status)}</span></td>
                <td><button class="btn btn-outline btn-sm" onclick="openAdminOrderModal('${esc(o.id)}')">${tr('عرض', 'View')}</button></td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function openAdminOrderModal(orderId) {
  const o = state.orders.find(x => x.id === orderId);
  if (!o) return;
  const approvedCouriers = state.users.filter(u => u.role === 'courier' && u.status === 'approved');
  openModal({
    title: `${tr('تفاصيل الشحنة', 'Order Details')} ${esc(o.id)}`,
    bodyHtml: `
      ${renderTimeline(o.status)}
      <div class="route-box mt-3">
        <div class="route-line"><span class="dot-from"></span><div><strong>${tr('من:', 'From:')}</strong> ${esc(o.pickupGov)} — ${esc(o.pickupAddress)}</div></div>
        <div class="route-line"><span class="dot-to"></span><div><strong>${tr('إلى:', 'To:')}</strong> ${esc(o.dropoffGov)} — ${esc(o.dropoffAddress)}</div></div>
      </div>
      <div class="form-grid cols-2 mt-3 text-sm">
        <div><strong>${tr('المستلم:', 'Receiver:')}</strong> ${esc(o.receiverName)} (${esc(o.receiverPhone)})</div>
        <div><strong>${tr('الدفع:', 'Payment:')}</strong> ${t(o.paymentMethod)} ${o.transferRef ? `(${esc(o.transferRef)})` : ''}</div>
        <div><strong>${tr('السعر:', 'Price:')}</strong> ${fmtMoney(o.price)} (${o.weight} ${tr('كجم', 'kg')})</div>
        <div><strong>${tr('العمولة:', 'Fee:')}</strong> ${fmtMoney(o.commissionAmount)} • <strong>${tr('المندوب:', 'Courier:')}</strong> ${fmtMoney(o.courierShare)}</div>
      </div>
      <div class="text-sm mt-2"><strong>${tr('التفاصيل:', 'Details:')}</strong> ${esc(o.details)} ${o.notes ? `| ${esc(o.notes)}` : ''}</div>
      <div class="mt-3">${renderProofStrip(o) || `<div class="text-xs text-muted">${tr('لم تُرفع صور إثبات بعد.', 'No proof photos uploaded yet.')}</div>`}</div>

      <div class="form-grid cols-2 mt-3">
        <div class="form-group">
          <label class="form-label">${tr('تعيين مندوب معتمد', 'Assign Approved Courier')}</label>
          <select id="ao-courier" class="form-control">
            <option value="">— ${tr('غير معين', 'Unassigned')} —</option>
            ${approvedCouriers.map(c => `<option value="${esc(c.id)}" ${o.courierId === c.id ? 'selected' : ''}>${esc(c.name)} (${esc(c.vehicleType)})</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">${tr('تغيير الحالة', 'Override Status')}</label>
          <select id="ao-status" class="form-control">
            ${['pending', 'accepted', 'picked_up', 'on_the_way', 'delivered', 'cancelled'].map(s => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${t(s)}</option>`).join('')}
          </select>
        </div>
      </div>
    `,
    footerHtml: `
      <button class="btn btn-outline" onclick="closeModal()">${tr('إغلاق', 'Close')}</button>
      <button class="btn btn-primary" onclick="saveAdminOrderUpdate('${esc(o.id)}')">${tr('حفظ التعديلات', 'Save Changes')}</button>
    `
  });
}

function saveAdminOrderUpdate(orderId) {
  const o = state.orders.find(x => x.id === orderId);
  if (!o) return;
  const newCourier = document.getElementById('ao-courier').value || null;
  const newStatus = document.getElementById('ao-status').value;
  o.courierId = newCourier;
  o.status = newStatus;
  persist();
  closeModal();
  render();
  showToast(tr('تم تحديث الشحنة بنجاح', 'Order updated'), 'success');
}

function renderAdminClients(clients) {
  return `
    <div class="card">
      <div class="card-header"><h3 class="card-title">${tr('قائمة العملاء', 'Registered Clients')} (${clients.length})</h3></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${tr('الاسم', 'Name')}</th>
              <th>${tr('الهاتف والبريد', 'Contact')}</th>
              <th>${tr('المدينة', 'City')}</th>
              <th>${tr('عدد الشحنات', 'Orders')}</th>
              <th>${tr('إجمالي الصرف', 'Total Spent')}</th>
            </tr>
          </thead>
          <tbody>
            ${clients.map(cl => {
              const ords = state.orders.filter(o => o.clientId === cl.id);
              const spent = ords.filter(o => o.status !== 'cancelled').reduce((a, b) => a + Number(b.price), 0);
              return `
                <tr>
                  <td class="fw-700">${esc(cl.name)}</td>
                  <td>${esc(cl.phone)}<div class="text-xs text-muted">${esc(cl.email || '—')}</div></td>
                  <td>${esc(cl.city)}</td>
                  <td>${ords.length}</td>
                  <td class="fw-700" style="color:var(--navy);">${fmtMoney(spent)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminSettings() {
  const s = state.settings;
  const logoSrc = s.logoDataUrl || DEMO_ASSETS.logo;
  const exPrice = 200;
  const exFee = ((exPrice * s.commissionPct) / 100).toFixed(2);
  const exNet = (exPrice - exFee).toFixed(2);

  return `
    <div class="dash-grid cols-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">💰 ${tr('إعدادات العمولة والمحفظة', 'Commission & Wallet Settings')}</h3></div>
        <form onsubmit="saveAdminFinance(event)" class="form-grid">
          <div class="form-group">
            <label class="form-label">${tr('نسبة عمولة المنصة (%)', 'Platform Commission (%)')}</label>
            <input id="set-comm" type="number" min="0" max="60" step="0.5" class="form-control" value="${s.commissionPct}" oninput="updateCommPreview(this.value)" />
            <div class="flex gap-1 mt-1 flex-wrap">
              ${[10, 15, 20, 25].map(p => `<button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('set-comm').value=${p};updateCommPreview(${p});">${p}%</button>`).join('')}
            </div>
            <div class="text-xs mt-1" id="comm-preview" style="color:var(--navy);font-weight:700;">
              ${tr(`مثال شحنة بـ 200 ج.م ← عمولة الإدارة: ${exFee} ج.م | صافي المندوب: ${exNet} ج.م`, `Example 200 EGP order → Admin: ${exFee} EGP | Courier: ${exNet} EGP`)}
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">${tr('رقم فودافون كاش / المحفظة الإلكترونية', 'Vodafone Cash / Mobile Wallet Number')}</label>
            <input id="set-vf" class="form-control" required value="${esc(s.vodafoneCash)}" style="direction:ltr;text-align:start;" />
          </div>

          <div class="form-group">
            <label class="form-label">${tr('حساب إنستاباي (InstaPay)', 'InstaPay Account')}</label>
            <input id="set-ip" class="form-control" required value="${esc(s.instapay)}" style="direction:ltr;text-align:start;" />
          </div>

          <div class="form-group">
            <label class="form-label">${tr('اسم صاحب الحساب', 'Account Holder Name')}</label>
            <input id="set-holder" class="form-control" required value="${esc(s.walletHolder)}" />
          </div>

          <button type="submit" id="btn-save-finance" class="btn btn-success w-full">${tr('حفظ إعدادات العمولة والتحويل', 'Save Finance Settings')}</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">🎨 ${tr('شعار الشركة وإعدادات النسخة', 'Company Logo & App Data')}</h3></div>
        <div class="logo-editor-box mb-3">
          <img src="${esc(logoSrc)}" alt="Company logo" />
          <div style="flex:1;min-width:180px;">
            <div class="fw-700 text-sm mb-2">${tr('شعار Trasco Express (يظهر في الهيدر والدخول)', 'Company Logo (shown in header & login)')}</div>
            <div class="flex gap-2 flex-wrap">
              <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                📤 ${tr('رفع شعار جديد', 'Upload New Logo')}
                <input type="file" accept="image/*" class="hidden" onchange="uploadBrandLogo(this)" />
              </label>
              <button type="button" class="btn btn-outline btn-sm" onclick="resetBrandLogo()">${tr('استعادة الافتراضي', 'Reset Default')}</button>
            </div>
          </div>
        </div>

        <h4 class="text-sm fw-800 mb-2" style="color:var(--navy);">${tr('تعديل أسعار أنواع الشحن (ج.م)', 'Edit Base Shipment Rates (EGP)')}</h4>
        <form onsubmit="saveShipmentRates(event)" class="form-grid">
          ${Object.values(s.shipmentTypes).map(tp => `
            <div class="pay-row" style="gap:0.5rem;">
              <div class="text-xs fw-700" style="min-width:120px;">${tp.icon} ${state.lang === 'ar' ? esc(tp.ar) : esc(tp.en)}</div>
              <div class="flex gap-1 items-center">
                <span class="text-xs text-muted">${tr('أساسي', 'Base')}</span>
                <input id="rate-base-${tp.id}" type="number" class="form-control" style="width:74px;padding:0.35rem;" value="${tp.basePrice}" />
                <span class="text-xs text-muted">${tr('/كجم', '/kg')}</span>
                <input id="rate-kg-${tp.id}" type="number" class="form-control" style="width:60px;padding:0.35rem;" value="${tp.perKg}" />
              </div>
            </div>
          `).join('')}
          <button type="submit" class="btn btn-teal w-full">${tr('تحديث الأسعار', 'Update Rates')}</button>
        </form>

        <div class="flex gap-2 flex-wrap mt-4 pt-3" style="border-top:1px solid var(--border);padding-top:0.85rem;">
          <button type="button" class="btn btn-outline btn-sm" onclick="exportBackupJson()">⬇️ ${tr('تصدير نسخة JSON', 'Export JSON Backup')}</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="resetDemoData()">🔄 ${tr('إعادة ضبط البيانات التجريبية', 'Reset Demo Data')}</button>
        </div>
      </div>
    </div>
  `;
}

function updateCommPreview(val) {
  const pct = Math.max(0, Math.min(60, Number(val) || 0));
  const fee = ((200 * pct) / 100).toFixed(2);
  const net = (200 - fee).toFixed(2);
  const el = document.getElementById('comm-preview');
  if (el) {
    el.textContent = tr(
      `مثال شحنة بـ 200 ج.م ← عمولة الإدارة: ${fee} ج.م | صافي المندوب: ${net} ج.م`,
      `Example 200 EGP order → Admin: ${fee} EGP | Courier: ${net} EGP`
    );
  }
}

function saveAdminFinance(e) {
  e.preventDefault();
  state.settings.commissionPct = Math.max(0, Math.min(60, Number(document.getElementById('set-comm').value) || 0));
  state.settings.vodafoneCash = document.getElementById('set-vf').value.trim();
  state.settings.instapay = document.getElementById('set-ip').value.trim();
  state.settings.walletHolder = document.getElementById('set-holder').value.trim();
  persist();
  render();
  showToast(tr('تم حفظ نسبة العمولة وبيانات التحويل بنجاح!', 'Commission & payment settings saved!'), 'success');
}

function saveShipmentRates(e) {
  e.preventDefault();
  Object.keys(state.settings.shipmentTypes).forEach(id => {
    state.settings.shipmentTypes[id].basePrice = Math.max(0, Number(document.getElementById(`rate-base-${id}`).value) || 0);
    state.settings.shipmentTypes[id].perKg = Math.max(0, Number(document.getElementById(`rate-kg-${id}`).value) || 0);
  });
  persist();
  render();
  showToast(tr('تم تحديث أسعار الشحن!', 'Shipment rates updated!'), 'success');
}

async function uploadBrandLogo(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  state.settings.logoDataUrl = await readImageAsDataUrl(file, 260, 0.85);
  persist();
  render();
  showToast(tr('تم تغيير شعار الشركة بنجاح!', 'Company logo updated!'), 'success');
}

function resetBrandLogo() {
  state.settings.logoDataUrl = DEMO_ASSETS.logo;
  persist();
  render();
  showToast(tr('تمت استعادة شعار تراسكو الافتراضي', 'Default logo restored'));
}

function exportBackupJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `trasco-express-backup-${nowStamp().slice(0, 10)}.json`;
  a.click();
  showToast(tr('تم تنزيل نسخة احتياطية JSON', 'Backup JSON downloaded'), 'success');
}

function resetDemoData() {
  localStorage.removeItem(STORAGE_KEY);
  state = createSeedState();
  currentUser = state.users.find(u => u.id === 'admin-1');
  adminTab = 'overview';
  render();
  showToast(tr('تمت إعادة ضبط البيانات التجريبية', 'Demo data reset to defaults'), 'info');
}

function bindDynamicInputs() {
  if (currentScreen === 'client' && clientTab === 'new') {
    updateLivePrice();
  }
}

// Initial Boot
render();
