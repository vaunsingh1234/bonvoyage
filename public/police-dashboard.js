// Minimal Police Dashboard JS to connect with backend APIs
(function() {
  const API_BASE = '/api/v1';
  const DOCS_BASE = '/api/docs';

  // You should replace this with actual auth flow
  let accessToken = localStorage.getItem('police_access_token') || '';
  let currentUser = null;

  // Elements
  const pageTitleEl = document.getElementById('pageTitle');
  const lastUpdateEl = document.getElementById('lastUpdate');
  const activeTouristsEl = document.getElementById('activeTourists');
  const activeEmergenciesEl = document.getElementById('activeEmergencies');
  const safetyScoreEl = document.getElementById('safetyScore');
  const responseTimeEl = document.getElementById('responseTime');
  const alertsListEl = document.getElementById('alertsList');
  const emergenciesTableBody = document.getElementById('emergenciesTableBody');
  const touristsTableBody = document.getElementById('touristsTableBody');
  const geofencesTableBody = document.getElementById('geofencesTableBody');

  // Navigation
  const navLinks = document.querySelectorAll('.nav-link');
  const sections = document.querySelectorAll('.section');

  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const sectionId = link.getAttribute('data-section');

      navLinks.forEach(l => l.classList.remove('active'));
      link.classList.add('active');

      sections.forEach(section => section.classList.add('hidden'));
      document.getElementById(`${sectionId}-section`).classList.remove('hidden');

      switch (sectionId) {
        case 'dashboard':
          pageTitleEl.textContent = 'Dashboard Overview';
          break;
        case 'map':
          pageTitleEl.textContent = 'Live Map';
          break;
        case 'emergencies':
          pageTitleEl.textContent = 'Emergency Alerts';
          loadEmergencies();
          break;
        case 'tourists':
          pageTitleEl.textContent = 'Tourist Data';
          loadTourists();
          break;
        case 'geofences':
          pageTitleEl.textContent = 'Geofencing';
          loadGeofences();
          break;
      }
    });
  });

  // API helper
  async function api(path, options = {}) {
    const headers = options.headers || {};
    if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
    headers['Content-Type'] = 'application/json';

    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });

    if (res.status === 401) {
      alert('Unauthorized. Please login.');
      // TODO: redirect to login page
      throw new Error('Unauthorized');
    }

    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || 'API error');
    }

    return res.json();
  }

  function formatTimeAgo(date) {
    const d = new Date(date);
    const diff = (Date.now() - d.getTime()) / 1000; // seconds
    if (diff < 60) return `${Math.floor(diff)}s ago`;
    if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
    return d.toLocaleString();
  }

  // Dashboard load
  async function loadDashboard() {
    lastUpdateEl.textContent = new Date().toLocaleString();

    try {
      const metrics = await api('/dashboard/metrics');
      const alertsSummary = await api('/dashboard/alerts-summary');

      activeTouristsEl.textContent = metrics.totals.activeTourists || 0;
      activeEmergenciesEl.textContent = alertsSummary.activeEmergencies || 0;
      safetyScoreEl.textContent = Math.round(metrics.performance?.averageResponseTime ? 100 - (metrics.performance.averageResponseTime/60) : 80);
      responseTimeEl.textContent = metrics.performance?.averageResponseTime ? `${metrics.performance.averageResponseTime}s` : '—';

      renderActiveAlerts(alertsSummary.emergencies || []);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    }
  }

  function renderActiveAlerts(alerts) {
    if (!alerts || alerts.length === 0) {
      alertsListEl.innerHTML = '<div style="text-align:center;padding:2rem;color:#64748b">No active alerts</div>';
      return;
    }

    alertsListEl.innerHTML = alerts.map(a => `
      <div class="alert-item">
        <div class="alert-icon ${a.priority}"><i class="fas fa-bell"></i></div>
        <div class="alert-content">
          <div class="alert-title">${a.type} - ${a.tourist}</div>
          <div class="alert-meta">${a.location?.address || a.location?.latitude+','+a.location?.longitude} • ${new Date(a.createdAt).toLocaleString()}</div>
        </div>
        <span class="alert-status status-${a.status.toLowerCase()}">${a.status}</span>
      </div>
    `).join('');
  }

  // Emergencies list
  async function loadEmergencies() {
    try {
      const data = await api('/emergency?activeOnly=true&limit=50');
      emergenciesTableBody.innerHTML = data.data.map(e => `
        <tr>
          <td>${e.id}</td>
          <td>${e.type}</td>
          <td>${e.tourist?.fullName || e.tourist?.name || '-'}</td>
          <td>${e.location?.address || (e.location?.latitude+','+e.location?.longitude)}</td>
          <td>${e.priority}</td>
          <td>${e.status}</td>
          <td>${new Date(e.createdAt).toLocaleString()}</td>
          <td>
            <button class="btn btn-secondary" onclick="acknowledge('${e.id}')">Ack</button>
            <button class="btn btn-primary" onclick="dispatch('${e.id}')">Dispatch</button>
            <button class="btn btn-danger" onclick="resolveEmergency('${e.id}')">Resolve</button>
          </td>
        </tr>
      `).join('');
    } catch (err) {
      console.error('Failed to load emergencies:', err);
    }
  }

  // Tourists list
  async function loadTourists() {
    try {
      const data = await api('/tourists?limit=50');
      const items = data.data || [];
      touristsTableBody.innerHTML = items.map(t => `
        <tr>
          <td>${t.id}</td>
          <td>${t.firstName} ${t.lastName}</td>
          <td>${t.phone || '-'}</td>
          <td>${t.currentLatitude && t.currentLongitude ? t.currentLatitude+','+t.currentLongitude : '-'}</td>
          <td>${t.safetyScore?.current ?? '-'}</td>
          <td>${t.status}</td>
          <td>${t.lastLocationUpdate ? formatTimeAgo(t.lastLocationUpdate) : '-'}</td>
          <td>
            <button class="btn btn-secondary" onclick="viewTourist('${t.id}')">View</button>
          </td>
        </tr>
      `).join('');
    } catch (err) {
      console.error('Failed to load tourists:', err);
    }
  }

  // Geofences list
  async function loadGeofences() {
    try {
      const data = await api('/geofencing');
      const items = data || [];
      geofencesTableBody.innerHTML = items.map(g => `
        <tr>
          <td>${g.name}</td>
          <td>${g.type}</td>
          <td>${g.shape}</td>
          <td>${g.district}</td>
          <td>${g.isActive ? 'Active' : 'Inactive'}</td>
          <td>${new Date(g.createdAt).toLocaleString()}</td>
          <td>
            <button class="btn btn-secondary" onclick="toggleGeofence('${g.id}')">Toggle</button>
            <button class="btn btn-danger" onclick="deleteGeofence('${g.id}')">Delete</button>
          </td>
        </tr>
      `).join('');
    } catch (err) {
      console.error('Failed to load geofences:', err);
    }
  }

  // Actions
  window.acknowledge = async function(id) {
    try {
      await api(`/emergency/${id}/acknowledge`, { method: 'PUT' });
      loadEmergencies();
    } catch (err) { console.error(err); }
  }

  window.dispatch = async function(id) {
    try {
      await api(`/emergency/${id}/dispatch`, {
        method: 'PUT',
        body: JSON.stringify({ responders: [] })
      });
      loadEmergencies();
    } catch (err) { console.error(err); }
  }

  window.resolveEmergency = async function(id) {
    try {
      await api(`/emergency/${id}/resolve`, {
        method: 'PUT',
        body: JSON.stringify({ resolution: 'Resolved via dashboard' })
      });
      loadEmergencies();
    } catch (err) { console.error(err); }
  }

  window.toggleGeofence = async function(id) {
    try {
      await api(`/geofencing/${id}/toggle-status`, { method: 'PUT' });
      loadGeofences();
    } catch (err) { console.error(err); }
  }

  window.deleteGeofence = async function(id) {
    try {
      await api(`/geofencing/${id}`, { method: 'DELETE' });
      loadGeofences();
    } catch (err) { console.error(err); }
  }

  window.viewTourist = async function(id) {
    try {
      const tourist = await api(`/tourists/${id}`);
      alert(`Tourist: ${tourist.fullName}\nPhone: ${tourist.phone}\nStatus: ${tourist.status}`);
    } catch (err) { console.error(err); }
  }

  window.refreshData = function() {
    loadDashboard();
    loadEmergencies();
    loadGeofences();
  }

  // Basic map init (Leaflet)
  let map, touristLayer, geofenceLayer;

  function initMap() {
    map = L.map('map').setView([26.2006, 92.9376], 6); // Northeast India default

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    touristLayer = L.layerGroup().addTo(map);
    geofenceLayer = L.layerGroup().addTo(map);
  }

  window.toggleMapLayer = function(layer) {
    if (layer === 'tourists') {
      if (map.hasLayer(touristLayer)) map.removeLayer(touristLayer); else map.addLayer(touristLayer);
    }
    if (layer === 'geofences') {
      if (map.hasLayer(geofenceLayer)) map.removeLayer(geofenceLayer); else map.addLayer(geofenceLayer);
    }
  }

  async function loadMapData() {
    try {
      const data = await api('/dashboard/map-data');
      
      touristLayer.clearLayers();
      (data.tourists || []).forEach(t => {
        if (t.latitude && t.longitude) {
          const marker = L.circleMarker([t.latitude, t.longitude], {
            radius: 6,
            color: '#3b82f6',
            fillColor: '#93c5fd',
            fillOpacity: 0.8,
          }).bindPopup(`<strong>${t.name}</strong><br/>${t.latitude}, ${t.longitude}<br/>Status: ${t.status}`);
          touristLayer.addLayer(marker);
        }
      });

      geofenceLayer.clearLayers();
      (data.geofences || []).forEach(g => {
        if (g.shape === 'circle' && g.geometry?.center) {
          const circle = L.circle([g.geometry.center.lat, g.geometry.center.lng], {
            radius: g.geometry.radius || 500,
            color: '#ef4444',
            fillColor: '#fecaca',
            fillOpacity: 0.2,
          }).bindPopup(`<strong>${g.name}</strong><br/>${g.type}`);
          geofenceLayer.addLayer(circle);
        }
        if (g.shape === 'polygon' && Array.isArray(g.geometry?.coordinates)) {
          const latlngs = g.geometry.coordinates.map(c => [c.lat, c.lng]);
          const polygon = L.polygon(latlngs, {
            color: '#f59e0b',
            fillColor: '#fde68a',
            fillOpacity: 0.2,
          }).bindPopup(`<strong>${g.name}</strong><br/>${g.type}`);
          geofenceLayer.addLayer(polygon);
        }
      });
    } catch (err) {
      console.error('Failed to load map data:', err);
    }
  }

  // Socket.io real-time
  function initSocket() {
    try {
      const socket = io('/police-dashboard', { transports: ['websocket'] });
      socket.on('connect', () => {
        socket.emit('authenticate', {
          userId: currentUser?.id || 'unknown',
          role: currentUser?.role || 'officer',
          district: currentUser?.district || 'unknown',
          state: currentUser?.state || 'unknown',
        });
      });

      socket.on('emergency_alert', (msg) => {
        loadDashboard();
        loadEmergencies();
      });

      socket.on('tourist_location_update', (msg) => {
        loadMapData();
      });

      socket.on('geofence_update', (msg) => {
        loadGeofences();
        loadMapData();
      });
    } catch (err) {
      console.warn('Socket init failed:', err);
    }
  }

  // Init
  function init() {
    initMap();
    loadDashboard();
    loadEmergencies();
    loadGeofences();
    loadMapData();
    initSocket();
  }

  document.addEventListener('DOMContentLoaded', init);
})();

