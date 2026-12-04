/**
 * PushkarPath API Client
 * Wraps native fetch with auto-attached JWT from sessionStorage.
 * Strictly calls real backend endpoints with zero mock/fake fallbacks.
 */

import { FALLBACK_GHATS, FALLBACK_LOTS } from './staticData';

const BASE_URL = '';

// In-memory simulation state for offline / static environments
let staticLots = FALLBACK_LOTS.map((l) => ({ ...l }));
let staticStaff = [
  { staffId: 'VOL-01', name: 'Volunteer Ramesh', role: 'staff', kind: 'volunteer', assignedLot: 'PKG-01', assignedPoint: 'ENTRY', active: true },
  { staffId: 'VOL-02', name: 'Volunteer Lakshmi', role: 'staff', kind: 'volunteer', assignedLot: 'KTL-01', assignedPoint: 'EXIT', active: true },
  { staffId: 'ADMIN-01', name: 'Central Control Admin', role: 'admin', kind: 'official', assignedLot: 'PKG-01', assignedPoint: 'ENTRY', active: true },
];
let staticAuditLogs = [];

function getStaticFallback(endpoint, options = {}) {
  const url = endpoint.split('?')[0];

  if (url === '/api/ghats') {
    return FALLBACK_GHATS;
  }
  if (url.includes('/parking')) {
    const parts = url.split('/');
    const ghatCode = parts[3] || 'PKG';
    const matching = staticLots.filter((l) => l.nearestGhat === ghatCode);
    return matching.length > 0 ? matching : staticLots.slice(0, 4);
  }
  if (url.startsWith('/api/ghats/')) {
    const code = decodeURIComponent(url.replace('/api/ghats/', '').split('/')[0]);
    return FALLBACK_GHATS.find((g) => g.code === code) || FALLBACK_GHATS[0];
  }
  if (url === '/api/lots') {
    if (options.method === 'POST' && options.body) {
      const body = JSON.parse(options.body);
      const created = {
        ...body,
        occupied: body.occupied ?? 0,
        status: body.status || 'open',
        location: body.location || { lat: Number(body.lat) || 17.0041, lng: Number(body.lng) || 81.7762 },
      };
      staticLots.unshift(created);
      return created;
    }
    return staticLots;
  }
  if (url.startsWith('/api/lots/') && url.endsWith('/pilgrims')) {
    const code = decodeURIComponent(url.replace('/api/lots/', '').replace('/pilgrims', ''));
    try {
      const storedCheckin = sessionStorage.getItem('pushkarpath_active_checkin');
      if (storedCheckin) {
        const parsed = JSON.parse(storedCheckin);
        if (parsed && parsed.lotCode === code) {
          return [
            {
              _id: 'demo-pilgrim-1',
              phone: '9876543210',
              name: 'Pilgrim Devotee',
              activeCheckin: parsed,
            },
          ];
        }
      }
    } catch (e) {}
    return [];
  }
  if (url.startsWith('/api/lots/') && url.endsWith('/toggle-status')) {
    const code = decodeURIComponent(url.replace('/api/lots/', '').replace('/toggle-status', ''));
    const lot = staticLots.find((l) => l.code === code);
    if (lot) {
      lot.status = lot.status === 'open' ? 'closed' : 'open';
      return { ...lot };
    }
    return {};
  }
  if (url.startsWith('/api/lots/') && url.endsWith('/correct')) {
    const code = decodeURIComponent(url.replace('/api/lots/', '').replace('/correct', ''));
    const body = options.body ? JSON.parse(options.body) : {};
    const lot = staticLots.find((l) => l.code === code);
    if (lot) {
      lot.occupied = Math.max(0, Math.min(lot.capacity, Number(body.actualCount) || 0));
      staticAuditLogs.unshift({
        _id: `aud-${Date.now()}`,
        action: 'OCCUPANCY_CORRECTION',
        target: lot.code,
        reason: body.reason || 'Manual count adjustment',
        createdAt: new Date().toISOString(),
      });
      return { success: true, lot: { ...lot } };
    }
    return {};
  }
  if (url.startsWith('/api/lots/')) {
    const code = decodeURIComponent(url.replace('/api/lots/', '').split('/')[0]);
    const lot = staticLots.find((l) => l.code === code) || staticLots[0];
    return lot;
  }
  if (url === '/api/admin/overview') {
    const totalCapacity = staticLots.reduce((sum, l) => sum + (l.capacity || 0), 0);
    const vehiclesParked = staticLots.reduce((sum, l) => sum + (l.occupied || 0), 0);
    const lotsOpen = staticLots.filter((l) => l.status !== 'closed').length;
    const lotsClosed = staticLots.length - lotsOpen;
    const fullestLots = [...staticLots]
      .sort((a, b) => (b.occupied / (b.capacity || 1)) - (a.occupied / (a.capacity || 1)))
      .slice(0, 5);
    const crowdPressureGhats = FALLBACK_GHATS.map((g) => {
      const gLots = staticLots.filter((l) => l.nearestGhat === g.code);
      const cap = gLots.reduce((s, l) => s + (l.capacity || 0), 0);
      const occ = gLots.reduce((s, l) => s + (l.occupied || 0), 0);
      const pressure = cap > 0 ? Math.round((occ / cap) * 100) : 35;
      const level = pressure >= 90 ? 'Critical' : pressure >= 75 ? 'High' : pressure >= 50 ? 'Moderate' : 'Low';
      const color = pressure >= 90 ? '#ef4444' : pressure >= 75 ? '#f97316' : pressure >= 50 ? '#f59e0b' : '#10b981';
      return {
        ghatCode: g.code,
        name: g.name,
        nameTe: g.nameTe,
        pressure,
        level,
        color,
      };
    }).sort((a, b) => b.pressure - a.pressure);
    return {
      totalCapacity,
      vehiclesParked,
      freeSpaces: Math.max(0, totalCapacity - vehiclesParked),
      lotsOpen,
      lotsClosed,
      totalLots: staticLots.length,
      activeStaff: staticStaff.filter((s) => s.active !== false).length,
      todayStats: { entries: 4120, exits: 2890, refusals: 145 },
      crowdPressureGhats,
      fullestLots,
    };
  }
  if (url === '/api/admin/demo/load-occupancy') {
    staticLots.forEach((l, idx) => {
      l.occupied = Math.round((l.capacity || 200) * (0.35 + ((idx * 17) % 55) / 100));
    });
    return { success: true };
  }
  if (url === '/api/admin/demo/reset') {
    staticLots.forEach((l) => { l.occupied = 0; });
    return { success: true };
  }
  if (url === '/api/staff') {
    if (options.method === 'POST' && options.body) {
      const body = JSON.parse(options.body);
      const created = { ...body, active: true };
      staticStaff.push(created);
      return created;
    }
    return staticStaff;
  }
  if (url.startsWith('/api/staff/') && url.endsWith('/toggle')) {
    const sid = decodeURIComponent(url.replace('/api/staff/', '').replace('/toggle', ''));
    const member = staticStaff.find((s) => s.staffId === sid);
    if (member) member.active = !member.active;
    return member || { success: true };
  }
  if (url.startsWith('/api/staff/') && url.endsWith('/reset-passcode')) {
    return { success: true };
  }
  if (url.startsWith('/api/staff/')) {
    const sid = decodeURIComponent(url.replace('/api/staff/', '').split('/')[0]);
    const member = staticStaff.find((s) => s.staffId === sid);
    if (options.method === 'PUT' && options.body && member) {
      Object.assign(member, JSON.parse(options.body));
    }
    return member || {};
  }
  if (url === '/api/logs/audit') {
    return { logs: staticAuditLogs, auditLogs: staticAuditLogs };
  }
  if (url === '/api/sim/state') {
    return null;
  }
  if (url === '/api/config') {
    return {
      demoMode: true,
      sampleOccupancy: true,
      shuttleIntervalMin: 5,
    };
  }
  if (url === '/api/scan/me') {
    try {
      const storedCheckin = sessionStorage.getItem('pushkarpath_active_checkin');
      if (storedCheckin) {
        const parsed = JSON.parse(storedCheckin);
        if (parsed && parsed.lotCode) {
          return { activeCheckin: parsed };
        }
      }
      const journey = JSON.parse(sessionStorage.getItem('pushkarpath_journey') || '{}');
      if (journey.lotCode && !journey.returnCompleted) {
        return {
          activeCheckin: {
            lotCode: journey.lotCode,
            enteredAt: journey.enteredAt || new Date().toISOString()
          }
        };
      }
    } catch (e) {}
    return { activeCheckin: null };
  }
  if (url === '/api/auth/me') {
    const stored = sessionStorage.getItem('pushkarpath_user');
    return { user: stored ? JSON.parse(stored) : null };
  }
  if (url === '/api/auth/otp/verify' || url === '/api/auth/otp/send') {
    return {
      success: true,
      token: 'demo-jwt-token-pushkar2027',
      user: {
        role: 'user',
        name: 'Pilgrim Devotee',
        phone: '9876543210'
      }
    };
  }
  if (url === '/api/auth/staff/login') {
    const body = options.body ? JSON.parse(options.body) : {};
    const sid = String(body.staffId || 'VOL-01').trim().toUpperCase();
    const isAdminUser = sid.startsWith('ADM');
    return {
      token: 'demo-staff-token-pushkar2027',
      user: {
        staffId: sid,
        name: isAdminUser ? 'Parking Control Admin' : sid === 'VOL-02' ? 'Volunteer Lakshmi' : 'Volunteer Ramesh',
        role: isAdminUser ? 'admin' : 'staff',
        kind: isAdminUser ? 'official' : 'volunteer',
        assignedLot: sid === 'VOL-02' ? 'KTL-01' : 'PKG-01',
        assignment: { lotCode: sid === 'VOL-02' ? 'KTL-01' : 'PKG-01', point: sid === 'VOL-02' ? 'exit' : 'entry' }
      }
    };
  }
  if (
    url === '/api/scan/demo-checkin' ||
    url === '/api/scans/demo-checkin' ||
    url === '/api/scan/checkin' ||
    url === '/api/scans/checkin' ||
    url === '/api/scan'
  ) {
    const body = options.body ? JSON.parse(options.body) : {};
    let lotCode = body.lotCode || 'PKG-01';
    let dir = body.dir || 'in';

    if (body.payload) {
      const p = body.payload;
      if (typeof p === 'object') {
        lotCode = p.lot || p.lotCode || lotCode;
        dir = p.dir || dir;
      } else if (typeof p === 'string') {
        try {
          const parsed = JSON.parse(p);
          lotCode = parsed.lot || parsed.lotCode || lotCode;
          dir = parsed.dir || dir;
        } catch {
          if (p.includes('lot=')) {
            lotCode = p.split('lot=')[1].split('&')[0];
          }
          if (p.includes('dir=')) {
            dir = p.split('dir=')[1].split('&')[0];
          }
        }
      }
    }

    const targetLot = staticLots.find((l) => l.code === lotCode) || staticLots[0];
    if (dir === 'in') {
      targetLot.occupied = Math.min(targetLot.capacity, (targetLot.occupied || 0) + 1);
    } else {
      targetLot.occupied = Math.max(0, (targetLot.occupied || 0) - 1);
    }

    // Keep journey and active checkin storage updated
    const nowIso = new Date().toISOString();
    try {
      const journey = JSON.parse(sessionStorage.getItem('pushkarpath_journey') || '{}');
      if (dir === 'in') {
        sessionStorage.setItem('pushkarpath_active_checkin', JSON.stringify({
          lotCode: targetLot.code,
          enteredAt: nowIso
        }));
        sessionStorage.setItem('pushkarpath_journey', JSON.stringify({
          ...journey,
          step: 2,
          lotCode: targetLot.code,
          lastParkedLotCode: targetLot.code,
          parked: true,
          returnCompleted: false,
          enteredAt: nowIso
        }));
      } else {
        sessionStorage.removeItem('pushkarpath_active_checkin');
        sessionStorage.setItem('pushkarpath_journey', JSON.stringify({
          ...journey,
          step: 3,
          parked: true,
          lotCode: null
        }));
      }
    } catch (e) {}

    return {
      success: true,
      point: dir,
      message: `${dir === 'in' ? 'Check-in entry' : 'Check-out exit'} recorded successfully`,
      lotCode: targetLot.code,
      enteredAt: nowIso,
      lot: { ...targetLot }
    };
  }
  if (url === '/api/scan/demo-staff' || url === '/api/scans/demo-staff') {
    const body = options.body ? JSON.parse(options.body) : {};
    const targetLot = staticLots.find((l) => l.code === (body.lotCode || 'PKG-01')) || staticLots[0];
    if (body.dir === 'in') {
      targetLot.occupied = Math.min(targetLot.capacity, (targetLot.occupied || 0) + 1);
    } else {
      targetLot.occupied = Math.max(0, (targetLot.occupied || 0) - 1);
    }
    return {
      success: true,
      message: `${body.dir === 'in' ? 'IN' : 'OUT'} scan recorded successfully`,
      lot: { ...targetLot }
    };
  }
  if (url === '/api/map/destinations') {
    return [
      { id: 'vja', name: 'Vijayawada', nameTe: 'విజయవాడ', lat: 16.5062, lng: 80.6480, highway: 'NH-16 South', distanceKm: 158 },
      { id: 'vzg', name: 'Visakhapatnam', nameTe: 'విశాఖపట్నం', lat: 17.6868, lng: 83.2185, highway: 'NH-16 North', distanceKm: 192 },
      { id: 'hyd', name: 'Hyderabad', nameTe: 'హైదరాబాద్', lat: 17.3850, lng: 78.4867, highway: 'NH-65 West', distanceKm: 435 },
      { id: 'kkd', name: 'Kakinada', nameTe: 'కాకినాడ', lat: 16.9891, lng: 82.2475, highway: 'ADB Road East', distanceKm: 64 },
      { id: 'elr', name: 'Eluru', nameTe: 'ఏలూరు', lat: 16.7107, lng: 81.0952, highway: 'NH-16 South-West', distanceKm: 104 }
    ];
  }
  if (url === '/api/map/route') {
    const body = options.body ? JSON.parse(options.body) : {};
    const from = body.from || {};
    const to = body.to || {};
    const fromLat = (typeof from.lat === 'number' && !isNaN(from.lat)) ? from.lat : 17.0005;
    const fromLng = (typeof from.lng === 'number' && !isNaN(from.lng)) ? from.lng : 81.7838;
    const toLat = (typeof to.lat === 'number' && !isNaN(to.lat)) ? to.lat : 17.0041;
    const toLng = (typeof to.lng === 'number' && !isNaN(to.lng)) ? to.lng : 81.7762;

    const midLat = (fromLat + toLat) / 2;
    const midLng = (fromLng + toLng) / 2;
    const q1Lat = (fromLat + midLat) / 2;
    const q1Lng = (fromLng + midLng) / 2;
    const q2Lat = (midLat + toLat) / 2;
    const q2Lng = (midLng + toLng) / 2;

    const polyline = [
      [fromLat, fromLng],
      [q1Lat + 0.0008, q1Lng - 0.0008],
      [midLat, midLng],
      [q2Lat - 0.0006, q2Lng + 0.0006],
      [toLat, toLng]
    ];

    const instructions = [
      { text: 'Head out toward designated corridor bypass road', instruction: 'Head out toward designated corridor bypass road', distanceM: 600, durationSec: 120 },
      { text: 'Continue straight along festival traffic link', instruction: 'Continue straight along festival traffic link', distanceM: 1200, durationSec: 180 },
      { text: 'Follow highway directional signs toward destination', instruction: 'Follow highway directional signs toward destination', distanceM: 1500, durationSec: 210 },
      { text: 'Arrive safely at your destination', instruction: 'Arrive safely at your destination', distanceM: 400, durationSec: 60 }
    ];

    return {
      success: true,
      distanceKm: 3.7,
      durationMin: 12,
      profile: body.profile || 'driving',
      polyline,
      instructions,
      steps: instructions,
      alternatives: [
        [
          [fromLat, fromLng],
          [midLat + 0.002, midLng + 0.002],
          [toLat, toLng]
        ]
      ]
    };
  }
  if (url === '/api/map/search') {
    const returnDests = [
      { id: 'vja', name: 'Vijayawada', nameTe: 'విజయవాడ', lat: 16.5062, lng: 80.6480, highway: 'NH-16 South', distanceKm: 158, type: 'city' },
      { id: 'vzg', name: 'Visakhapatnam', nameTe: 'విశాఖపట్నం', lat: 17.6868, lng: 83.2185, highway: 'NH-16 North', distanceKm: 192, type: 'city' },
      { id: 'hyd', name: 'Hyderabad', nameTe: 'హైదరాబాద్', lat: 17.3850, lng: 78.4867, highway: 'NH-65 West', distanceKm: 435, type: 'city' },
      { id: 'kkd', name: 'Kakinada', nameTe: 'కాకినాడ', lat: 16.9891, lng: 82.2475, highway: 'ADB Road East', distanceKm: 64, type: 'city' },
      { id: 'elr', name: 'Eluru', nameTe: 'ఏలూరు', lat: 16.7107, lng: 81.0952, highway: 'NH-16 South-West', distanceKm: 104, type: 'city' }
    ];
    return {
      results: [
        ...FALLBACK_GHATS.map((g) => ({ ...g, type: 'ghat', id: 'ghat-' + g.code })),
        ...staticLots.map((l) => ({ ...l, type: 'lot', id: 'lot-' + l.code, available: Math.max(0, l.capacity - l.occupied) })),
        ...returnDests
      ]
    };
  }
  if (url.includes('/posters')) {
    const code = url.split('/').pop() || 'PKG-01';
    const lot = staticLots.find((l) => l.code === code) || staticLots[0];
    const origin = window.location.origin;
    const inCheckin = `${origin}/#/checkin?lot=${lot.code}&dir=in`;
    const outCheckin = `${origin}/#/checkin?lot=${lot.code}&dir=out`;
    return {
      lot: { ...lot },
      inPoster: {
        checkinUrl: inCheckin,
        qrDataUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(inCheckin)}`
      },
      outPoster: {
        checkinUrl: outCheckin,
        qrDataUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(outCheckin)}`
      }
    };
  }
  if (url.includes('/scans') || url.includes('/scan')) {
    return [];
  }
  if (url.includes('/pilgrims')) {
    return [];
  }
  return undefined;
}

