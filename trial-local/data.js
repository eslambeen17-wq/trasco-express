// Trasco Express — تراسكو إكسبريس
// Data store, sample documents (clearly labeled DEMO), pricing engine & localStorage persistence

const STORAGE_KEY = 'trasco_express_state_v1';

// Generates crisp SVG mock document cards labeled clearly as DEMO SAMPLE
function makeDemoDocSvg(titleAr, titleEn, accent, lines) {
  const rows = lines.map((l, idx) =>
    `<text x="36" y="${122 + idx * 28}" fill="#1b2c4e" font-size="14" font-family="Arial, sans-serif" font-weight="600">${l}</text>`
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="260" viewBox="0 0 440 260">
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
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const DEMO_ASSETS = {
  logo: 'assets/logo.jpg',
  selfie: 'assets/selfie.jpg',
  bike: 'assets/bike.jpg',
  pickup: 'assets/pickup.jpg',
  delivery: 'assets/delivery.jpg',
  idCard: makeDemoDocSvg('بطاقة رقم قومي', 'NATIONAL ID CARD', '#1b2c4e', [
    'Name: Sample Courier (Demo)',
    'ID No: 2990101-XXXX-XXXX',
    'City: Cairo / Egypt'
  ]),
  drivingLicense: makeDemoDocSvg('رخصة قيادة', 'DRIVING LICENSE', '#2a9cb4', [
    'Class: Motorcycle / Private',
    'License: DEMO-884210',
    'Valid Thru: 12 / 2029'
  ]),
  vehicleLicense: makeDemoDocSvg('رخصة المركبة', 'VEHICLE LICENSE', '#6ea832', [
    'Plate: DEMO • ط ر ق 482',
    'Type: Delivery Motorcycle',
    'Status: Active (Sample)'
  ])
};

const GOVERNORATES = [
  'القاهرة (Cairo)',
  'الجيزة (Giza)',
  'الإسكندرية (Alexandria)',
  'القليوبية (Qalyubia)',
  'الشرقية (Sharqia)',
  'الدقهلية (Dakahlia)',
  'الغربية (Gharbia)',
  'المنوفية (Monufia)',
  'الإسماعيلية (Ismailia)',
  'السويس (Suez)',
  'بورسعيد (Port Said)',
  'الفيوم (Fayoum)',
  'بني سويف (Beni Suef)',
  'المنيا (Minya)',
  'أسيوط (Assiut)',
  'سوهاج (Sohag)',
  'الأقصر (Luxor)',
  'أسوان (Aswan)'
];

const DEFAULT_SHIPMENT_TYPES = {
  city_light: {
    id: 'city_light',
    icon: '🛵',
    ar: 'طلبات خفيفة داخل المدينة',
    en: 'Light / Small City Orders',
    basePrice: 45,
    perKg: 8,
    maxHint: 'حتى 15 كجم',
    color: '#2a9cb4'
  },
  outside_city: {
    id: 'outside_city',
    icon: '🛣️',
    ar: 'خارج المدينة',
    en: 'Outside The City',
    basePrice: 95,
    perKg: 12,
    maxHint: 'أطراف وضواحي',
    color: '#df7a38'
  },
  car_delivery: {
    id: 'car_delivery',
    icon: '🚗',
    ar: 'دليفري عربية',
    en: 'Car Delivery',
    basePrice: 160,
    perKg: 15,
    maxHint: 'شحنات كبيرة أو حساسة',
    color: '#1b2c4e'
  },
  inter_gov: {
    id: 'inter_gov',
    icon: '🚚',
    ar: 'شحن بين المحافظات',
    en: 'Between Governorates',
    basePrice: 130,
    perKg: 18,
    maxHint: 'تغطية كل المحافظات',
    color: '#6ea832'
  }
};

function createSeedState() {
  return {
    lang: 'ar',
    settings: {
      commissionPct: 15,
      vodafoneCash: '01012345678',
      walletHolder: 'تراسكو إكسبريس - Trasco Express',
      instapay: 'trascoexpress@instapay',
      interGovSurcharge: 35,
      logoDataUrl: DEMO_ASSETS.logo,
      shipmentTypes: JSON.parse(JSON.stringify(DEFAULT_SHIPMENT_TYPES))
    },
    users: [
      {
        id: 'admin-1',
        role: 'admin',
        name: 'أحمد مدير تراسكو',
        phone: '01000000001',
        email: 'admin@trasco.eg',
        password: '123',
        city: 'القاهرة (Cairo)',
        address: 'المقر الرئيسي — مدينة نصر',
        createdAt: '2026-12-01'
      },
      {
        id: 'client-1',
        role: 'client',
        name: 'سارة محمد',
        phone: '01112223344',
        email: 'sara@demo.eg',
        password: '123',
        city: 'القاهرة (Cairo)',
        address: 'شارع عباس العقاد، مدينة نصر',
        createdAt: '2026-12-10'
      },
      {
        id: 'client-2',
        role: 'client',
        name: 'شركة النور للإلكترونيات',
        phone: '01223334455',
        email: 'alnour@demo.eg',
        password: '123',
        city: 'الجيزة (Giza)',
        address: 'المهندسين، شارع جامعة الدول',
        createdAt: '2026-12-12'
      },
      {
        id: 'courier-1',
        role: 'courier',
        name: 'محمد علي',
        phone: '01099887766',
        email: 'mohamed@demo.eg',
        password: '123',
        city: 'القاهرة (Cairo)',
        vehicleType: 'موتوسيكل / Motorcycle',
        plateNumber: 'ط ر ق 482',
        status: 'approved',
        rejectionReason: '',
        walletBalance: 408,
        totalEarned: 408,
        totalCommissionPaid: 72,
        completedCount: 3,
        rejectedOrderIds: [],
        docs: {
          selfie: DEMO_ASSETS.selfie,
          nationalId: DEMO_ASSETS.idCard,
          drivingLicense: DEMO_ASSETS.drivingLicense,
          vehiclePhoto: DEMO_ASSETS.bike,
          vehicleLicense: DEMO_ASSETS.vehicleLicense
        },
        createdAt: '2026-12-05'
      },
      {
        id: 'courier-2',
        role: 'courier',
        name: 'كريم حسن',
        phone: '01554443322',
        email: 'karim@demo.eg',
        password: '123',
        city: 'الجيزة (Giza)',
        vehicleType: 'سيارة / Car',
        plateNumber: 'س م أ 917',
        status: 'pending',
        rejectionReason: '',
        walletBalance: 0,
        totalEarned: 0,
        totalCommissionPaid: 0,
        completedCount: 0,
        rejectedOrderIds: [],
        docs: {
          selfie: DEMO_ASSETS.selfie,
          nationalId: DEMO_ASSETS.idCard,
          drivingLicense: DEMO_ASSETS.drivingLicense,
          vehiclePhoto: DEMO_ASSETS.bike,
          vehicleLicense: DEMO_ASSETS.vehicleLicense
        },
        createdAt: '2026-12-23'
      }
    ],
    orders: [
      {
        id: 'TRX-1001',
        clientId: 'client-1',
        courierId: null,
        type: 'city_light',
        pickupGov: 'القاهرة (Cairo)',
        pickupAddress: 'مدينة نصر، الحي السابع، عمارة 14',
        dropoffGov: 'القاهرة (Cairo)',
        dropoffAddress: 'مصر الجديدة، ميدان الكوربة، شقة 5',
        details: 'ملابس وشنطة هدية (قابلة للطي)',
        weight: 2,
        notes: 'الاتصال قبل الوصول بـ 10 دقائق',
        receiverName: 'منى خالد',
        receiverPhone: '01066554433',
        paymentMethod: 'vodafone_cash',
        transferRef: 'VF-782190',
        price: 61,
        commissionPct: 15,
        commissionAmount: 9.15,
        courierShare: 51.85,
        status: 'pending',
        pickupPhoto: null,
        deliveryPhoto: null,
        createdAt: '2026-12-24 09:15'
      },
      {
        id: 'TRX-1002',
        clientId: 'client-2',
        courierId: null,
        type: 'inter_gov',
        pickupGov: 'الجيزة (Giza)',
        pickupAddress: 'المهندسين، 28 شارع سوريا',
        dropoffGov: 'الإسكندرية (Alexandria)',
        dropoffAddress: 'سموحة، شارع فوزي معاذ، برج السلام',
        details: 'كرتونة قطع غيار كمبيوتر',
        weight: 5,
        notes: 'احذر قابل للكسر — يفضل تغليف إضافي',
        receiverName: 'طارق فتحي',
        receiverPhone: '01288776655',
        paymentMethod: 'instapay',
        transferRef: 'IP-554021',
        price: 255,
        commissionPct: 15,
        commissionAmount: 38.25,
        courierShare: 216.75,
        status: 'pending',
        pickupPhoto: null,
        deliveryPhoto: null,
        createdAt: '2026-12-24 10:02'
      },
      {
        id: 'TRX-1003',
        clientId: 'client-1',
        courierId: 'courier-1',
        type: 'outside_city',
        pickupGov: 'القاهرة (Cairo)',
        pickupAddress: 'المعادي، شارع 9 بجوار المترو',
        dropoffGov: 'الجيزة (Giza)',
        dropoffAddress: 'الشيخ زايد، بيفرلي هيلز، فيلا 22',
        details: 'مستندات رسمية وملفات شركة',
        weight: 1,
        notes: 'التسليم باليد للمستلم فقط',
        receiverName: 'عمرو سعيد',
        receiverPhone: '01199887711',
        paymentMethod: 'cash',
        transferRef: '',
        price: 107,
        commissionPct: 15,
        commissionAmount: 16.05,
        courierShare: 90.95,
        status: 'picked_up',
        pickupPhoto: DEMO_ASSETS.pickup,
        deliveryPhoto: null,
        createdAt: '2026-12-24 08:30'
      },
      {
        id: 'TRX-1004',
        clientId: 'client-2',
        courierId: 'courier-1',
        type: 'car_delivery',
        pickupGov: 'القاهرة (Cairo)',
        pickupAddress: 'التجمع الخامس، مول الداون تاون',
        dropoffGov: 'القاهرة (Cairo)',
        dropoffAddress: 'مدينة الشروق، الحي الثالث',
        details: 'شاشتين 27 بوصة داخل الكراتين الأصلية',
        weight: 8,
        notes: 'تم الدفع عبر إنستاباي',
        receiverName: 'حسام الدين',
        receiverPhone: '01033445566',
        paymentMethod: 'instapay',
        transferRef: 'IP-998123',
        price: 280,
        commissionPct: 15,
        commissionAmount: 42,
        courierShare: 238,
        status: 'delivered',
        pickupPhoto: DEMO_ASSETS.pickup,
        deliveryPhoto: DEMO_ASSETS.delivery,
        createdAt: '2026-12-23 15:40'
      },
      {
        id: 'TRX-1005',
        clientId: 'client-1',
        courierId: 'courier-1',
        type: 'outside_city',
        pickupGov: 'القاهرة (Cairo)',
        pickupAddress: 'وسط البلد، ميدان التحرير',
        dropoffGov: 'القليوبية (Qalyubia)',
        dropoffAddress: 'العبور، الحي الخامس، عمارة 9',
        details: 'مستلزمات مكتبية وكتب',
        weight: 6,
        notes: 'الاتصال قبل الوصول',
        receiverName: 'ياسر عبد الله',
        receiverPhone: '01522334411',
        paymentMethod: 'vodafone_cash',
        transferRef: 'VF-339102',
        price: 200,
        commissionPct: 15,
        commissionAmount: 30,
        courierShare: 170,
        status: 'delivered',
        pickupPhoto: DEMO_ASSETS.pickup,
        deliveryPhoto: DEMO_ASSETS.delivery,
        createdAt: '2026-12-22 13:20'
      }
    ],
    transactions: [
      {
        id: 'TX-201',
        orderId: 'TRX-1004',
        courierId: 'courier-1',
        gross: 280,
        commissionPct: 15,
        platformFee: 42,
        courierNet: 238,
        date: '2026-12-23 17:10'
      },
      {
        id: 'TX-202',
        orderId: 'TRX-1005',
        courierId: 'courier-1',
        gross: 200,
        commissionPct: 15,
        platformFee: 30,
        courierNet: 170,
        date: '2026-12-22 16:05'
      }
    ]
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.users || !parsed.orders || !parsed.settings) {
      return createSeedState();
    }
    return parsed;
  } catch (e) {
    return createSeedState();
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('localStorage save limit reached (large uploaded image)', e);
  }
}

function calculatePrice(settings, typeId, weightKg, pickupGov, dropoffGov) {
  const type = settings.shipmentTypes[typeId] || DEFAULT_SHIPMENT_TYPES.city_light;
  const w = Math.max(0.5, Number(weightKg) || 1);
  const weightFee = Math.round(w * Number(type.perKg));
  const crossGov = pickupGov && dropoffGov && pickupGov !== dropoffGov && typeId === 'inter_gov'
    ? Number(settings.interGovSurcharge || 0)
    : 0;
  const total = Math.round(Number(type.basePrice) + weightFee + crossGov);
  const commissionPct = Number(settings.commissionPct || 15);
  const commissionAmount = Number(((total * commissionPct) / 100).toFixed(2));
  const courierShare = Number((total - commissionAmount).toFixed(2));
  return {
    basePrice: Number(type.basePrice),
    weightFee,
    crossGov,
    total,
    commissionPct,
    commissionAmount,
    courierShare
  };
}
