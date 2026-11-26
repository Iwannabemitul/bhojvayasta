/**
 * BhojVayasta - Live Volunteer Courier Pickup Feed & Interactive Distance Map Logic
 * File: js/volunteer.js
 * 
 * Theme: Warm Editorial & Civic Logistics
 * Preserves 100% of Haversine distance math, BhojStore state & BroadcastChannel sync
 * Precision-anchored SVG pins with zero zoom drift and operational radius gating
 */

(function (global) {
  'use strict';

  let reliefMap = null;
  let courierMarker = null;
  let donorMarkerMap = new Map();
  let shelterMarkerList = [];
  let routeLayerGroup = null;
  let gpsAccuracyCircle = null;
  let donorRadarCircle = null;

  let courierCoords = { lat: 31.2554, lng: 75.7050 }; // LPU Campus / Phagwara Highway default
  let volunteerName = 'Arjun Mehta (Verified Courier)';
  let currentStatusFilter = 'all';
  let currentTypeFilter = 'all';
  let currentSortBy = 'nearest';
  let currentSearchQuery = '';
  let currentRadiusFilter = '50'; // Default: 50 km local operations radius
  let activeSelectedDispatchId = null;

  // Stored XSS Sanitization Utility
  const escapeHtml = (global.BhojStore && typeof global.BhojStore.escapeHtml === 'function')
    ? global.BhojStore.escapeHtml
    : function (str) {
        if (str === null || str === undefined) return '';
        return String(str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      };

  /**
   * WCAG 2.1 AA Accessible Dialog Focus Management:
   * Traps Tab focus inside modal dialog, dismisses on Escape, and restores focus.
   */
  function trapModalFocus(modalEl, onDismiss) {
    if (!modalEl) return;
    const previouslyFocused = document.activeElement;

    const focusableSelectors = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const focusableElements = Array.from(modalEl.querySelectorAll(focusableSelectors))
      .filter((el) => !el.disabled && el.offsetParent !== null);

    if (focusableElements.length > 0) {
      setTimeout(() => focusableElements[0].focus(), 50);
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        modalEl.removeEventListener('keydown', handleKeyDown);
        if (typeof onDismiss === 'function') onDismiss();
        if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
          previouslyFocused.focus();
        }
        return;
      }

      if (e.key === 'Tab') {
        const currentElements = Array.from(modalEl.querySelectorAll(focusableSelectors))
          .filter((el) => !el.disabled && el.offsetParent !== null);
        if (currentElements.length === 0) return;

        const first = currentElements[0];
        const last = currentElements[currentElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    }

    modalEl.addEventListener('keydown', handleKeyDown);
  }

  // ==========================================
  // 1. Haversine Distance Formula (km)
  // ==========================================
  function calculateDistanceKm(lat1, lon1, lat2, lon2) {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
    const R = 6371; // Earth radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return parseFloat((R * c).toFixed(1));
  }

  function estimateTravelTimeMinutes(distanceKm) {
    if (!distanceKm || distanceKm <= 0) return 3;
    return Math.max(3, Math.round(3 + distanceKm * 2.2));
  }

  // ==========================================
  // 2. High-Contrast Precision SVG Pin Generators
  // Tip is mathematically locked at bottom-center (15, 37) of 30x38 viewBox
  // ==========================================
  function getDonorSvgPin(status, foodType, isUrgent, isSelected, servings) {
    let pinColor = '#1B4332'; // Botanical forest green
    let innerIcon = `
      <g transform="translate(9, 8)" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M2 3v4a2 2 0 0 0 4 0V3M4 9v3M10 3v9M7 3h3" />
      </g>
    `;

    if (status === 'Available') {
      if (isUrgent) {
        pinColor = '#DC2626'; // High-alert crimson
        innerIcon = `
          <g transform="translate(9, 8)" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
            <circle cx="6" cy="6" r="5" />
            <polyline points="6 3.5 6 6 8 7.5" />
          </g>
        `;
      } else if (foodType && foodType.toLowerCase().includes('raw')) {
        pinColor = '#B45309'; // Warm amber ochre for raw produce
        innerIcon = `
          <g transform="translate(9, 8)" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
            <path d="M6 2c-1.5 0-3 1.5-3 3 0 3 4 6 4 6s4-3 4-6c0-1.5-1.5-3-3-3-1 0-1.5.5-2 1-.5-.5-1-1-2-1z" />
            <path d="M6 2V0.5" />
          </g>
        `;
      } else {
        pinColor = '#1B4332'; // Botanical forest green
      }
    } else if (status === 'In-Transit') {
      pinColor = '#2563EB'; // Royal logistic blue
      innerIcon = `
        <g transform="translate(8.5, 8.5)" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <rect x="1" y="2" width="7" height="6" rx="1" />
          <path d="M8 5h3l2 2v2h-5z" />
          <circle cx="3.5" cy="9.5" r="1.2" />
          <circle cx="10.5" cy="9.5" r="1.2" />
        </g>
      `;
    } else {
      pinColor = '#475569'; // Muted slate charcoal for delivered
      innerIcon = `
        <g transform="translate(9, 8)" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <polyline points="2.5 6 5 8.5 9.5 3.5" />
        </g>
      `;
    }

    const pulseRingHtml = (status === 'Available' && isUrgent) ? `<div class="urgent-pulse-ring"></div>` : '';
    const activeBadgeHtml = isSelected ? `<div class="bhoj-active-pin-badge">${servings} serv</div>` : '';
    const activeClass = isSelected ? 'active-route-pin' : '';

    return `
      <div class="bhoj-svg-pin-wrapper ${activeClass}">
        ${pulseRingHtml}
        ${activeBadgeHtml}
        <svg width="30" height="38" viewBox="0 0 30 38" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M15 37C15 37 28 24.5 28 14C28 6.82 22.18 1 15 1C7.82 1 2 6.82 2 14C2 24.5 15 37 15 37Z" fill="${pinColor}" stroke="#FFFFFF" stroke-width="1.8"/>
          <circle cx="15" cy="14" r="8.5" fill="rgba(255,255,255,0.2)"/>
          ${innerIcon}
        </svg>
      </div>
    `;
  }

  function getShelterSvgPin() {
    return `
      <div class="bhoj-svg-pin-wrapper">
        <svg width="30" height="38" viewBox="0 0 30 38" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M15 37C15 37 28 24.5 28 14C28 6.82 22.18 1 15 1C7.82 1 2 6.82 2 14C2 24.5 15 37 15 37Z" fill="#0284C7" stroke="#FFFFFF" stroke-width="1.8"/>
          <circle cx="15" cy="14" r="8.5" fill="rgba(255,255,255,0.2)"/>
          <g transform="translate(9.5, 8.5)" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
            <path d="M1 10V5l4.5-3.5L10 5v5"/>
            <path d="M3.5 10V6.5h4V10"/>
          </g>
        </svg>
      </div>
    `;
  }

  // ==========================================
  // 3. Map Initialization (Key-Free Enterprise CDN)
  // ==========================================
  function initReliefMap() {
    const mapEl = document.getElementById('relief-map');
    if (!mapEl || typeof L === 'undefined') return;

    try {
      reliefMap = L.map('relief-map', {
        center: [courierCoords.lat, courierCoords.lng],
        zoom: 12,
        zoomControl: true,
        scrollWheelZoom: true
      });

      // Key-Free Enterprise CDN: Esri World Street Map (No 403 blocks on file:/// or localhost)
      const primaryTiles = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &bull; Map &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 18
      });

      primaryTiles.on('tileerror', function (err) {
        if (err && err.tile && err.coords) {
          // Automatic mirror fallback
          err.tile.src = `https://tile.openstreetmap.de/${err.coords.z}/${err.coords.x}/${err.coords.y}.png`;
        }
      });

      primaryTiles.addTo(reliefMap);

      routeLayerGroup = L.layerGroup().addTo(reliefMap);

      createCourierMarker();
      plotShelterHubs();
      refreshDonorMarkers();

    } catch (e) {
      console.error('[BhojVolunteer] Failed to initialize relief map:', e);
    }
  }

  function createCourierMarker() {
    if (!reliefMap) return;

    // Circular Radar Beacon for Courier (Center-anchored at 16, 16)
    const courierIcon = L.divIcon({
      className: 'bhoj-courier-beacon',
      html: `
        <div class="courier-radar-ring"></div>
        <svg class="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/>
        </svg>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -16]
    });

    courierMarker = L.marker([courierCoords.lat, courierCoords.lng], {
      draggable: true,
      icon: courierIcon,
      zIndexOffset: 1000
    }).addTo(reliefMap);

    courierMarker.bindPopup(`
      <div class="text-xs space-y-1">
        <strong class="text-[#1D4ED8] font-bold">Your Courier Position</strong>
        <p class="text-[#525B55]">Drag this pin or click "Use Live GPS" to track local relief dispatches.</p>
      </div>
    `);

    courierMarker.on('drag', function (e) {
      const pos = e.target.getLatLng();
      courierCoords.lat = pos.lat;
      courierCoords.lng = pos.lng;
    });

    courierMarker.on('dragend', function (e) {
      const pos = e.target.getLatLng();
      courierCoords.lat = pos.lat;
      courierCoords.lng = pos.lng;

      if (gpsAccuracyCircle && reliefMap) {
        reliefMap.removeLayer(gpsAccuracyCircle);
        gpsAccuracyCircle = null;
      }

      const gpsCoordsText = document.getElementById('gps-coords-text');
      if (gpsCoordsText) {
        gpsCoordsText.textContent = `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)} • Custom Position (Dragged)`;
      }

      renderFeed();
      refreshDonorMarkers();

      if (activeSelectedDispatchId) {
        const item = global.BhojStore ? global.BhojStore.getDispatchById(activeSelectedDispatchId) : null;
        if (item) drawRoute(item);
      }

      if (global.BhojToast) {
        global.BhojToast.info(`Courier moved to [${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}]`);
      }
    });
  }

  function plotShelterHubs() {
    if (!reliefMap || !global.BhojStore) return;

    const shelters = global.BhojStore.getShelters();
    shelterMarkerList.forEach((m) => reliefMap.removeLayer(m));
    shelterMarkerList = [];

    // Filter shelters within relevant regional range (100 km) to prevent distant clutter
    const relevantShelters = shelters.filter((shelter) => {
      const dist = calculateDistanceKm(courierCoords.lat, courierCoords.lng, shelter.lat, shelter.lng);
      return currentRadiusFilter === 'all' || dist <= 85;
    });

    const displayShelters = relevantShelters.length > 0 ? relevantShelters : shelters;

    displayShelters.forEach((shelter) => {
      const shelterIcon = L.divIcon({
        className: 'bhoj-pin-divicon',
        html: getShelterSvgPin(),
        iconSize: [30, 38],
        iconAnchor: [15, 37],
        popupAnchor: [0, -37]
      });

      const marker = L.marker([shelter.lat, shelter.lng], { icon: shelterIcon }).addTo(reliefMap);

      marker.bindPopup(`
        <div class="space-y-1 text-xs">
          <div class="flex items-center justify-between gap-1">
            <span class="font-mono text-[10px] uppercase font-bold text-[#0284C7] px-1.5 py-0.5 bg-[#F0F9FF] border border-[#BAE6FD] rounded">
              ${shelter.category}
            </span>
            <span class="font-mono text-[9px] text-[#525B55]">${shelter.region || 'Regional Hub'}</span>
          </div>
          <h4 class="font-bold text-[#141E18] text-sm mt-1">${shelter.name}</h4>
          <p class="text-[#525B55]">${shelter.address}</p>
          <div class="pt-1 border-t border-[#DCD9D0] flex items-center justify-between text-[11px] font-mono">
            <span class="text-[#525B55]">Daily Demand:</span>
            <span class="text-[#1B4332] font-bold">${shelter.mealDemand} portions</span>
          </div>
        </div>
      `);

      shelterMarkerList.push(marker);
    });
  }

  function refreshDonorMarkers() {
    if (!reliefMap || !global.BhojStore) return;

    donorMarkerMap.forEach((m) => reliefMap.removeLayer(m));
    donorMarkerMap.clear();

    const dispatches = global.BhojStore.getDispatches();

    dispatches.forEach((item) => {
      const distanceToDonor = calculateDistanceKm(courierCoords.lat, courierCoords.lng, item.lat, item.lng);

      // Operational Proximity Gate (hides distant cross-state items e.g. Delhi to Jalandhar)
      if (currentRadiusFilter !== 'all' && distanceToDonor > parseFloat(currentRadiusFilter)) {
        return;
      }

      // Filter Gate: Status and Food Type
      if (currentStatusFilter !== 'all' && item.status.toLowerCase() !== currentStatusFilter.toLowerCase()) {
        return;
      }
      if (currentTypeFilter !== 'all' && item.foodType.toLowerCase() !== currentTypeFilter.toLowerCase()) {
        return;
      }

      const expiry = global.BhojStore.getExpiryStatus(item);
      const isUrgent = expiry.isUrgent && item.status === 'Available';
      const isSelected = item.id === activeSelectedDispatchId;

      // High-Contrast SVG Teardrop Pin (Tip mathematically anchored at 15, 37)
      const donorIcon = L.divIcon({
        className: 'bhoj-pin-divicon',
        html: getDonorSvgPin(item.status, item.foodType, isUrgent, isSelected, item.servings),
        iconSize: [30, 38],
        iconAnchor: [15, 37],
        popupAnchor: [0, -37]
      });

      const marker = L.marker([item.lat, item.lng], { icon: donorIcon }).addTo(reliefMap);

      marker.bindPopup(`
        <div class="space-y-2 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono font-bold text-[#141E18]">${item.id}</span>
            <span class="status-pill ${item.status === 'Available' ? 'status-available' : item.status === 'In-Transit' ? 'status-intransit' : 'status-delivered'} text-[10px] py-0.5 px-1.5">
              ${item.status}
            </span>
          </div>

          <div>
            <h4 class="font-bold text-[#141E18] text-sm">${escapeHtml(item.donorName)}</h4>
            <p class="text-[#525B55] text-[11px] truncate max-w-xs">${escapeHtml(item.address)}</p>
          </div>

          <div class="grid grid-cols-2 gap-1 p-2 rounded bg-[#F7F5F0] border border-[#DCD9D0] font-mono text-[11px]">
            <div>
              <span class="text-[#525B55]">Quantity:</span>
              <div class="text-[#141E18] font-bold">${item.servings} servings</div>
            </div>
            <div>
              <span class="text-[#525B55]">Distance:</span>
              <div class="text-[#1B4332] font-bold">${distanceToDonor} km</div>
            </div>
          </div>

          ${
            item.status === 'Available'
              ? `<button type="button" onclick="window.BhojVolunteerTriggerAccept('${item.id}')" class="w-full min-h-[44px] py-2 px-4 rounded text-xs font-semibold uppercase tracking-wider text-white bg-[#C84B31] hover:bg-[#A83820] cursor-pointer flex items-center justify-center">
                  I'll Pick This Up
                </button>`
              : item.status === 'In-Transit'
              ? `<button type="button" onclick="window.BhojVolunteerTriggerComplete('${item.id}')" class="w-full min-h-[44px] py-2 px-4 rounded text-xs font-semibold uppercase tracking-wider text-white bg-[#B45309] hover:bg-[#92400e] cursor-pointer flex items-center justify-center">
                  Mark as Delivered
                </button>`
              : `<div class="text-center text-[#525B55] font-mono text-[11px]">Delivered to ${escapeHtml(item.targetShelter || 'Shelter')}</div>`
          }
        </div>
      `);

      marker.on('click', function () {
        focusOnDispatch(item.id, false, true);
      });

      donorMarkerMap.set(item.id, marker);
    });

    if (activeSelectedDispatchId) {
      const selectedItem = global.BhojStore.getDispatchById(activeSelectedDispatchId);
      if (selectedItem) {
        drawRoute(selectedItem);
      } else {
        updateDynamicLegend();
      }
    } else {
      updateDynamicLegend();
    }
  }

  // ==========================================
  // 4. Routing (OSRM Real Street-Level Routing)
  // ==========================================
  async function drawRoute(dispatch) {
    if (!reliefMap || !routeLayerGroup || !global.BhojStore) return;

    routeLayerGroup.clearLayers();

    const shelters = global.BhojStore.getShelters();
    let targetShelter = null;

    if (dispatch.targetShelter) {
      targetShelter = shelters.find((s) => s.name.toLowerCase().includes(dispatch.targetShelter.toLowerCase().substring(0, 6)));
    }
    if (!targetShelter) {
      // Find nearest shelter geographically relative to the food donor
      let minShelterDist = Infinity;
      shelters.forEach((s) => {
        const d = calculateDistanceKm(dispatch.lat, dispatch.lng, s.lat, s.lng);
        if (d < minShelterDist) {
          minShelterDist = d;
          targetShelter = s;
        }
      });
    }

    if (!targetShelter) targetShelter = shelters[0];

    const courierPoint = [courierCoords.lat, courierCoords.lng];
    const donorPoint = [dispatch.lat, dispatch.lng];
    const shelterPoint = [targetShelter.lat, targetShelter.lng];

    let distCourierToDonor = calculateDistanceKm(courierCoords.lat, courierCoords.lng, dispatch.lat, dispatch.lng);
    let timeCourierToDonor = estimateTravelTimeMinutes(distCourierToDonor);
    let distDonorToShelter = calculateDistanceKm(dispatch.lat, dispatch.lng, targetShelter.lat, targetShelter.lng);

    let osrmSucceeded = false;

    // Real Street Routing via Public OSRM API (Free, high-speed, no API key needed)
    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${courierCoords.lng},${courierCoords.lat};${dispatch.lng},${dispatch.lat};${targetShelter.lng},${targetShelter.lat}?overview=full&geometries=geojson&steps=false`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const res = await fetch(osrmUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (data && data.code === 'Ok' && data.routes && data.routes.length > 0) {
          const route = data.routes[0];

          if (route.legs && route.legs.length >= 2) {
            const leg1 = route.legs[0];
            const leg2 = route.legs[1];

            distCourierToDonor = parseFloat((leg1.distance / 1000).toFixed(1));
            timeCourierToDonor = Math.max(3, Math.round(leg1.duration / 60));
            distDonorToShelter = parseFloat((leg2.distance / 1000).toFixed(1));

            if (route.geometry && route.geometry.coordinates) {
              const allCoords = route.geometry.coordinates.map((c) => [c[1], c[0]]);

              let splitIdx = 0;
              let minDistToDonor = Infinity;
              allCoords.forEach((pt, i) => {
                const d = Math.hypot(pt[0] - dispatch.lat, pt[1] - dispatch.lng);
                if (d < minDistToDonor) {
                  minDistToDonor = d;
                  splitIdx = i;
                }
              });

              const leg1Coords = allCoords.slice(0, splitIdx + 1);
              const leg2Coords = allCoords.slice(splitIdx);

              // Leg 1: Solid Royal Blue along real streets
              const leg1Line = L.polyline(leg1Coords.length > 1 ? leg1Coords : [courierPoint, donorPoint], {
                color: '#1D4ED8',
                weight: 4,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round'
              }).addTo(routeLayerGroup);

              // Leg 2: Dashed Terracotta along real streets with live animated flow
              const leg2Line = L.polyline(leg2Coords.length > 1 ? leg2Coords : [donorPoint, shelterPoint], {
                color: '#C84B31',
                weight: 4,
                opacity: 0.95,
                dashArray: '6, 8',
                className: 'animated-route-flow',
                lineCap: 'round',
                lineJoin: 'round'
              }).addTo(routeLayerGroup);

              const group = L.featureGroup([leg1Line, leg2Line]);
              reliefMap.fitBounds(group.getBounds(), { padding: [55, 55], maxZoom: 15 });
              osrmSucceeded = true;

              if (global.BhojTransitSimulator && typeof global.BhojTransitSimulator.loadRoute === 'function') {
                global.BhojTransitSimulator.loadRoute(allCoords);
              }
            }
          }
        }
      }
    } catch (err) {
      console.warn('[BhojVolunteer] OSRM routing unavailable, falling back to straight polylines:', err);
    }

    if (!osrmSucceeded) {
      // Fallback: Straight polylines
      const leg1Line = L.polyline([courierPoint, donorPoint], {
        color: '#1D4ED8',
        weight: 3.5,
        opacity: 0.9,
        dashArray: '6, 6',
        className: 'animated-route-flow'
      }).addTo(routeLayerGroup);

      const leg2Line = L.polyline([donorPoint, shelterPoint], {
        color: '#C84B31',
        weight: 3.5,
        opacity: 0.9,
        dashArray: '6, 6',
        className: 'animated-route-flow'
      }).addTo(routeLayerGroup);

      const group = L.featureGroup([leg1Line, leg2Line]);
      reliefMap.fitBounds(group.getBounds(), { padding: [55, 55], maxZoom: 14 });

      if (global.BhojTransitSimulator && typeof global.BhojTransitSimulator.loadRoute === 'function') {
        global.BhojTransitSimulator.loadRoute([courierPoint, donorPoint, shelterPoint]);
      }
    }

    const overlay = document.getElementById('route-summary-overlay');
    if (overlay) {
      document.getElementById('route-donor-name').textContent = dispatch.donorName;
      document.getElementById('route-courier-dist').textContent = `${distCourierToDonor} km`;
      document.getElementById('route-courier-time').textContent = `${timeCourierToDonor} mins`;
      document.getElementById('route-shelter-dist').textContent = `Donor to ${targetShelter.name}: ${distDonorToShelter} km`;

      const actionBtn = document.getElementById('btn-route-action');
      if (actionBtn) {
        if (dispatch.status === 'Available') {
          actionBtn.textContent = "I'll Pick This Up";
          actionBtn.className = 'btn-primary min-h-[44px] px-5 py-2 text-xs font-semibold uppercase tracking-wider shrink-0 cursor-pointer flex items-center justify-center';
          actionBtn.onclick = () => openShelterAssignModal(dispatch.id);
        } else if (dispatch.status === 'In-Transit') {
          actionBtn.textContent = 'Mark as Delivered';
          actionBtn.className = 'min-h-[44px] px-5 py-2 rounded text-xs font-semibold uppercase tracking-wider text-white bg-[#B45309] hover:bg-[#92400e] shrink-0 cursor-pointer flex items-center justify-center';
          actionBtn.onclick = () => completeDelivery(dispatch.id);
        } else {
          actionBtn.textContent = 'Delivered';
          actionBtn.className = 'btn-secondary min-h-[44px] px-5 py-2 text-xs font-semibold text-[#525B55] shrink-0 cursor-default flex items-center justify-center';
          actionBtn.onclick = null;
        }
      }

      overlay.classList.remove('hidden');
    }

    // Morph the Map Legend into Active Route Inspection Mode
    updateDynamicLegend(dispatch, targetShelter, distCourierToDonor, timeCourierToDonor, distDonorToShelter);
  }

  // ==========================================
  // 5. Context-Aware Dynamic Map Legend
  // ==========================================
  function updateDynamicLegend(selectedDispatch = null, targetShelter = null, distLeg1 = 0, timeLeg1 = 0, distLeg2 = 0) {
    const legendContent = document.getElementById('legend-content');
    if (!legendContent || !global.BhojStore) return;

    const dispatches = global.BhojStore.getDispatches();
    const shelters = global.BhojStore.getShelters();

    // Calculate counts respecting proximity radius
    const nearbyDispatches = dispatches.filter((d) => {
      const dist = calculateDistanceKm(courierCoords.lat, courierCoords.lng, d.lat, d.lng);
      return currentRadiusFilter === 'all' || dist <= parseFloat(currentRadiusFilter);
    });

    const countAvailable = nearbyDispatches.filter((d) => d.status === 'Available').length;
    const countInTransit = nearbyDispatches.filter((d) => d.status === 'In-Transit').length;
    const countDelivered = nearbyDispatches.filter((d) => d.status === 'Delivered').length;

    if (selectedDispatch) {
      // ACTIVE ROUTE INSPECTION MODE
      legendContent.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-center justify-between border-b border-[#DCD9D0] pb-1.5">
            <span class="font-bold text-[#141E18] uppercase tracking-wider flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-[#1B4332] animate-pulse"></span>
              Route Inspection
            </span>
            <button type="button" data-action="clear-route" onclick="window.BhojClearRouteSelection()" class="text-[10px] text-[#C84B31] hover:underline font-bold cursor-pointer">
              Clear Selection
            </button>
          </div>

          <div class="bg-[#FAF9F6] p-2 rounded border border-[#DCD9D0] space-y-1">
            <div class="flex items-center justify-between">
              <span class="font-mono font-bold text-[#141E18] text-[11px]">${selectedDispatch.id}</span>
              <span class="px-1.5 py-0.5 rounded text-[9px] font-bold ${
                selectedDispatch.status === 'Available' ? 'bg-[#E8F3EE] text-[#1B4332]' : 'bg-[#FEF3C7] text-[#B45309]'
              }">${selectedDispatch.status}</span>
            </div>
            <div class="font-bold text-[#141E18] text-xs truncate">${escapeHtml(selectedDispatch.donorName)}</div>
            <div class="text-[10px] text-[#525B55]">
              ${selectedDispatch.servings} serv (~${((selectedDispatch.servings * 0.45).toFixed(1))} kg) • ${selectedDispatch.storageTemp || 'Temp OK'}
            </div>
          </div>

          <div class="space-y-1.5 text-[10px]">
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-[#525B55]">
                <span class="w-2 h-2 rounded-full bg-[#1D4ED8]"></span>
                Courier to Donor:
              </span>
              <strong class="text-[#1D4ED8] font-mono">${distLeg1} km (${timeLeg1}m)</strong>
            </div>
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-[#525B55] truncate max-w-[170px]" title="${targetShelter ? targetShelter.name : 'Shelter'}">
                <span class="w-2 h-2 rounded-full bg-[#C84B31]"></span>
                Donor to ${targetShelter ? targetShelter.name : 'Shelter'}:
              </span>
              <strong class="text-[#C84B31] font-mono shrink-0">${distLeg2} km</strong>
            </div>
          </div>
        </div>
      `;

    } else {
      // NORMAL FILTER-AWARE MODE
      let filterLabel = 'VIEWING: ALL';
      if (currentStatusFilter === 'Available') filterLabel = `AVAILABLE (${countAvailable})`;
      else if (currentStatusFilter === 'In-Transit') filterLabel = `ON THE WAY (${countInTransit})`;
      else if (currentStatusFilter === 'Delivered') filterLabel = `DELIVERED (${countDelivered})`;
      else if (currentTypeFilter !== 'all') filterLabel = `${currentTypeFilter.toUpperCase()}`;

      const isAvailableDimmed = currentStatusFilter !== 'all' && currentStatusFilter !== 'Available';
      const isInTransitDimmed = currentStatusFilter !== 'all' && currentStatusFilter !== 'In-Transit';
      const isDeliveredDimmed = currentStatusFilter !== 'all' && currentStatusFilter !== 'Delivered';

      legendContent.innerHTML = `
        <div class="flex items-center justify-between border-b border-[#DCD9D0] pb-1.5 mb-2">
          <span class="font-bold text-[#141E18] uppercase tracking-wider">Map Legend</span>
          <span class="px-1.5 py-0.5 rounded bg-[#E8F3EE] text-[#1B4332] text-[9px] font-bold">
            ${filterLabel}
          </span>
        </div>
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-[#1D4ED8] shrink-0"></span>
              <span class="text-[#525B55]">Your Courier Location</span>
            </div>
            <span class="text-[9px] text-[#1D4ED8] font-bold">Active</span>
          </div>
          <div class="flex items-center justify-between ${isAvailableDimmed ? 'opacity-40' : ''}">
            <div class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-[#1B4332] shrink-0"></span>
              <span class="text-[#525B55]">Available Food</span>
            </div>
            <span class="text-[9px] font-bold text-[#1B4332]">${countAvailable}</span>
          </div>
          <div class="flex items-center justify-between ${isInTransitDimmed ? 'opacity-40' : ''}">
            <div class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-[#2563EB] shrink-0"></span>
              <span class="text-[#525B55]">On the Way</span>
            </div>
            <span class="text-[9px] font-bold text-[#2563EB]">${countInTransit}</span>
          </div>
          <div class="flex items-center justify-between ${isDeliveredDimmed ? 'opacity-40' : ''}">
            <div class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-[#475569] shrink-0"></span>
              <span class="text-[#525B55]">Delivered</span>
            </div>
            <span class="text-[9px] font-bold text-[#475569]">${countDelivered}</span>
          </div>
          <div class="flex items-center justify-between pt-1 border-t border-[#DCD9D0]/60">
            <div class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-[#0284C7] shrink-0"></span>
              <span class="text-[#525B55]">Hunger Relief Shelters</span>
            </div>
            <span class="text-[9px] font-bold text-[#0284C7]">${shelters.length} Hubs</span>
          </div>
        </div>
      `;
    }
  }

  global.BhojClearRouteSelection = function () {
    activeSelectedDispatchId = null;
    if (global.BhojTransitSimulator && typeof global.BhojTransitSimulator.stop === 'function') {
      global.BhojTransitSimulator.stop();
    }
    if (routeLayerGroup) routeLayerGroup.clearLayers();
    const overlay = document.getElementById('route-summary-overlay');
    if (overlay) overlay.classList.add('hidden');

    document.querySelectorAll('.courier-card').forEach((c) => {
      c.classList.remove('bg-[#F0FDF4]', 'border-l-[#1B4332]', 'shadow-md', 'ring-1', 'ring-[#1B4332]/25');
      if (c.getAttribute('data-urgent') === 'true') {
        c.classList.add('border-l-4', 'border-l-[#C84B31]', 'bg-[#FFF8F6]');
      } else {
        c.classList.add('border-l-4', 'border-l-[#DCD9D0]', 'bg-white');
      }
    });

    updateDynamicLegend();
    refreshDonorMarkers();

    if (reliefMap) {
      reliefMap.panTo([courierCoords.lat, courierCoords.lng]);
    }
  };

  function focusOnDispatch(id, scrollFeed = true, openPopup = false) {
    if (!id || !global.BhojStore) return;

    activeSelectedDispatchId = id;
    const item = global.BhojStore.getDispatchById(id);
    if (!item) return;

    document.querySelectorAll('.courier-card').forEach((c) => {
      c.classList.remove('bg-[#F0FDF4]', 'border-l-[#1B4332]', 'shadow-md', 'ring-1', 'ring-[#1B4332]/25');
      if (c.getAttribute('data-urgent') === 'true') {
        c.classList.add('border-l-4', 'border-l-[#C84B31]', 'bg-[#FFF8F6]');
      } else {
        c.classList.add('border-l-4', 'border-l-[#DCD9D0]', 'bg-white');
      }
    });

    const targetCard = document.getElementById(`card-${item.id}`);
    if (targetCard) {
      targetCard.classList.remove('border-l-[#C84B31]', 'border-l-[#DCD9D0]', 'bg-[#FFF8F6]', 'bg-white');
      targetCard.classList.add('bg-[#F0FDF4]', 'border-l-4', 'border-l-[#1B4332]', 'shadow-md', 'ring-1', 'ring-[#1B4332]/25');
      if (scrollFeed) {
        targetCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    if (window.innerWidth < 1024 && typeof global.BhojVolunteerSwitchToMap === 'function') {
      global.BhojVolunteerSwitchToMap();
    }

    refreshDonorMarkers();

    const marker = donorMarkerMap.get(item.id);
    if (marker && reliefMap && openPopup) {
      marker.openPopup();
    }

    drawRoute(item);
  }

  global.BhojVolunteerTriggerAccept = function (id) {
    openShelterAssignModal(id);
  };
  global.BhojVolunteerTriggerComplete = function (id) {
    completeDelivery(id);
  };
  global.BhojFocusDispatch = function (id) {
    focusOnDispatch(id, true);
  };

  // ==========================================
  // 6. Courier Feed Rendering
  // ==========================================
  function renderFeed() {
    if (!global.BhojStore) return;

    const dispatches = global.BhojStore.getDispatches();
    const feedContainer = document.getElementById('courier-feed');
    const emptyState = document.getElementById('feed-empty-state');
    const totalBadge = document.getElementById('feed-total-badge');

    if (!feedContainer) return;

    // Filter by Proximity Radius first
    const nearby = dispatches.filter((item) => {
      const distKm = calculateDistanceKm(courierCoords.lat, courierCoords.lng, item.lat, item.lng);
      return currentRadiusFilter === 'all' || distKm <= parseFloat(currentRadiusFilter);
    });

    const countAll = nearby.length;
    const countAvailable = nearby.filter((d) => d.status === 'Available').length;
    const countInTransit = nearby.filter((d) => d.status === 'In-Transit').length;
    const countDelivered = nearby.filter((d) => d.status === 'Delivered').length;

    document.getElementById('count-status-all').textContent = countAll;
    document.getElementById('count-status-available').textContent = countAvailable;
    document.getElementById('count-status-intransit').textContent = countInTransit;
    document.getElementById('count-status-delivered').textContent = countDelivered;

    let filtered = nearby.filter((item) => {
      if (currentStatusFilter !== 'all' && item.status.toLowerCase() !== currentStatusFilter.toLowerCase()) {
        return false;
      }
      if (currentTypeFilter !== 'all' && item.foodType.toLowerCase() !== currentTypeFilter.toLowerCase()) {
        return false;
      }
      if (currentSearchQuery.trim()) {
        const q = currentSearchQuery.toLowerCase().trim();
        const matchId = (item.id || '').toLowerCase().includes(q);
        const matchDonor = (item.donorName || '').toLowerCase().includes(q);
        const matchAddr = (item.address || '').toLowerCase().includes(q);
        if (!matchId && !matchDonor && !matchAddr) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const distA = calculateDistanceKm(courierCoords.lat, courierCoords.lng, a.lat, a.lng);
      const distB = calculateDistanceKm(courierCoords.lat, courierCoords.lng, b.lat, b.lng);

      if (currentSortBy === 'nearest') {
        return distA - distB;
      } else if (currentSortBy === 'urgent') {
        const expA = new Date(a.expiryTime || a.createdAt).getTime();
        const expB = new Date(b.expiryTime || b.createdAt).getTime();
        return expA - expB;
      } else if (currentSortBy === 'servings') {
        return (parseInt(b.servings, 10) || 0) - (parseInt(a.servings, 10) || 0);
      }
      return 0;
    });

    if (totalBadge) {
      totalBadge.textContent = `${filtered.length} Pickups`;
    }

    if (filtered.length === 0) {
      feedContainer.innerHTML = '';
      if (emptyState) emptyState.classList.remove('hidden');
      return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    feedContainer.innerHTML = filtered
      .map((item) => {
        const distKm = calculateDistanceKm(courierCoords.lat, courierCoords.lng, item.lat, item.lng);
        const travelMins = estimateTravelTimeMinutes(distKm);
        const expiry = global.BhojStore.getExpiryStatus(item);
        const weightKg = ((parseInt(item.servings, 10) || 0) * 0.45).toFixed(1);

        const isCooked = (item.foodType || '').toLowerCase().includes('cooked');
        const typeBadge = isCooked
          ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#E8F3EE] text-[#1B4332] border border-[#A3C9B8]">Cooked Meals</span>`
          : `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">Raw Produce</span>`;

        let statusPillClass = 'status-available';
        if (item.status === 'In-Transit') statusPillClass = 'status-intransit';
        if (item.status === 'Delivered') statusPillClass = 'status-delivered';

        const isUrgent = expiry.isUrgent && item.status === 'Available';
        const isSelected = item.id === activeSelectedDispatchId;

        // Von Restorff isolation effect: Highlight only urgent pickups (< 2h shelf-life) with warm terracotta, keeping standard cards calm
        let statusAccent;
        if (isSelected) {
          statusAccent = 'bg-[#F0FDF4] border-l-4 border-l-[#1B4332] shadow-md ring-1 ring-[#1B4332]/25';
        } else if (isUrgent) {
          statusAccent = 'border-l-4 border-l-[#C84B31] bg-[#FFF8F6] hover:bg-[#FFF2EE] shadow-sm';
        } else {
          statusAccent = 'border-l-4 border-l-[#DCD9D0] bg-white hover:bg-[#FAF9F6]';
        }

        return `
          <div id="card-${item.id}"
               data-action="focus-dispatch"
               data-dispatch-id="${item.id}"
               data-urgent="${isUrgent}"
               tabindex="0"
               role="button"
               aria-label="Dispatch ${item.id} from ${escapeHtml(item.donorName)}, ${item.servings} servings, ${distKm} kilometers away. Press Enter or Space to inspect on map."
               class="courier-card p-4 sm:p-5 space-y-2.5 transition-colors cursor-pointer bg-white focus:outline-none ${statusAccent}"
               onclick="window.BhojFocusDispatch('${item.id}')"
               onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault(); window.BhojFocusDispatch('${item.id}');}">
            
            <div class="flex items-start justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-mono font-bold text-[#141E18] text-xs">${item.id}</span>
                  <span class="text-[#DCD9D0]">&bull;</span>
                  ${typeBadge}
                  ${isUrgent
                    ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FEF2F2] text-[#C84B31] border border-[#FCA5A5] pulse-critical-badge">Urgent (&lt;2h)</span>`
                    : ''}
                </div>
                <h3 class="text-sm sm:text-base font-bold text-[#141E18] mt-1 font-display">
                  ${escapeHtml(item.donorName)}
                </h3>
                <div class="text-xs text-[#525B55] truncate max-w-xs mt-0.5 font-sans">
                  ${escapeHtml(item.address || 'Local Region')}
                </div>
              </div>

              <span class="status-pill ${statusPillClass} text-[10px] shrink-0">
                <span class="status-dot"></span>
                <span>${item.status}</span>
              </span>
            </div>

            <p class="text-xs text-[#525B55] line-clamp-2 italic font-sans py-1 border-l-2 border-[#DCD9D0] pl-2.5">
              "${escapeHtml(item.itemsDescription || item.foodTitle)}"
            </p>

            <!-- Clean Hairline-Divided 3-Column Metadata Strip (Zero Nested Sub-Boxes) -->
            <div class="grid grid-cols-3 divide-x divide-[#DCD9D0] border-y border-[#DCD9D0] py-2 my-2 font-mono text-center text-xs">
              <div class="px-2">
                <div class="text-[9px] uppercase tracking-wider text-[#525B55]">Servings</div>
                <div class="font-bold text-sm text-[#141E18] tabular-nums mt-0.5">${item.servings} <span class="text-[10px] font-normal text-[#525B55]">(~${weightKg}kg)</span></div>
              </div>

              <div class="px-2">
                <div class="text-[9px] uppercase tracking-wider text-[#525B55]">Safe For</div>
                <div class="font-bold text-sm tabular-nums mt-0.5">
                  <span class="dispatch-expiry-text ${expiry.isUrgent ? 'text-[#C84B31] pulse-critical-badge' : 'text-[#1B4332]'}" data-expiry-time="${item.expiryTime}" data-id="${item.id}">
                    ${expiry.formattedText}
                  </span>
                </div>
                <div class="text-[9px] text-[#525B55] truncate">${escapeHtml(item.storageTemp || 'Temp OK')}</div>
              </div>

              <div class="px-2">
                <div class="text-[9px] uppercase tracking-wider text-[#525B55]">Distance</div>
                <div class="font-bold text-sm text-[#1B4332] tabular-nums mt-0.5">${distKm} km</div>
                <div class="text-[9px] text-[#525B55]">~${travelMins} mins</div>
              </div>
            </div>

            <!-- Subtle Verification Indicator (No bulky nested banner) -->
            <div class="text-[10px] font-mono text-[#1B4332] flex items-center justify-between">
              <span class="flex items-center gap-1.5">
                <svg class="w-3.5 h-3.5 text-[#1B4332] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>
                <span>FSSAI Certified Fresh &bull; Clean Packaging</span>
              </span>
              <span class="text-[#525B55] uppercase text-[9px]">Verified Gate</span>
            </div>

            <div class="pt-2 border-t border-[#DCD9D0] flex items-center justify-between gap-2" onclick="event.stopPropagation()" onkeydown="event.stopPropagation()">
              <button type="button" data-action="focus-dispatch" data-dispatch-id="${item.id}" onclick="window.BhojFocusDispatch('${item.id}')" class="px-3 py-1.5 rounded text-xs font-semibold font-mono border border-[#DCD9D0] bg-white hover:bg-[#EFECE6] text-[#141E18] transition-colors cursor-pointer">
                View on Map
              </button>

              ${
                item.status === 'Available'
                  ? `<button type="button" data-action="accept-dispatch" data-dispatch-id="${item.id}" onclick="window.BhojVolunteerTriggerAccept('${item.id}')" class="btn-primary min-h-[44px] px-5 py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer flex items-center justify-center">
                      I'll Pick This Up
                    </button>`
                  : item.status === 'In-Transit'
                  ? `<div class="flex items-center gap-2">
                      <span class="text-[11px] font-mono text-[#B45309] hidden sm:inline">To: ${escapeHtml(item.targetShelter || 'Shelter')}</span>
                      <button type="button" data-action="complete-dispatch" data-dispatch-id="${item.id}" onclick="window.BhojVolunteerTriggerComplete('${item.id}')" class="min-h-[44px] px-4 py-2 rounded text-xs font-semibold uppercase tracking-wider text-white bg-[#B45309] hover:bg-[#92400e] cursor-pointer flex items-center justify-center">
                        Mark as Delivered
                      </button>
                    </div>`
                  : `<span class="text-xs font-mono font-bold text-[#525B55]">
                      Delivered to Shelter
                    </span>`
              }
            </div>

          </div>
        `;
      })
      .join('');

    // GSAP staggered entrance (opacity 0, y 12, stagger 0.04, ease power2.out) on .courier-card
    if (typeof gsap !== 'undefined' && typeof gsap.from === 'function') {
      gsap.from('.courier-card', {
        opacity: 0,
        y: 12,
        stagger: 0.04,
        ease: 'power2.out',
        duration: 0.35,
        clearProps: 'transform,opacity'
      });
    }
  }

  // ==========================================
  // 7. Corridor-Geofenced Shelter Assignment & Acceptance Modal
  // ==========================================
  let pendingAcceptDispatchId = null;

  function openShelterAssignModal(id) {
    if (!id || !global.BhojStore) return;
    pendingAcceptDispatchId = id;

    const dispatch = global.BhojStore.getDispatchById(id);
    if (!dispatch) return;

    const modal = document.getElementById('shelter-assign-modal');
    if (!modal) return;

    document.getElementById('assign-modal-id').textContent = dispatch.id;
    document.getElementById('assign-modal-donor').textContent = dispatch.donorName;
    document.getElementById('assign-modal-servings').textContent = `${dispatch.servings} servings (~${((dispatch.servings * 0.45).toFixed(1))} kg)`;
    document.getElementById('assign-modal-volunteer-name').textContent = volunteerName;

    // Dual-Corridor Geofenced Shelter Matching
    const corridor = dispatch.corridor || global.BhojStore.determineCorridor(dispatch.lat, dispatch.lng);
    const corridorEl = document.getElementById('assign-modal-corridor');
    if (corridorEl) corridorEl.textContent = corridor;
    const badgeEl = document.getElementById('shelter-corridor-badge');
    if (badgeEl) badgeEl.textContent = corridor.includes('Punjab') ? 'Punjab NH-44 Hub' : 'Delhi/NCR Metro';

    const shelters = global.BhojStore.getSheltersForCorridor(corridor);
    const optionsContainer = document.getElementById('shelter-options-list');

    // Filter shelters by proximity to the donor within the operating corridor
    const localShelters = shelters
      .map((s) => ({
        ...s,
        distFromDonor: calculateDistanceKm(dispatch.lat, dispatch.lng, s.lat, s.lng)
      }))
      .sort((a, b) => a.distFromDonor - b.distFromDonor);

    const sheltersToShow = localShelters.length > 0 ? localShelters : global.BhojStore.getShelters().slice(0, 3);

    if (optionsContainer) {
      optionsContainer.innerHTML = sheltersToShow
        .map((s, idx) => {
          const isNearest = idx === 0;

          return `
            <label class="p-3 rounded border border-[#DCD9D0] bg-[#FAF9F6] hover:bg-white cursor-pointer flex items-start gap-3 transition-colors">
              <input type="radio" name="targetShelter" value="${escapeHtml(s.name)}" ${idx === 0 ? 'checked' : ''} class="mt-1 accent-[#1B4332]">
              <div class="flex-1 space-y-0.5 text-xs">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-[#141E18]">${escapeHtml(s.name)}</span>
                  <span class="font-mono text-[#1B4332] font-bold">${s.distFromDonor} km away</span>
                </div>
                <p class="text-[11px] text-[#525B55]">${escapeHtml(s.address)}</p>
                <div class="flex items-center gap-3 pt-1 text-[10px] font-mono text-[#525B55]">
                  <span>Capacity: <strong class="text-[#141E18]">${s.currentOccupancy}/${s.mealDemand}</strong></span>
                  <span>&bull;</span>
                  <span>Contact: ${escapeHtml(s.contactPerson)}</span>
                  ${isNearest ? `<span class="ml-auto px-1.5 py-0.5 rounded bg-[#E8F3EE] text-[#1B4332] font-bold">Nearest Shelter</span>` : ''}
                </div>
              </div>
            </label>
          `;
        })
        .join('');
    }

    const chkAgeConsent = document.getElementById('chk-age-consent');
    const errAgeConsent = document.getElementById('chk-age-consent-error');
    if (chkAgeConsent) chkAgeConsent.checked = false;
    if (errAgeConsent) errAgeConsent.classList.add('hidden');

    modal.classList.remove('hidden');
    trapModalFocus(modal, closeShelterAssignModal);
  }

  function closeShelterAssignModal() {
    const modal = document.getElementById('shelter-assign-modal');
    if (modal) modal.classList.add('hidden');
    const errAgeConsent = document.getElementById('chk-age-consent-error');
    if (errAgeConsent) errAgeConsent.classList.add('hidden');
    pendingAcceptDispatchId = null;
  }

  function setupShelterAssignModal() {
    const modal = document.getElementById('shelter-assign-modal');
    const closeBtn = document.getElementById('modal-shelter-close');
    const cancelBtn = document.getElementById('btn-cancel-shelter-assign');
    const confirmBtn = document.getElementById('btn-confirm-pickup');

    if (closeBtn) closeBtn.onclick = closeShelterAssignModal;
    if (cancelBtn) cancelBtn.onclick = closeShelterAssignModal;

    const chkAgeConsent = document.getElementById('chk-age-consent');
    const errAgeConsent = document.getElementById('chk-age-consent-error');
    if (chkAgeConsent) {
      chkAgeConsent.addEventListener('change', function () {
        if (this.checked && errAgeConsent) {
          errAgeConsent.classList.add('hidden');
        }
      });
    }

    if (confirmBtn) {
      confirmBtn.onclick = function () {
        if (!pendingAcceptDispatchId || !global.BhojStore) return;

        // Guard claiming pickup by verifying #chk-age-consent is checked if modal is shown
        const isModalVisible = modal && !modal.classList.contains('hidden');
        if (isModalVisible && chkAgeConsent && !chkAgeConsent.checked) {
          if (errAgeConsent) errAgeConsent.classList.remove('hidden');
          chkAgeConsent.focus();
          if (global.BhojToast) {
            global.BhojToast.error('Please confirm the Age & Responsibility policy before claiming.');
          }
          return;
        }

        const selectedRadio = document.querySelector('input[name="targetShelter"]:checked');
        const chosenShelter = selectedRadio ? selectedRadio.value : 'Community Shelter';

        try {
          // Optimistic Concurrency Control (OCC): Assert that status is still strictly 'Available'
          const updated = global.BhojStore.updateStatus(
            pendingAcceptDispatchId,
            'In-Transit',
            volunteerName,
            chosenShelter,
            'Available' // Precondition check
          );

          closeShelterAssignModal();

          if (global.BhojToast) {
            global.BhojToast.success(`Pickup confirmed! Route mapped to ${chosenShelter}`);
          }

          renderFeed();
          refreshDonorMarkers();
          focusOnDispatch(updated.id, true);

        } catch (e) {
          console.error('[BhojVolunteer] Error accepting pickup:', e);
          if (e.code === 'ERR_CLAIM_CONFLICT') {
            if (global.BhojToast) {
              global.BhojToast.error('Pickup Conflict: This donation was just claimed by another courier! Feed updated.');
            }
            closeShelterAssignModal();
            renderFeed();
            refreshDonorMarkers();
            return;
          }
          if (global.BhojToast) global.BhojToast.error('Failed to accept pickup.');
        }
      };
    }
  }

  // ==========================================
  // 8. Handover Proof of Delivery (PoD) Protocol & Completion
  // ==========================================
  let pendingDeliveryDispatchId = null;

  function openHandoverPodModal(id) {
    if (!id || !global.BhojStore) return;
    pendingDeliveryDispatchId = id;

    const dispatch = global.BhojStore.getDispatchById(id);
    if (!dispatch) return;

    const modal = document.getElementById('handover-pod-modal');
    if (!modal) return;

    const shelter = global.BhojStore.getShelter(dispatch.targetShelter) || {
      name: dispatch.targetShelter || 'Community Relief Shelter',
      contactPerson: 'Shelter Manager'
    };

    document.getElementById('pod-modal-id').textContent = dispatch.id;
    document.getElementById('pod-modal-shelter').textContent = shelter.name;
    document.getElementById('pod-modal-coordinator').textContent = shelter.contactPerson || 'Shelter Coordinator';
    document.getElementById('pod-modal-servings').textContent = `${dispatch.servings} servings (~${((dispatch.servings * 0.45).toFixed(1))} kg)`;

    // Academic / Demo Hint: Expected verification PIN
    const expectedPin = dispatch.handoverPin || shelter.handoverPin || '4821';
    const hintEl = document.getElementById('pod-expected-pin-hint');
    if (hintEl) hintEl.textContent = expectedPin;

    const pinInput = document.getElementById('pod-pin-input');
    if (pinInput) {
      pinInput.value = '';
      pinInput.classList.remove('is-invalid');
    }
    const errEl = document.getElementById('pod-pin-error');
    if (errEl) errEl.classList.add('hidden');

    modal.classList.remove('hidden');
    trapModalFocus(modal, closeHandoverPodModal);
    if (pinInput) setTimeout(() => pinInput.focus(), 100);
  }

  function closeHandoverPodModal() {
    const modal = document.getElementById('handover-pod-modal');
    if (modal) modal.classList.add('hidden');
    pendingDeliveryDispatchId = null;
  }

  function setupHandoverPodModal() {
    const modal = document.getElementById('handover-pod-modal');
    const closeBtn = document.getElementById('modal-pod-close');
    const cancelBtn = document.getElementById('btn-cancel-pod');
    const submitBtn = document.getElementById('btn-submit-pod');
    const pinInput = document.getElementById('pod-pin-input');
    const errEl = document.getElementById('pod-pin-error');

    if (closeBtn) closeBtn.onclick = closeHandoverPodModal;
    if (cancelBtn) cancelBtn.onclick = closeHandoverPodModal;

    if (pinInput) {
      pinInput.addEventListener('input', function () {
        this.classList.remove('is-invalid');
        if (errEl) errEl.classList.add('hidden');
      });
      pinInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (submitBtn) submitBtn.click();
        }
      });
    }

    if (submitBtn) {
      submitBtn.onclick = function () {
        if (!pendingDeliveryDispatchId || !global.BhojStore) return;
        const enteredPin = (pinInput?.value || '').trim();

        if (!enteredPin || enteredPin.length < 4) {
          if (errEl) {
            errEl.classList.remove('hidden');
            const span = errEl.querySelector('span');
            if (span) span.textContent = 'Please enter the complete 4-digit verification PIN.';
          }
          if (pinInput) {
            pinInput.classList.add('is-invalid');
            pinInput.focus();
          }
          return;
        }

        const dispatch = global.BhojStore.getDispatchById(pendingDeliveryDispatchId);
        if (!dispatch) return;

        try {
          const updated = global.BhojStore.updateStatus(
            pendingDeliveryDispatchId,
            'Delivered',
            volunteerName,
            dispatch.targetShelter || 'Community Shelter',
            'In-Transit',
            enteredPin // Verified PoD code
          );

          closeHandoverPodModal();

          const celebrateModal = document.getElementById('delivery-celebrate-modal');
          if (celebrateModal) {
            document.getElementById('celebrate-volunteer-name').textContent = volunteerName;
            document.getElementById('celebrate-meals-count').textContent = `${updated.servings} serv`;
            const kgSaved = (updated.servings * 0.45).toFixed(1);
            document.getElementById('celebrate-kg-count').textContent = `~${kgSaved} kg`;
            const co2Count = document.getElementById('celebrate-co2-count');
            if (co2Count) {
              co2Count.textContent = `~${(kgSaved * 1.9).toFixed(1)} kg`;
            }
            const shelterEl = document.getElementById('celebrate-shelter-name');
            if (shelterEl) {
              shelterEl.textContent = updated.targetShelter || 'the recipient shelter';
            }
            const timestampEl = document.getElementById('celebrate-timestamp');
            if (timestampEl) {
              timestampEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }
            celebrateModal.classList.remove('hidden');
            trapModalFocus(celebrateModal, () => celebrateModal.classList.add('hidden'));

            if (typeof gsap !== 'undefined' && typeof gsap.from === 'function') {
              gsap.from('#delivery-celebrate-modal > div', {
                scale: 0.9,
                opacity: 0,
                duration: 0.35,
                ease: 'back.out(1.7)'
              });
            }
          }

          if (global.BhojToast) {
            global.BhojToast.success(
              `PoD Verified! ${updated.servings} meals safely delivered to ${updated.targetShelter}.`
            );
          }

          renderFeed();
          refreshDonorMarkers();
          drawRoute(updated);

        } catch (err) {
          console.error('[BhojVolunteer] PoD Verification Error:', err);
          if (err.code === 'ERR_INVALID_POD_PIN') {
            if (errEl) {
              errEl.classList.remove('hidden');
              const span = errEl.querySelector('span');
              if (span) span.textContent = 'Incorrect verification code. Please request the 4-digit PIN from the shelter manager.';
            }
            if (pinInput) {
              pinInput.classList.add('is-invalid');
              pinInput.focus();
            }
          } else {
            if (global.BhojToast) global.BhojToast.error('Failed to verify delivery.');
          }
        }
      };
    }
  }

  function completeDelivery(id) {
    // Open the Handover Proof of Delivery PIN verification modal
    openHandoverPodModal(id);
  }

  function setupCelebrationModal() {
    const modal = document.getElementById('delivery-celebrate-modal');
    const dismissBtn = document.getElementById('btn-celebrate-dismiss');

    if (dismissBtn && modal) {
      dismissBtn.onclick = () => modal.classList.add('hidden');
    }
    if (modal) {
      modal.onclick = (e) => {
        if (e.target === modal) modal.classList.add('hidden');
      };
    }
  }

  /**
   * Dynamic Expiry Ticker (every 30 seconds):
   * Recalculates remaining safe shelf-life across all rendered feed cards,
   * updating badges and pulsing urgency styling dynamically without page reload.
   */
  let expiryTickerInterval = null;

  function startDynamicExpiryTicker() {
    if (expiryTickerInterval) clearInterval(expiryTickerInterval);

    expiryTickerInterval = setInterval(() => {
      const expiryElements = document.querySelectorAll('.dispatch-expiry-text');
      if (!expiryElements.length) return;

      const now = Date.now();
      let urgencyChanged = false;

      expiryElements.forEach((el) => {
        const expiryIso = el.getAttribute('data-expiry-time');
        if (!expiryIso) return;

        const diffMs = new Date(expiryIso).getTime() - now;
        if (diffMs <= 0) {
          if (el.textContent !== 'Expired') {
            el.textContent = 'Expired';
            el.className = 'dispatch-expiry-text font-bold text-[#DC2626] font-mono';
            urgencyChanged = true;
          }
        } else {
          const totalMinutes = Math.floor(diffMs / 60000);
          const hours = Math.floor(totalMinutes / 60);
          const mins = totalMinutes % 60;
          const isUrgent = totalMinutes <= 120;

          const text = hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
          if (el.textContent !== text) {
            el.textContent = text;
          }

          if (isUrgent) {
            el.className = 'dispatch-expiry-text font-bold text-[#C84B31] pulse-critical-badge font-mono';
          } else {
            el.className = 'dispatch-expiry-text font-bold text-[#1B4332] font-mono';
          }
        }
      });

      if (urgencyChanged) {
        refreshDonorMarkers();
      }
    }, 30000); // 30-second interval
  }

  // ==========================================
  // 9. Toolbar & URL Query Handlers
  // ==========================================
  function setupToolbarListeners() {
    // Mobile / Tablet Segregated View Switcher (< 1024px)
    const btnListView = document.getElementById('btn-toggle-list-view');
    const btnMapView = document.getElementById('btn-toggle-map-view');
    const feedPane = document.getElementById('volunteer-feed-pane');
    const mapPane = document.getElementById('volunteer-map-pane');

    function switchToMapView() {
      if (feedPane && mapPane) {
        feedPane.classList.add('hidden');
        feedPane.classList.remove('flex');
        mapPane.classList.remove('hidden');
        mapPane.classList.add('block');
      }
      if (btnMapView && btnListView) {
        btnMapView.className = 'flex-1 py-2 text-xs font-bold rounded bg-white text-[#141E18] shadow-sm flex items-center justify-center gap-1.5 transition-all';
        btnListView.className = 'flex-1 py-2 text-xs font-bold rounded text-[#525B55] hover:text-[#141E18] flex items-center justify-center gap-1.5 transition-all';
      }
      if (reliefMap) {
        setTimeout(() => reliefMap.invalidateSize(), 150);
      }
    }

    function switchToListView() {
      if (feedPane && mapPane) {
        mapPane.classList.add('hidden');
        mapPane.classList.remove('block');
        feedPane.classList.remove('hidden');
        feedPane.classList.add('flex');
      }
      if (btnListView && btnMapView) {
        btnListView.className = 'flex-1 py-2 text-xs font-bold rounded bg-white text-[#141E18] shadow-sm flex items-center justify-center gap-1.5 transition-all';
        btnMapView.className = 'flex-1 py-2 text-xs font-bold rounded text-[#525B55] hover:text-[#141E18] flex items-center justify-center gap-1.5 transition-all';
      }
    }

    if (btnListView) btnListView.onclick = switchToListView;
    if (btnMapView) btnMapView.onclick = switchToMapView;
    global.BhojVolunteerSwitchToMap = switchToMapView;
    global.BhojVolunteerSwitchToList = switchToListView;

    window.addEventListener('resize', function () {
      if (window.innerWidth >= 1024) {
        if (feedPane) {
          feedPane.classList.remove('hidden');
          feedPane.classList.add('flex');
        }
        if (mapPane) {
          mapPane.classList.remove('hidden');
          mapPane.classList.add('block');
        }
        if (reliefMap) reliefMap.invalidateSize();
      }
    });

    const nameInput = document.getElementById('courier-name-input');
    if (nameInput) {
      nameInput.addEventListener('change', function () {
        volunteerName = this.value.trim() || 'Arjun Mehta (Verified Courier)';
        if (global.BhojToast) global.BhojToast.info(`Active courier identity: ${volunteerName}`);
      });
    }

    const locSelect = document.getElementById('courier-location-select');
    if (locSelect) {
      locSelect.addEventListener('change', function () {
        const parts = this.value.split(',');
        if (parts.length === 2) {
          const lat = parseFloat(parts[0]);
          const lng = parseFloat(parts[1]);
          courierCoords.lat = lat;
          courierCoords.lng = lng;

          if (gpsAccuracyCircle && reliefMap) {
            reliefMap.removeLayer(gpsAccuracyCircle);
            gpsAccuracyCircle = null;
          }

          if (courierMarker && reliefMap) {
            courierMarker.setLatLng([lat, lng]);
            reliefMap.flyTo([lat, lng], 13, { duration: 1.2 });
          }

          const selectedOption = this.options[this.selectedIndex];
          const optText = selectedOption ? selectedOption.text : 'Custom Location';
          const gpsCoordsText = document.getElementById('gps-coords-text');
          if (gpsCoordsText) {
            gpsCoordsText.textContent = `${lat.toFixed(4)}, ${lng.toFixed(4)} • ${optText}`;
          }

          plotShelterHubs();
          renderFeed();
          refreshDonorMarkers();

          if (activeSelectedDispatchId && global.BhojStore) {
            const item = global.BhojStore.getDispatchById(activeSelectedDispatchId);
            if (item) drawRoute(item);
          }
        }
      });
    }

    // Toggle Tier 2 Secondary Drawer & Filters Badge
    const toggleFiltersBtn = document.getElementById('btn-toggle-filters-drawer');
    const secondaryDrawer = document.getElementById('toolbar-secondary-drawer');
    const filtersBadge = document.getElementById('filters-badge');

    function updateFiltersBadge() {
      if (!filtersBadge) return;
      const isFiltered = (currentRadiusFilter !== '50') || (currentTypeFilter !== 'all') || (currentSortBy !== 'nearest');
      if (isFiltered) {
        filtersBadge.classList.remove('hidden');
      } else {
        filtersBadge.classList.add('hidden');
      }
    }

    if (toggleFiltersBtn && secondaryDrawer) {
      toggleFiltersBtn.addEventListener('click', function () {
        secondaryDrawer.classList.toggle('hidden');
      });
    }

    // Courier Name Input Listener
    const courierInput = document.getElementById('courier-name-input');
    if (courierInput) {
      courierInput.addEventListener('input', function() {
        volunteerName = this.value.trim() || 'Arjun Mehta (Verified Courier)';
      });
    }

    // Operational Proximity Radius Filter
    const radiusFilter = document.getElementById('feed-radius-filter');
    if (radiusFilter) {
      radiusFilter.addEventListener('change', function () {
        currentRadiusFilter = this.value;
        updateFiltersBadge();
        plotShelterHubs();
        renderFeed();
        refreshDonorMarkers();

        if (activeSelectedDispatchId && global.BhojStore) {
          const item = global.BhojStore.getDispatchById(activeSelectedDispatchId);
          if (item) {
            const dist = calculateDistanceKm(courierCoords.lat, courierCoords.lng, item.lat, item.lng);
            if (currentRadiusFilter !== 'all' && dist > parseFloat(currentRadiusFilter)) {
              global.BhojClearRouteSelection();
            }
          }
        }
      });
    }

    // Live Browser Geolocation Button
    const liveGpsBtn = document.getElementById('btn-use-live-gps');
    const liveGpsBtnText = document.getElementById('btn-use-live-gps-text');
    const gpsCoordsText = document.getElementById('gps-coords-text');

    if (liveGpsBtn) {
      liveGpsBtn.addEventListener('click', function () {
        if (!navigator.geolocation) {
          if (global.BhojToast) global.BhojToast.error('Geolocation is not supported by your browser.');
          return;
        }

        if (liveGpsBtnText) liveGpsBtnText.textContent = 'Acquiring GPS fix...';
        liveGpsBtn.disabled = true;

        navigator.geolocation.getCurrentPosition(
          async function (pos) {
            if (liveGpsBtnText) liveGpsBtnText.textContent = 'Live GPS';
            liveGpsBtn.disabled = false;

            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            const accuracy = Math.round(pos.coords.accuracy || 25);

            courierCoords.lat = lat;
            courierCoords.lng = lng;

            if (courierMarker) {
              courierMarker.setLatLng([lat, lng]);
            }

            if (gpsAccuracyCircle && reliefMap) {
              reliefMap.removeLayer(gpsAccuracyCircle);
            }

            if (reliefMap) {
              gpsAccuracyCircle = L.circle([lat, lng], {
                radius: accuracy,
                color: '#1D4ED8',
                fillColor: '#3B82F6',
                fillOpacity: 0.12,
                weight: 1.5,
                dashArray: '4, 4'
              }).addTo(reliefMap);

              reliefMap.flyTo([lat, lng], 14, { duration: 1.2 });
            }

            let areaName = 'Live GPS Position';
            try {
              const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`, {
                headers: { 'Accept': 'application/json' }
              });
              if (res.ok) {
                const data = await res.json();
                areaName = (data.address ? `${data.address.suburb || data.address.neighbourhood || data.address.road || ''}, ${data.address.city || data.address.town || data.address.state || ''}` : data.display_name.split(',')[0]) || 'Live GPS Position';
              }
            } catch (e) {
              console.warn('[BhojVolunteer] Nominatim reverse geocode error:', e);
            }

            if (gpsCoordsText) {
              gpsCoordsText.textContent = `${lat.toFixed(4)}, ${lng.toFixed(4)} • ${areaName} (±${accuracy}m)`;
            }

            plotShelterHubs();
            renderFeed();
            refreshDonorMarkers();

            if (activeSelectedDispatchId && global.BhojStore) {
              const item = global.BhojStore.getDispatchById(activeSelectedDispatchId);
              if (item) drawRoute(item);
            }

            if (global.BhojToast) {
              global.BhojToast.success(`Live GPS acquired: ${areaName} (±${accuracy}m)`);
            }
          },
          function (err) {
            if (liveGpsBtnText) liveGpsBtnText.textContent = 'Live GPS';
            liveGpsBtn.disabled = false;
            console.warn('[BhojVolunteer] Geolocation error:', err);
            if (global.BhojToast) {
              global.BhojToast.error('Could not get GPS fix. Please select a preset location from the dropdown.');
            }
          },
          { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
        );
      });
    }

    // Spawn Pickups Near Me Quick Button
    const spawnBtn = document.getElementById('btn-spawn-near-me');
    if (spawnBtn) {
      spawnBtn.addEventListener('click', function () {
        if (!global.BhojStore || typeof global.BhojStore.spawnPickupsNear !== 'function') return;

        global.BhojStore.spawnPickupsNear(courierCoords.lat, courierCoords.lng);
        plotShelterHubs();
        renderFeed();
        refreshDonorMarkers();

        if (global.BhojToast) {
          global.BhojToast.success('Generated 3 active pickups within 1.2 to 3.5 km of your position');
        }
      });
    }

    const statusContainer = document.getElementById('feed-status-filters');
    if (statusContainer) {
      statusContainer.addEventListener('click', function (e) {
        const btn = e.target.closest('.feed-filter-btn');
        if (!btn) return;

        currentStatusFilter = btn.getAttribute('data-status');

        statusContainer.querySelectorAll('.feed-filter-btn').forEach((b) => {
          b.className = 'feed-filter-btn px-2.5 py-1.5 rounded text-xs font-mono font-bold bg-white text-[#525B55] hover:bg-[#EFECE6] border border-[#DCD9D0] shrink-0 transition-colors';
        });

        btn.className = 'feed-filter-btn px-2.5 py-1.5 rounded text-xs font-mono font-bold bg-[#141E18] text-white shrink-0 transition-colors';

        renderFeed();
        refreshDonorMarkers();
      });
    }

    const typeSelect = document.getElementById('feed-type-filter');
    if (typeSelect) {
      typeSelect.addEventListener('change', function () {
        currentTypeFilter = this.value;
        updateFiltersBadge();
        renderFeed();
        refreshDonorMarkers();
      });
    }

    const sortSelect = document.getElementById('feed-sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', function () {
        currentSortBy = this.value;
        updateFiltersBadge();
        renderFeed();
      });
    }

    const searchInput = document.getElementById('feed-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        currentSearchQuery = this.value;
        renderFeed();
      });
    }
  }

  function checkUrlClaim() {
    const params = new URLSearchParams(window.location.search);
    const claimId = params.get('claim') || params.get('id');
    const mode = params.get('mode');

    if (claimId && global.BhojStore) {
      const item = global.BhojStore.getDispatchById(claimId);
      if (item) {
        setTimeout(() => {
          if (mode === 'donor') {
            // DONOR BROADCAST MODE
            const banner = document.getElementById('donor-broadcast-banner');
            const bannerTitle = document.getElementById('donor-broadcast-title');
            const bannerStatus = document.getElementById('donor-broadcast-status-badge');
            const dismissBtn = document.getElementById('btn-dismiss-broadcast');

            if (banner) {
              banner.classList.remove('hidden');
              if (bannerTitle) {
                bannerTitle.textContent = `Dispatch #${item.id} (${item.foodTitle}) is live on the network`;
              }
              if (bannerStatus) {
                bannerStatus.textContent = item.status === 'Available' ? 'Waiting for Courier' : item.status;
              }
            }

            if (dismissBtn) {
              dismissBtn.onclick = function() {
                if (banner) banner.classList.add('hidden');
                if (donorRadarCircle && reliefMap) {
                  reliefMap.removeLayer(donorRadarCircle);
                  donorRadarCircle = null;
                }
                global.BhojClearRouteSelection();
              };
            }

            if (reliefMap) {
              if (donorRadarCircle) {
                reliefMap.removeLayer(donorRadarCircle);
              }
              donorRadarCircle = L.circle([item.lat, item.lng], {
                radius: 3500,
                color: '#1B4332',
                fillColor: '#10B981',
                fillOpacity: 0.12,
                weight: 1.5,
                dashArray: '4, 4'
              }).addTo(reliefMap);

              reliefMap.flyTo([item.lat, item.lng], 14, { duration: 1.2 });
            }

            focusOnDispatch(item.id, false);

            if (global.BhojToast) {
              global.BhojToast.success(`Live Broadcast Active: Dispatch #${item.id} is now broadcasting to nearby couriers.`);
            }
          } else {
            // Standard volunteer courier claim mode
            focusOnDispatch(item.id, true);
            if (item.status === 'Available') {
              openShelterAssignModal(item.id);
            }
          }
        }, 500);
      }
    }
  }

  function setupStoreSync() {
    if (!global.BhojStore) return;

    global.BhojStore.subscribe(function (event) {
      renderFeed();
      refreshDonorMarkers();

      if (event.type === 'DISPATCH_ADDED' && event.payload) {
        if (global.BhojToast) {
          global.BhojToast.warning(
            `New Pickup: ${event.payload.donorName} (${event.payload.servings} portions). Pin added to map.`
          );
        }
      }
    });

    window.addEventListener('storage', function (e) {
      if (e.key === 'bhojvayasta_dispatches_v2' || e.key === 'bhojvayasta_dispatches') {
        renderFeed();
        refreshDonorMarkers();
      }
    });

    window.addEventListener('bhoj:datareload', function () {
      renderFeed();
      refreshDonorMarkers();
    });
  }

  function setupEventDelegation() {
    const feedContainer = document.getElementById('courier-feed');
    if (feedContainer) {
      feedContainer.addEventListener('click', (event) => {
        const actionBtn = event.target.closest('[data-action]');
        if (!actionBtn) return;
        const action = actionBtn.getAttribute('data-action');
        const id = actionBtn.getAttribute('data-dispatch-id');
        if (action === 'focus-dispatch' && id) {
          focusOnDispatch(id, true);
        } else if (action === 'accept-dispatch' && id) {
          openShelterAssignModal(id);
        } else if (action === 'complete-dispatch' && id) {
          completeDelivery(id);
        } else if (action === 'clear-route') {
          clearRouteSelection();
        } else if (action === 'start-simulation') {
          const playBtn = document.getElementById('btn-sim-play');
          if (playBtn) playBtn.click();
        } else if (action === 'verify-qr-pass') {
          const verifyBtn = document.getElementById('btn-verify-qr-pass');
          if (verifyBtn) verifyBtn.click();
        }
      });
    }

    document.addEventListener('click', (event) => {
      const actionBtn = event.target.closest && event.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.getAttribute('data-action');
      const id = actionBtn.getAttribute('data-dispatch-id');
      if (action === 'clear-route') {
        clearRouteSelection();
      } else if (action === 'focus-dispatch' && id && (!feedContainer || !feedContainer.contains(actionBtn))) {
        focusOnDispatch(id, true);
      } else if (action === 'accept-dispatch' && id && (!feedContainer || !feedContainer.contains(actionBtn))) {
        openShelterAssignModal(id);
      } else if (action === 'complete-dispatch' && id && (!feedContainer || !feedContainer.contains(actionBtn))) {
        completeDelivery(id);
      }
    });
  }

  let currentSimSpeed = 1;

  function setupTransitSimulator() {
    if (!global.BhojTransitSimulator) return;

    global.BhojTransitSimulator.init(reliefMap, courierMarker);

    global.BhojTransitSimulator.onTick(function (telemetry) {
      const speedEl = document.getElementById('sim-telemetry-speed');
      const etaEl = document.getElementById('sim-telemetry-eta');
      const distEl = document.getElementById('sim-telemetry-dist');
      const barEl = document.getElementById('sim-progress-bar');

      if (speedEl) speedEl.textContent = `${telemetry.speedKmH} km/h`;
      if (etaEl) etaEl.textContent = `${telemetry.etaMinutes} mins`;
      if (distEl) distEl.textContent = `${telemetry.distanceRemainingKm} km`;
      if (barEl) barEl.style.width = `${telemetry.progressPercent}%`;
    });

    global.BhojTransitSimulator.onArrival(function () {
      const playBtn = document.getElementById('btn-sim-play');
      const pauseBtn = document.getElementById('btn-sim-pause');
      if (playBtn) playBtn.classList.remove('hidden');
      if (pauseBtn) pauseBtn.classList.add('hidden');

      if (global.BhojToast) {
        global.BhojToast.success('Courier reached Destination Shelter! Complete handover verification.');
      }
      if (activeSelectedDispatchId) {
        completeDelivery(activeSelectedDispatchId);
      }
    });

    const playBtn = document.getElementById('btn-sim-play');
    const pauseBtn = document.getElementById('btn-sim-pause');

    if (playBtn) {
      playBtn.onclick = function () {
        global.BhojTransitSimulator.start(currentSimSpeed || 5);
        playBtn.classList.add('hidden');
        if (pauseBtn) pauseBtn.classList.remove('hidden');
      };
    }
    if (pauseBtn) {
      pauseBtn.onclick = function () {
        global.BhojTransitSimulator.pause();
        pauseBtn.classList.add('hidden');
        if (playBtn) playBtn.classList.remove('hidden');
      };
    }

    document.querySelectorAll('.sim-speed-btn').forEach(btn => {
      btn.onclick = function () {
        document.querySelectorAll('.sim-speed-btn').forEach(b => {
          b.classList.remove('bg-[#E8F3EE]');
          b.classList.add('bg-white');
        });
        btn.classList.add('bg-[#E8F3EE]');
        btn.classList.remove('bg-white');
        const speed = parseInt(btn.dataset.speed, 10) || 1;
        currentSimSpeed = speed;
        if (global.BhojTransitSimulator.getState().isRunning && !global.BhojTransitSimulator.getState().isPaused) {
          global.BhojTransitSimulator.start(speed);
        }
      };
    });
  }

  // ==========================================
  // Fleet Simulation & Reachability Isochrones (R1 & R2)
  // ==========================================
  let fleetLayerGroup = null;
  let fleetIsochroneLayerGroup = null;
  let isochronesVisible = true;
  let fleetMarkersMap = new Map();
  let fleetPolylinesMap = new Map();
  let fleetIsochronesMap = new Map();
  let currentFleetSpeed = 1;
  let isFleetDrawerOpen = true;

  function setupFleetSimulation() {
    if (!reliefMap || typeof L === 'undefined' || !global.BhojTransitSimulator || !global.BhojTransitSimulator.fleet) {
      return;
    }

    const fleet = global.BhojTransitSimulator.fleet;

    if (!fleetLayerGroup) {
      fleetLayerGroup = L.layerGroup().addTo(reliefMap);
    }
    if (!fleetIsochroneLayerGroup) {
      fleetIsochroneLayerGroup = L.layerGroup().addTo(reliefMap);
    }

    // Initialize Preset Multi-Corridor Fleet
    const couriers = fleet.loadPresetFleet();
    renderFleetMarkersAndIsochrones(couriers);

    // Initial Telemetry HUD population
    const initialTelemetry = fleet.getFleetTelemetry();
    renderFleetTelemetryHUD(initialTelemetry);

    // Master Fleet Tick Listener
    fleet.onFleetTick(function (telemetryList) {
      updateFleetMapPositions(telemetryList);
      renderFleetTelemetryHUD(telemetryList);
    });

    // Master Fleet Arrival Listener
    fleet.onFleetArrival(function (courier, finalState) {
      if (global.BhojToast) {
        global.BhojToast.success(`Courier ${courier.name} (${courier.id}) reached destination shelter!`);
      }
      const telemetryList = fleet.getFleetTelemetry();
      renderFleetTelemetryHUD(telemetryList);
    });

    // Wire Controls & Quick-Focus Buttons
    wireFleetControls();
  }

  function renderFleetMarkersAndIsochrones(couriers) {
    if (!fleetLayerGroup || !fleetIsochroneLayerGroup || !Array.isArray(couriers)) return;

    fleetLayerGroup.clearLayers();
    fleetIsochroneLayerGroup.clearLayers();
    fleetMarkersMap.clear();
    fleetPolylinesMap.clear();
    fleetIsochronesMap.clear();

    couriers.forEach(courier => {
      // 1. Route Polyline
      const polyline = L.polyline(courier.waypoints, {
        color: courier.color,
        weight: 3.5,
        opacity: 0.8,
        dashArray: '5, 7',
        className: 'animated-route-flow',
        lineJoin: 'round'
      }).addTo(fleetLayerGroup);
      fleetPolylinesMap.set(courier.id, polyline);

      // 2. Dual Reachability Isochrones (15-min and 30-min)
      const iso = courier.getDualIsochrones();
      const polygon15 = L.polygon(iso.polygon15, {
        color: '#10B981',
        weight: 1.5,
        fillColor: '#10B981',
        fillOpacity: 0.16,
        lineJoin: 'round'
      }).addTo(fleetIsochroneLayerGroup);

      const polygon30 = L.polygon(iso.polygon30, {
        color: '#F59E0B',
        weight: 1.2,
        fillColor: '#F59E0B',
        fillOpacity: 0.09,
        dashArray: '5, 6',
        lineJoin: 'round'
      }).addTo(fleetIsochroneLayerGroup);

      fleetIsochronesMap.set(courier.id, { polygon15, polygon30 });

      // 3. Directional Courier Beacon Marker
      const icon = L.divIcon({
        className: 'bhoj-fleet-divicon',
        html: `
          <div class="bhoj-fleet-courier-beacon" style="background-color: ${courier.color};" title="${courier.name}">
            <div class="bhoj-fleet-radar-ring" style="border: 2px solid ${courier.color};"></div>
            <div class="courier-heading-arrow" id="fleet-arrow-${courier.id}" style="transform: rotate(${courier.currentHeading}deg);">
              <svg class="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/>
              </svg>
            </div>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        popupAnchor: [0, -16]
      });

      const marker = L.marker(courier.currentCoord, {
        icon: icon,
        zIndexOffset: 950
      }).addTo(fleetLayerGroup);

      marker.bindPopup(`
        <div class="text-xs font-mono space-y-1 p-0.5">
          <div class="flex items-center gap-1.5 font-bold text-[#141E18]">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color: ${courier.color};"></span>
            <span>${courier.name} (${courier.id})</span>
          </div>
          <p class="text-[#525B55] text-[11px]">${courier.vehicleType} &bull; ${courier.corridor}</p>
          <div class="pt-1 border-t border-[#DCD9D0] text-[10px] space-y-0.5">
            <div>Base Speed: <strong>${courier.baseSpeedKmH} km/h</strong></div>
            <div>Route Distance: <strong>${courier.totalDistanceKm} km</strong></div>
          </div>
        </div>
      `);

      fleetMarkersMap.set(courier.id, marker);
    });
  }

  function updateFleetMapPositions(telemetryList) {
    if (!Array.isArray(telemetryList)) return;

    telemetryList.forEach(t => {
      const marker = fleetMarkersMap.get(t.id);
      if (marker && typeof marker.setLatLng === 'function') {
        marker.setLatLng(t.currentCoord);
      }

      const arrow = document.getElementById(`fleet-arrow-${t.id}`);
      if (arrow) {
        arrow.style.transform = `rotate(${t.heading}deg)`;
      }

      if (isochronesVisible && t.isochrones) {
        const isoEntry = fleetIsochronesMap.get(t.id);
        if (isoEntry) {
          if (isoEntry.polygon15 && t.isochrones.polygon15) {
            isoEntry.polygon15.setLatLngs(t.isochrones.polygon15);
          }
          if (isoEntry.polygon30 && t.isochrones.polygon30) {
            isoEntry.polygon30.setLatLngs(t.isochrones.polygon30);
          }
        }
      }
    });
  }

  function renderFleetTelemetryHUD(telemetryList) {
    const container = document.getElementById('fleet-courier-cards-container');
    if (!container || !Array.isArray(telemetryList)) return;

    let html = '';
    telemetryList.forEach(t => {
      const isComplete = t.progressPercent >= 100;
      const statusBadge = isComplete
        ? `<span class="px-1.5 py-0.5 rounded bg-[#E8F3EE] text-[#1B4332] text-[9px] font-bold">ARRIVED</span>`
        : (t.isRunning && !t.isPaused
          ? `<span class="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#B45309] text-[9px] font-bold">IN-TRANSIT</span>`
          : (t.isPaused
            ? `<span class="px-1.5 py-0.5 rounded bg-[#FAF9F6] text-[#525B55] text-[9px] font-bold">PAUSED</span>`
            : `<span class="px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#525B55] text-[9px] font-bold">IDLE</span>`));

      const corridorBadge = t.corridor === 'Delhi/NCR'
        ? `<span class="text-[9px] text-[#10B981] font-bold">Delhi/NCR</span>`
        : `<span class="text-[9px] text-[#B45309] font-bold">Punjab NH-44</span>`;

      html += `
        <div class="fleet-telemetry-card p-2 bg-white border border-[#DCD9D0] rounded space-y-1 cursor-pointer hover:border-[#1B4332]"
             tabindex="0"
             role="button"
             data-action="focus-courier"
             data-courier-id="${t.id}"
             data-lat="${t.currentCoord[0]}"
             data-lng="${t.currentCoord[1]}"
             aria-label="Focus map on courier ${t.name}">
          <div class="flex items-center justify-between border-b border-[#DCD9D0]/70 pb-1 gap-1">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${t.color};"></span>
              <strong class="text-[#141E18] text-[10px] sm:text-[11px] font-bold whitespace-nowrap">${t.name}</strong>
            </div>
            <div class="shrink-0">${statusBadge}</div>
          </div>
          <div class="flex items-center justify-between text-[9px] text-[#525B55] gap-1">
            <span class="truncate">${t.vehicleType}</span>
            <span class="shrink-0">${corridorBadge}</span>
          </div>
          <div class="grid grid-cols-2 gap-x-1.5 gap-y-0.5 text-[9px] text-[#525B55] pt-0.5 font-mono">
            <div>Speed: <strong class="text-[#141E18]">${t.speedKmH} km/h</strong></div>
            <div>ETA: <strong class="text-[#141E18]">${t.etaMinutes} min</strong></div>
            <div>Rem: <strong class="text-[#141E18]">${t.distanceRemainingKm} km</strong></div>
            <div>Heading: <strong class="text-[#141E18]">${t.heading}&deg;</strong></div>
          </div>
          <!-- Progress Bar -->
          <div class="w-full bg-[#EFECE6] h-1.5 rounded-full overflow-hidden mt-1">
            <div class="h-full transition-all duration-100" style="background-color: ${t.color}; width: ${t.progressPercent}%;"></div>
          </div>
        </div>
      `;
    });

    container.innerHTML = html;

    // Attach keyboard navigation listeners (Enter / Space) to cards
    container.querySelectorAll('.fleet-telemetry-card').forEach(card => {
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const lat = parseFloat(card.getAttribute('data-lat'));
          const lng = parseFloat(card.getAttribute('data-lng'));
          if (!isNaN(lat) && !isNaN(lng) && reliefMap) {
            reliefMap.setView([lat, lng], 15, { animate: true });
            const courierId = card.getAttribute('data-courier-id');
            const marker = fleetMarkersMap.get(courierId);
            if (marker) marker.openPopup();
          }
        }
      });
    });
  }

  function wireFleetControls() {
    const fleet = global.BhojTransitSimulator.fleet;
    const playBtn = document.getElementById('btn-fleet-play');
    const pauseBtn = document.getElementById('btn-fleet-pause');
    const resetBtn = document.getElementById('btn-fleet-reset');
    const isoBtn = document.getElementById('btn-toggle-isochrones');
    const drawerBtn = document.getElementById('btn-toggle-fleet-drawer');
    const drawerText = document.getElementById('fleet-drawer-toggle-text');
    const drawer = document.getElementById('fleet-telemetry-hud');

    if (playBtn) {
      playBtn.onclick = function () {
        fleet.startAll(currentFleetSpeed || 1);
        playBtn.classList.add('hidden');
        if (pauseBtn) pauseBtn.classList.remove('hidden');
      };
    }

    if (pauseBtn) {
      pauseBtn.onclick = function () {
        fleet.pauseAll();
        pauseBtn.classList.add('hidden');
        if (playBtn) playBtn.classList.remove('hidden');
      };
    }

    if (resetBtn) {
      resetBtn.onclick = function () {
        fleet.stopAll();
        const couriers = fleet.loadPresetFleet();
        renderFleetMarkersAndIsochrones(couriers);
        renderFleetTelemetryHUD(fleet.getFleetTelemetry());
        if (pauseBtn) pauseBtn.classList.add('hidden');
        if (playBtn) playBtn.classList.remove('hidden');
      };
    }

    // Speed selector buttons
    document.querySelectorAll('.fleet-speed-btn').forEach(btn => {
      btn.onclick = function () {
        document.querySelectorAll('.fleet-speed-btn').forEach(b => {
          b.classList.remove('bg-[#E8F3EE]', 'text-[#1B4332]');
          b.classList.add('bg-white');
        });
        btn.classList.add('bg-[#E8F3EE]', 'text-[#1B4332]');
        btn.classList.remove('bg-white');

        const speed = parseInt(btn.getAttribute('data-speed'), 10) || 1;
        currentFleetSpeed = speed;
        if (fleet.isFleetRunning && !fleet.isFleetPaused) {
          fleet.startAll(speed);
        }
      };
    });

    // Isochrone toggle button
    if (isoBtn) {
      isoBtn.onclick = function () {
        isochronesVisible = !isochronesVisible;
        if (isochronesVisible) {
          if (reliefMap && !reliefMap.hasLayer(fleetIsochroneLayerGroup)) {
            reliefMap.addLayer(fleetIsochroneLayerGroup);
          }
          isoBtn.innerHTML = '<span>⏱ Isochrones: ON</span>';
          isoBtn.classList.remove('bg-white', 'text-[#525B55]');
          isoBtn.classList.add('bg-[#E8F3EE]', 'text-[#1B4332]', 'border-[#A3C9B8]');
          isoBtn.setAttribute('aria-pressed', 'true');
        } else {
          if (reliefMap && reliefMap.hasLayer(fleetIsochroneLayerGroup)) {
            reliefMap.removeLayer(fleetIsochroneLayerGroup);
          }
          isoBtn.innerHTML = '<span>⏱ Isochrones: OFF</span>';
          isoBtn.classList.add('bg-white', 'text-[#525B55]');
          isoBtn.classList.remove('bg-[#E8F3EE]', 'text-[#1B4332]', 'border-[#A3C9B8]');
          isoBtn.setAttribute('aria-pressed', 'false');
        }
      };
    }

    // Map Legend popover toggle button
    const legendBtn = document.getElementById('btn-toggle-map-legend');
    const legendPopover = document.getElementById('dynamic-map-legend');
    if (legendBtn && legendPopover) {
      legendBtn.onclick = function (e) {
        e.stopPropagation();
        legendPopover.classList.toggle('hidden');
        const isOpen = !legendPopover.classList.contains('hidden');
        legendBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      };

      document.addEventListener('click', function (e) {
        if (!legendPopover.classList.contains('hidden') && !legendPopover.contains(e.target) && !legendBtn.contains(e.target)) {
          legendPopover.classList.add('hidden');
          legendBtn.setAttribute('aria-expanded', 'false');
        }
      });
    }

    // Corridor quick-focus buttons
    const focusDelhi = document.getElementById('btn-focus-delhi');
    const focusPunjab = document.getElementById('btn-focus-punjab');
    const focusDual = document.getElementById('btn-focus-dual');

    if (focusDelhi) {
      focusDelhi.onclick = function () {
        if (reliefMap) {
          reliefMap.fitBounds([[28.55, 77.02], [28.73, 77.40]], { padding: [30, 30] });
        }
      };
    }

    if (focusPunjab) {
      focusPunjab.onclick = function () {
        if (reliefMap) {
          reliefMap.fitBounds([[31.23, 75.52], [31.36, 75.75]], { padding: [30, 30] });
        }
      };
    }

    if (focusDual) {
      focusDual.onclick = function () {
        if (reliefMap) {
          reliefMap.fitBounds([[28.50, 75.50], [31.40, 77.45]], { padding: [35, 35] });
        }
      };
    }

    // Telemetry HUD drawer collapse/expand toggle
    if (drawerBtn && drawer) {
      drawerBtn.onclick = function () {
        isFleetDrawerOpen = !isFleetDrawerOpen;
        const container = document.getElementById('fleet-courier-cards-container');
        if (container) {
          if (isFleetDrawerOpen) {
            container.classList.remove('hidden');
            if (drawerText) drawerText.textContent = 'Telemetry HUD ▼';
          } else {
            container.classList.add('hidden');
            if (drawerText) drawerText.textContent = 'Telemetry HUD ▲';
          }
        }
      };
    }

    // Courier card click delegation to zoom/pan
    if (drawer) {
      drawer.addEventListener('click', function (e) {
        const card = e.target.closest('[data-action="focus-courier"]');
        if (!card) return;
        const lat = parseFloat(card.getAttribute('data-lat'));
        const lng = parseFloat(card.getAttribute('data-lng'));
        if (!isNaN(lat) && !isNaN(lng) && reliefMap) {
          reliefMap.setView([lat, lng], 15, { animate: true });
          const courierId = card.getAttribute('data-courier-id');
          const marker = fleetMarkersMap.get(courierId);
          if (marker) marker.openPopup();
        }
      });
    }
  }

  function setupQrVerification() {
    const verifyBtn = document.getElementById('btn-verify-qr-pass');
    const qrInput = document.getElementById('pod-qr-input');
    const feedbackEl = document.getElementById('pod-qr-feedback');
    const pinInput = document.getElementById('pod-pin-input');

    if (verifyBtn && qrInput) {
      verifyBtn.onclick = function () {
        const payload = qrInput.value.trim();
        if (!payload) {
          if (feedbackEl) {
            feedbackEl.textContent = 'Please enter or paste QR pass payload.';
            feedbackEl.className = 'text-[11px] font-mono text-[#C84B31] block';
          }
          return;
        }

        if (global.BhojQRPass && typeof global.BhojQRPass.verifyPass === 'function') {
          const result = global.BhojQRPass.verifyPass(payload);
          if (result.isValid) {
            if (feedbackEl) {
              feedbackEl.textContent = `✓ ${result.message} (Pass ID: ${result.pass.passId})`;
              feedbackEl.className = 'text-[11px] font-mono text-[#1B4332] font-bold block';
            }
            if (result.pass && result.pass.handoverSecurity && result.pass.handoverSecurity.handoverPin) {
              if (pinInput) {
                pinInput.value = result.pass.handoverSecurity.handoverPin;
                pinInput.classList.remove('is-invalid');
              }
            }
            if (global.BhojToast) {
              global.BhojToast.success('FSSAI QR Pass Authenticated! PIN auto-filled.');
            }
          } else {
            if (feedbackEl) {
              feedbackEl.textContent = `✗ Verification Failed: [${result.code}] ${result.message}`;
              feedbackEl.className = 'text-[11px] font-mono text-[#C84B31] font-bold block';
            }
            if (global.BhojToast) {
              global.BhojToast.error(`QR Verification Rejected: ${result.code}`);
            }
          }
        }
      };
    }
  }

  function initVolunteer() {
    if (global.BhojStore && typeof global.BhojStore.initStore === 'function') {
      global.BhojStore.initStore();
    }

    initReliefMap();
    setupToolbarListeners();
    setupEventDelegation();
    setupTransitSimulator();
    setupFleetSimulation();
    setupQrVerification();
    setupShelterAssignModal();
    setupHandoverPodModal();
    setupCelebrationModal();
    setupStoreSync();

    renderFeed();
    startDynamicExpiryTicker();
    checkUrlClaim();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVolunteer);
  } else {
    initVolunteer();
  }

})(typeof window !== 'undefined' ? window : this);