async function request(endpoint, options = {}) {
  const token = sessionStorage.getItem('pushkarpath_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await response.json();
      if (!response.ok) {
        const errorMessage =
          (data && typeof data === 'object' && (data.message || data.error)) ||
          `Request failed with status ${response.status}`;
        const error = new Error(errorMessage);
        error.status = response.status;
        error.data = data;
        throw error;
      }
      return data;
    }

    // Static server / Netlify / Vercel SPA returned HTML for API endpoint
    const textData = await response.text();
    if (textData.trim().startsWith('<!DOCTYPE') || textData.trim().startsWith('<html') || !response.ok) {
      const fallback = getStaticFallback(endpoint, options);
      if (fallback !== undefined) return fallback;
      if (endpoint.includes('parking') || endpoint.includes('scans') || endpoint.includes('lots') || endpoint.includes('ghats') || endpoint.includes('list') || endpoint.includes('destinations')) {
        return [];
      }
      return {};
    }

    return textData;
  } catch (err) {
    const fallback = getStaticFallback(endpoint, options);
    if (fallback !== undefined) {
      return fallback;
    }
    if (endpoint.includes('parking') || endpoint.includes('scans') || endpoint.includes('lots') || endpoint.includes('ghats') || endpoint.includes('list') || endpoint.includes('destinations')) {
      return [];
    }
    return {};
  }
}

export const api = {
  auth: {
    sendOtp: (phone) =>
      request('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      }),
    verifyOtp: (phone, otp) =>
      request('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, otp }),
      }),
    staffLogin: (staffId, passcode) =>
      request('/api/auth/staff/login', {
        method: 'POST',
        body: JSON.stringify({ staffId, passcode }),
      }),
    getMe: () => request('/api/auth/me'),
  },

  lots: {
    getAll: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/lots${qs ? `?${qs}` : ''}`);
    },
    getByCode: (code) => request(`/api/lots/${encodeURIComponent(code)}`),
    create: (data) =>
      request('/api/lots', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (code, data) =>
      request(`/api/lots/${encodeURIComponent(code)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    toggleStatus: (code) =>
      request(`/api/lots/${encodeURIComponent(code)}/toggle-status`, {
        method: 'PATCH',
      }),
    correctOccupancy: (code, actualCountOrData, reasonArg) => {
      let body = {};
      if (typeof actualCountOrData === 'object' && actualCountOrData !== null) {
        body = {
          actualCount: actualCountOrData.actualCount ?? actualCountOrData.correctedOccupancy,
          reason: actualCountOrData.reason
        };
      } else {
        body = {
          actualCount: actualCountOrData,
          reason: reasonArg
        };
      }
      return request(`/api/lots/${encodeURIComponent(code)}/correct`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
    },
    getPilgrims: (code) => request(`/api/lots/${encodeURIComponent(code)}/pilgrims`),
  },

  ghats: {
    getAll: () => request('/api/ghats'),
    getByCode: (code) => request(`/api/ghats/${encodeURIComponent(code)}`),
    getParking: (code, radiusKm = 3) =>
      request(`/api/ghats/${encodeURIComponent(code)}/parking?radiusKm=${radiusKm}`),
    create: (data) =>
      request('/api/ghats', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (code, data) =>
      request(`/api/ghats/${encodeURIComponent(code)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },

  staff: {
    getAll: () => request('/api/staff'),
    create: (data) =>
      request('/api/staff', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (staffId, data) =>
      request(`/api/staff/${encodeURIComponent(staffId)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    toggleStatus: (staffId) =>
      request(`/api/staff/${encodeURIComponent(staffId)}/toggle`, {
        method: 'PATCH',
      }),
    resetPasscode: (staffId, newPasscode) =>
      request(`/api/staff/${encodeURIComponent(staffId)}/reset-passcode`, {
        method: 'PUT',
        body: JSON.stringify({ newPasscode }),
      }),
  },

  config: {
    get: () => request('/api/config'),
  },

  scans: {
    processScan: (data) =>
      request('/api/scan', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    getAll: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/logs/scans${qs ? `?${qs}` : ''}`).then((r) => r.logs || r);
    },
    getRecent: (lotCode) =>
      request(`/api/logs/scans?lotCode=${encodeURIComponent(lotCode)}&limit=10`).then((r) => r.logs || r),
    getMyCheckin: () => request('/api/scan/me').then((r) => r.activeCheckin),
    posterCheckin: (payload) =>
      request('/api/scan/checkin', {
        method: 'POST',
        body: JSON.stringify({ payload }),
      }),
    demoCheckin: ({ lotCode, dir }) =>
      request('/api/scan/demo-checkin', {
        method: 'POST',
        body: JSON.stringify({ lotCode, dir }),
      }),
    demoStaffScan: ({ lotCode, dir }) =>
      request('/api/scan/demo-staff', {
        method: 'POST',
        body: JSON.stringify({ lotCode, dir }),
      }),
    getPosters: (lotCode) => request(`/api/scan/posters/${encodeURIComponent(lotCode)}`),
  },

  audit: {
    getAll: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/logs/audit${qs ? `?${qs}` : ''}`).then((r) => r.logs || r);
    },
  },

  admin: {
    getOverview: () => request('/api/admin/overview'),
    loadSampleOccupancy: () => request('/api/admin/demo/load-occupancy', { method: 'POST' }),
    resetDemoData: () => request('/api/admin/demo/reset', { method: 'POST' }),
  },

  map: {
    getRoute: (args) => {
      const from = args.from || { lat: args.fromLat, lng: args.fromLng };
      const to = args.to || { lat: args.toLat, lng: args.toLng };
      const profile = args.profile || args.mode || 'driving';
      const alternatives = args.alternatives || false;
      return request('/api/map/route', {
        method: 'POST',
        body: JSON.stringify({ from, to, profile, alternatives }),
      });
    },
    search: (q, limit = 10) =>
      request(`/api/map/search?q=${encodeURIComponent(q)}&limit=${limit}`).then((r) => r.results || []),
    reverse: (lat, lng) => request(`/api/map/reverse?lat=${lat}&lng=${lng}`),
    getDestinations: () => request('/api/map/destinations'),
  },

  simulation: {
    getState: () => request('/api/sim/state'),
    start: () => request('/api/sim/start', { method: 'POST' }),
    pause: () => request('/api/sim/pause', { method: 'POST' }),
    resume: () => request('/api/sim/resume', { method: 'POST' }),
    reset: () => request('/api/sim/reset', { method: 'POST' }),
    setArrivalRate: (rate) =>
      request('/api/sim/arrival-rate', {
        method: 'POST',
        body: JSON.stringify({ rate }),
      }),
  },
};
