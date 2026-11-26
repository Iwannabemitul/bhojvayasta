/**
 * BhojVayasta - Surplus Food Dispatch Report Portal & Safety Gate Logic
 * File: js/donate.js
 * 
 * Theme: Warm Editorial & Civic Logistics
 * Preserves 100% of BhojStore logic and calculations
 */

(function (global) {
  'use strict';

  let donorMap = null;
  let donorMarker = null;

  const DEFAULT_LAT = 28.6280;
  const DEFAULT_LNG = 77.2190;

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

  function getLocalDateTimeString(offsetHours = 0) {
    const d = new Date(Date.now() - offsetHours * 60 * 60 * 1000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }

  function formatExpiryTime(hoursFromNow) {
    const expiryDate = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
    const now = new Date();

    const isToday = expiryDate.toDateString() === now.toDateString();
    const timeStr = expiryDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (isToday) {
      return `Today at ${timeStr}`;
    } else {
      const dayStr = expiryDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
      return `${dayStr} at ${timeStr}`;
    }
  }

  // ==========================================
  // 1. Calculations: Weight & Safe Window
  // ==========================================
  function pulsePreviewElement(el) {
    if (!el || typeof gsap === 'undefined') return;
    try {
      gsap.killTweensOf(el);
      gsap.fromTo(el, 
        { scale: 1.05, opacity: 0.8 }, 
        { scale: 1, opacity: 1, duration: 0.16, ease: 'power1.out', clearProps: 'transform,opacity' }
      );
    } catch (e) {
      // Graceful fallback
    }
  }

  function updateCalculations() {
    const servingsInput = document.getElementById('servings-input');
    const servings = Math.max(1, parseInt(servingsInput ? servingsInput.value : 120, 10) || 120);

    const weightKg = (servings * 0.45).toFixed(1);
    const weightDisplay = weightKg >= 1000 
      ? `${(weightKg / 1000).toFixed(2)} MT (${weightKg} kg)` 
      : `${weightKg} kg`;

    const calcWeightEl = document.getElementById('calc-weight-kg');
    const calcPeopleEl = document.getElementById('calc-people-fed');
    const previewServingsEl = document.getElementById('preview-servings');
    const previewWeightEl = document.getElementById('preview-weight');

    if (calcWeightEl) calcWeightEl.textContent = weightDisplay;
    if (calcPeopleEl) calcPeopleEl.textContent = `${servings} People`;
    if (previewServingsEl) {
      previewServingsEl.textContent = `${servings} serv`;
      pulsePreviewElement(previewServingsEl);
    }
    if (previewWeightEl) {
      previewWeightEl.textContent = `${weightKg} kg`;
    }

    const shelfLifeInput = document.getElementById('shelf-life');
    const shelfLifeHours = parseInt(shelfLifeInput ? shelfLifeInput.value : 4, 10) || 4;

    const shelfLifeDisplay = document.getElementById('shelf-life-display');
    const urgencyBadge = document.getElementById('urgency-badge');
    const expiryTimestampEl = document.getElementById('calc-expiry-timestamp');
    const previewExpiryEl = document.getElementById('preview-expiry');

    if (shelfLifeDisplay) shelfLifeDisplay.textContent = `${shelfLifeHours} Hours`;
    if (expiryTimestampEl) expiryTimestampEl.textContent = formatExpiryTime(shelfLifeHours);
    if (previewExpiryEl) previewExpiryEl.textContent = `${shelfLifeHours}h left`;

    if (urgencyBadge) {
      if (shelfLifeHours < 3) {
        urgencyBadge.textContent = 'Critical < 3 hrs';
        urgencyBadge.className = 'px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FEF2F2] text-[#C84B31] border border-[#FCA5A5]';
      } else if (shelfLifeHours <= 6) {
        urgencyBadge.textContent = 'Moderate 3-6 hrs';
        urgencyBadge.className = 'px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]';
      } else {
        urgencyBadge.textContent = 'Stable > 6 hrs';
        urgencyBadge.className = 'px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#E8F3EE] text-[#1B4332] border border-[#A3C9B8]';
      }
    }
  }

  // ==========================================
  // 2. Mandatory Food Safety & Hygiene Checklist Gate
  // ==========================================
  function updateHygieneGate() {
    const chkTemp = document.getElementById('chk-temp-check');
    const chkPackaging = document.getElementById('chk-packaging');
    const chkSpoilage = document.getElementById('chk-no-spoilage');

    const isTemp = chkTemp ? chkTemp.checked : false;
    const isPack = chkPackaging ? chkPackaging.checked : false;
    const isSpoil = chkSpoilage ? chkSpoilage.checked : false;

    let checkedCount = 0;
    if (isTemp) checkedCount++;
    if (isPack) checkedCount++;
    if (isSpoil) checkedCount++;

    const progressPct = Math.round((checkedCount / 3) * 100);

    const countText = document.getElementById('compliance-count-text');
    const pctText = document.getElementById('compliance-progress-pct');
    const progressBar = document.getElementById('compliance-progress-bar');
    const complianceBadge = document.getElementById('compliance-badge');
    const gateLockMsg = document.getElementById('gate-lock-message');
    const btnSubmit = document.getElementById('btn-submit-dispatch');
    const btnSubmitLabel = document.getElementById('btn-submit-label');

    if (countText) countText.textContent = `${checkedCount} / 3 Checked`;
    if (pctText) pctText.textContent = `${progressPct}%`;
    if (progressBar) progressBar.style.width = `${progressPct}%`;

    if (complianceBadge) {
      if (checkedCount === 3) {
        complianceBadge.className = 'px-3 py-1 rounded text-xs font-mono font-bold bg-[#E8F3EE] text-[#1B4332] border border-[#A3C9B8]';
      } else {
        complianceBadge.className = 'px-3 py-1 rounded text-xs font-mono font-bold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]';
      }
    }

    if (btnSubmit) {
      if (checkedCount === 3) {
        btnSubmit.disabled = false;
        btnSubmit.className = 'w-full flex items-center justify-center gap-2 px-8 py-3.5 rounded text-sm font-semibold uppercase tracking-wider bg-[#C84B31] hover:bg-[#A83820] text-white cursor-pointer shadow-sm transition-all duration-200';
        if (btnSubmitLabel) btnSubmitLabel.textContent = 'Send Food to Relief Network (Ready for Pickup)';

        if (gateLockMsg) {
          gateLockMsg.className = 'p-3 rounded bg-[#E8F3EE] border border-[#A3C9B8] text-xs text-[#1B4332] font-mono';
          gateLockMsg.innerHTML = '<strong>All 3 safety checks verified.</strong> Ready for volunteer pickup.';
        }
      } else {
        btnSubmit.disabled = true;
        btnSubmit.className = 'w-full flex items-center justify-center gap-2 px-8 py-3.5 rounded text-sm font-semibold uppercase tracking-wider bg-[#EFECE6] text-[#525B55] border border-[#DCD9D0] cursor-not-allowed opacity-70 transition-all duration-200';
        if (btnSubmitLabel) btnSubmitLabel.textContent = `Unlock By Checking All 3 Boxes (${checkedCount}/3)`;

        if (gateLockMsg) {
          gateLockMsg.className = 'p-3 rounded bg-[#FEF3C7] border border-[#FDE68A] text-xs text-[#B45309] font-mono';
          gateLockMsg.innerHTML = 'Please check all 3 boxes above to submit your donation.';
        }
      }
    }
  }

  // ==========================================
  // 3. Leaflet Mini Map (Key-Free OpenStreetMap)
  // ==========================================
  function initDonorMap() {
    const mapContainer = document.getElementById('donor-map');
    if (!mapContainer || typeof L === 'undefined') return;

    try {
      donorMap = L.map('donor-map', {
        center: [DEFAULT_LAT, DEFAULT_LNG],
        zoom: 11,
        zoomControl: true,
        scrollWheelZoom: false
      });

      // Reliable Key-Free Map Tiles: Esri World Street Map (Enterprise CDN, No API key, No 403 blocks on file:/// or localhost)
      const primaryTiles = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &bull; Map &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 18
      });

      primaryTiles.on('tileerror', function (err) {
        if (err && err.tile && err.coords) {
          err.tile.src = `https://a.tile.openstreetmap.fr/osmfr/${err.coords.z}/${err.coords.x}/${err.coords.y}.png`;
        }
      });

      primaryTiles.addTo(donorMap);

      const pinIcon = L.divIcon({
        className: 'bhoj-pin-divicon',
        html: `
          <div class="bhoj-svg-pin-wrapper active-route-pin">
            <svg width="30" height="38" viewBox="0 0 30 38" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M15 37C15 37 28 24.5 28 14C28 6.82 22.18 1 15 1C7.82 1 2 6.82 2 14C2 24.5 15 37 15 37Z" fill="#C84B31" stroke="#FFFFFF" stroke-width="1.8"/>
              <circle cx="15" cy="14" r="8.5" fill="rgba(255,255,255,0.2)"/>
              <g transform="translate(9, 8)" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
                <circle cx="6" cy="6" r="4.5" />
                <path d="M6 3.5v5M3.5 6h5" />
              </g>
            </svg>
          </div>
        `,
        iconSize: [30, 38],
        iconAnchor: [15, 37],
        popupAnchor: [0, -37]
      });

      donorMarker = L.marker([DEFAULT_LAT, DEFAULT_LNG], {
        draggable: true,
        icon: pinIcon
      }).addTo(donorMap);

      donorMarker.bindPopup('<strong>Pickup Location</strong><br>Drag pin or click map to move');

      donorMarker.on('dragend', function (e) {
        const coord = e.target.getLatLng();
        setCoordinates(coord.lat, coord.lng);
      });

      donorMap.on('click', function (e) {
        donorMarker.setLatLng(e.latlng);
        setCoordinates(e.latlng.lat, e.latlng.lng);
      });

      // Browser Live Geolocation Button Handler
      const gpsBtn = document.getElementById('btn-donor-gps');
      const gpsBtnText = document.getElementById('btn-donor-gps-text');

      if (gpsBtn) {
        gpsBtn.addEventListener('click', function () {
          if (!navigator.geolocation) {
            if (global.BhojToast) global.BhojToast.error('Geolocation is not supported by your browser.');
            return;
          }

          if (gpsBtnText) gpsBtnText.textContent = 'Acquiring GPS fix...';
          gpsBtn.disabled = true;

          navigator.geolocation.getCurrentPosition(
            async function (pos) {
              if (gpsBtnText) gpsBtnText.textContent = 'Use My Current GPS Location';
              gpsBtn.disabled = false;

              const lat = pos.coords.latitude;
              const lng = pos.coords.longitude;
              const accuracy = Math.round(pos.coords.accuracy || 25);

              donorMarker.setLatLng([lat, lng]);
              donorMap.flyTo([lat, lng], 14, { duration: 1.2 });
              setCoordinates(lat, lng);

              // Attempt Nominatim reverse geocode
              try {
                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`, {
                  headers: { 'Accept': 'application/json' }
                });
                if (res.ok) {
                  const data = await res.json();
                  const address = data.display_name || (data.address ? `${data.address.road || ''}, ${data.address.suburb || data.address.city || ''}` : '');
                  if (address) {
                    setCoordinates(lat, lng, address);
                    if (global.BhojToast) global.BhojToast.success(`Located at ${address.split(',')[0]} (±${accuracy}m)`);
                    return;
                  }
                }
              } catch (geoErr) {
                console.warn('[BhojDonate] Reverse geocode error:', geoErr);
              }

              if (global.BhojToast) {
                global.BhojToast.success(`GPS coordinates captured: [${lat.toFixed(4)}, ${lng.toFixed(4)}] (±${accuracy}m)`);
              }
            },
            function (err) {
              if (gpsBtnText) gpsBtnText.textContent = 'Use My Current GPS Location';
              gpsBtn.disabled = false;
              console.warn('[BhojDonate] Geolocation error:', err);
              if (global.BhojToast) {
                global.BhojToast.error('Could not get GPS fix. Please select a quick preset or click on the map.');
              }
            },
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
          );
        });
      }

      const presetContainer = document.getElementById('location-presets');
      if (presetContainer) {
        presetContainer.addEventListener('click', function (e) {
          const btn = e.target.closest('.btn-location-preset');
          if (!btn) return;

          const lat = parseFloat(btn.getAttribute('data-lat'));
          const lng = parseFloat(btn.getAttribute('data-lng'));
          const addr = btn.getAttribute('data-addr');

          if (lat && lng) {
            setCoordinates(lat, lng, addr);
            donorMarker.setLatLng([lat, lng]);
            donorMap.flyTo([lat, lng], 13, { duration: 1 });
          }
        });
      }

    } catch (e) {
      console.error('[BhojDonate] Failed to initialize Leaflet donor map:', e);
    }
  }

  function setCoordinates(lat, lng, addressText = null) {
    const latInput = document.getElementById('donor-lat');
    const lngInput = document.getElementById('donor-lng');
    const coordsReadout = document.getElementById('coords-readout');
    const addrInput = document.getElementById('donor-address');
    const previewAddr = document.getElementById('preview-address');

    const formattedLat = parseFloat(lat).toFixed(4);
    const formattedLng = parseFloat(lng).toFixed(4);

    if (latInput) latInput.value = formattedLat;
    if (lngInput) lngInput.value = formattedLng;
    if (coordsReadout) coordsReadout.textContent = `Lat: ${formattedLat}, Lng: ${formattedLng}`;

    if (addressText && addrInput) {
      addrInput.value = addressText;
    }

    if (previewAddr) {
      const currentAddr = addrInput ? addrInput.value : `${formattedLat}, ${formattedLng}`;
      previewAddr.textContent = currentAddr;
    }
  }

  // ==========================================
  // 3b. Interactive 4-Step Tabbed Wizard with Inline Accessible Validation
  // ==========================================
  let currentStep = 1;

  /**
   * Accessible Inline Form Validation:
   * Sets aria-invalid, aria-describedby, .is-invalid border class, and displays
   * descriptive error element without relying solely on transient toasts (WCAG 3.3.1 & 3.3.2).
   */
  function setFieldError(fieldId, errorElementId, message) {
    const field = document.getElementById(fieldId);
    const errEl = document.getElementById(errorElementId);
    if (field) {
      field.classList.add('is-invalid');
      field.setAttribute('aria-invalid', 'true');
      if (errEl) {
        field.setAttribute('aria-describedby', errorElementId);
      }
    }
    if (errEl) {
      const msgSpan = errEl.querySelector('span');
      if (msgSpan) {
        msgSpan.textContent = message;
      } else {
        errEl.textContent = message;
      }
      errEl.classList.remove('hidden');
    }
  }

  function clearFieldError(fieldId, errorElementId) {
    const field = document.getElementById(fieldId);
    const errEl = document.getElementById(errorElementId);
    if (field) {
      field.classList.remove('is-invalid');
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
    if (errEl) {
      errEl.classList.add('hidden');
    }
  }

  function validateStep(step) {
    let isValid = true;
    let firstInvalidEl = null;

    if (step === 1) {
      const name = (document.getElementById('donor-name')?.value || '').trim();
      const person = (document.getElementById('contact-person')?.value || '').trim();
      const phone = (document.getElementById('contact-phone')?.value || '').trim();

      if (!name) {
        setFieldError('donor-name', 'donor-name-error', 'Please enter your kitchen or organization name.');
        if (!firstInvalidEl) firstInvalidEl = document.getElementById('donor-name');
        isValid = false;
      } else {
        clearFieldError('donor-name', 'donor-name-error');
      }

      if (!person) {
        setFieldError('contact-person', 'contact-person-error', 'Please enter the contact person name.');
        if (!firstInvalidEl) firstInvalidEl = document.getElementById('contact-person');
        isValid = false;
      } else {
        clearFieldError('contact-person', 'contact-person-error');
      }

      if (!phone) {
        setFieldError('contact-phone', 'contact-phone-error', 'Please enter a contact phone number.');
        if (!firstInvalidEl) firstInvalidEl = document.getElementById('contact-phone');
        isValid = false;
      } else {
        clearFieldError('contact-phone', 'contact-phone-error');
      }

      if (!isValid) {
        if (global.BhojToast) global.BhojToast.warning('Please complete the required organization details highlighted below.');
        firstInvalidEl?.focus();
        return false;
      }
    } else if (step === 2) {
      const items = (document.getElementById('food-items-desc')?.value || '').trim();
      if (!items) {
        setFieldError('food-items-desc', 'food-items-desc-error', 'Please describe the food items and dishes.');
        document.getElementById('food-items-desc')?.focus();
        if (global.BhojToast) global.BhojToast.warning('Please list the food items before continuing.');
        return false;
      } else {
        clearFieldError('food-items-desc', 'food-items-desc-error');
      }
    } else if (step === 3) {
      const addr = (document.getElementById('donor-address')?.value || '').trim();
      if (!addr) {
        setFieldError('donor-address', 'donor-address-error', 'Please enter the pickup address and gate instructions.');
        document.getElementById('donor-address')?.focus();
        if (global.BhojToast) global.BhojToast.warning('Please enter the pickup address before continuing.');
        return false;
      } else {
        clearFieldError('donor-address', 'donor-address-error');
      }
    }
    return true;
  }

  function goToStep(targetStep, bypassValidation = false) {
    targetStep = parseInt(targetStep, 10);
    if (isNaN(targetStep) || targetStep < 1 || targetStep > 4) return;

    if (!bypassValidation && targetStep > currentStep) {
      for (let s = currentStep; s < targetStep; s++) {
        if (!validateStep(s)) return;
      }
    }

    const previousStep = currentStep;
    currentStep = targetStep;

    const incomingPanel = document.getElementById(`step-panel-${currentStep}`);
    const outgoingPanel = document.getElementById(`step-panel-${previousStep}`);

    // GSAP 3.12 Directional Slide-Fade Wizard Transition
    if (typeof gsap !== 'undefined' && incomingPanel && outgoingPanel && previousStep !== currentStep) {
      const isForward = currentStep > previousStep;

      // Animate outgoing panel out slightly (slide-fade)
      gsap.to(outgoingPanel, {
        opacity: 0,
        x: isForward ? -20 : 20,
        duration: 0.18,
        ease: 'power2.in',
        onComplete: () => {
          outgoingPanel.classList.add('hidden');
          outgoingPanel.classList.remove('tab-content-active');
          gsap.set(outgoingPanel, { clearProps: 'all' });

          // Reveal and animate incoming panel in (slide-fade)
          incomingPanel.classList.remove('hidden');
          incomingPanel.classList.add('tab-content-active');
          gsap.fromTo(incomingPanel,
            { opacity: 0, x: isForward ? 24 : -24 },
            {
              opacity: 1,
              x: 0,
              duration: 0.28,
              ease: 'power2.out',
              clearProps: 'all',
              onComplete: () => {
                if (currentStep === 3 && donorMap) {
                  donorMap.invalidateSize();
                }
              }
            }
          );
        }
      });
    } else {
      // Synchronous fallback
      const panels = document.querySelectorAll('.step-panel');
      panels.forEach((p, idx) => {
        if (idx + 1 === currentStep) {
          p.classList.remove('hidden');
          p.classList.add('tab-content-active');
        } else {
          p.classList.add('hidden');
          p.classList.remove('tab-content-active');
        }
      });
      if (currentStep === 3 && donorMap) {
        setTimeout(() => donorMap.invalidateSize(), 100);
      }
    }

    const tabButtons = document.querySelectorAll('.step-tab-btn');
    tabButtons.forEach((tab) => {
      const step = parseInt(tab.getAttribute('data-step'), 10);
      const badge = tab.querySelector('.step-tab-badge');
      const numLabel = tab.querySelector('.step-tab-num');
      const borderR = step !== 4 ? 'border-r border-[#DCD9D0]' : '';

      if (step === currentStep) {
        tab.className = `step-tab-btn active p-3 sm:p-4 text-left ${borderR} border-b-2 border-b-[#C84B31] bg-white transition-all flex items-start gap-2.5`;
        tab.setAttribute('aria-selected', 'true');
        if (badge) {
          badge.className = 'step-tab-badge w-5 h-5 rounded-none bg-[#C84B31] text-white flex items-center justify-center font-bold text-[10px] shrink-0 font-mono transition-colors';
          badge.textContent = `0${step}`;
        }
        if (numLabel) {
          numLabel.className = 'text-[9px] uppercase font-bold text-[#C84B31] tracking-wider step-tab-num';
        }
      } else if (step < currentStep) {
        tab.className = `step-tab-btn completed p-3 sm:p-4 text-left ${borderR} border-b-2 border-b-transparent bg-[#FAF9F6] transition-all flex items-start gap-2.5`;
        tab.setAttribute('aria-selected', 'false');
        if (badge) {
          badge.className = 'step-tab-badge w-5 h-5 rounded-none bg-[#E8F3EE] text-[#1B4332] border border-[#A3C9B8] flex items-center justify-center font-bold text-[10px] shrink-0 font-mono transition-colors';
          badge.innerHTML = `<svg class="w-3 h-3 text-[#1B4332]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>`;
        }
        if (numLabel) {
          numLabel.className = 'text-[9px] uppercase font-bold text-[#1B4332] tracking-wider step-tab-num';
        }
      } else {
        tab.className = `step-tab-btn p-3 sm:p-4 text-left ${borderR} border-b-2 border-b-transparent bg-[#FAF9F6] hover:bg-white/60 transition-all flex items-start gap-2.5`;
        tab.setAttribute('aria-selected', 'false');
        if (badge) {
          badge.className = 'step-tab-badge w-5 h-5 rounded-none bg-[#EFECE6] text-[#525B55] flex items-center justify-center font-bold text-[10px] shrink-0 font-mono transition-colors';
          badge.textContent = `0${step}`;
        }
        if (numLabel) {
          numLabel.className = 'text-[9px] uppercase font-bold text-[#525B55] tracking-wider step-tab-num';
        }
      }
    });

    if (currentStep === 3 && donorMap) {
      setTimeout(() => {
        donorMap.invalidateSize();
      }, 100);
    }
  }

  function setupStepTabs() {
    const tabButtons = document.querySelectorAll('.step-tab-btn');
    tabButtons.forEach((tab) => {
      tab.addEventListener('click', function () {
        const step = this.getAttribute('data-step');
        goToStep(step, false);
      });
    });

    document.querySelectorAll('.btn-step-next').forEach((btn) => {
      btn.addEventListener('click', function () {
        const next = this.getAttribute('data-next');
        goToStep(next, false);
      });
    });

    document.querySelectorAll('.btn-step-prev').forEach((btn) => {
      btn.addEventListener('click', function () {
        const prev = this.getAttribute('data-prev');
        goToStep(prev, true);
      });
    });
  }

  // ==========================================
  // 4. Live Feed Preview Card
  // ==========================================
  function setupLivePreview() {
    const donorNameInput = document.getElementById('donor-name');
    const foodDescInput = document.getElementById('food-items-desc');
    const dietSelect = document.getElementById('diet-type');
    const addressInput = document.getElementById('donor-address');
    const tempInput = document.getElementById('temperature-input');

    const previewDonor = document.getElementById('preview-donor');
    const previewDesc = document.getElementById('preview-description');
    const previewDiet = document.getElementById('preview-badge-diet');
    const previewType = document.getElementById('preview-badge-type');
    const previewTemp = document.getElementById('preview-temp');
    const previewTempTag = document.getElementById('preview-temp-tag');

    // Real-time reactive temperature updates (< 100ms response)
    function updatePreviewTemperature() {
      const val = (tempInput ? tempInput.value : '').trim() || '68°C';
      if (previewTemp) {
        previewTemp.textContent = val;
        pulsePreviewElement(previewTemp);
      }
      if (previewTempTag) {
        previewTempTag.textContent = val;
      }
    }

    if (tempInput) {
      tempInput.addEventListener('input', updatePreviewTemperature);
      updatePreviewTemperature();
    }

    if (donorNameInput && previewDonor) {
      donorNameInput.addEventListener('input', function () {
        previewDonor.textContent = this.value.trim() || 'Grand Imperial Wedding Banquet';
      });
    }

    if (addressInput) {
      addressInput.addEventListener('input', function () {
        const previewAddr = document.getElementById('preview-address');
        if (previewAddr) previewAddr.textContent = this.value.trim() || 'Barakhamba Road, Connaught Place, New Delhi';
      });
    }

    // Real-time reactive food items description (< 100ms response)
    if (foodDescInput && previewDesc) {
      foodDescInput.addEventListener('input', function () {
        previewDesc.textContent = this.value.trim() || 'Paneer curry, dal makhani, steamed rice, rotis in foil trays.';
        pulsePreviewElement(previewDesc);
      });
    }

    if (dietSelect && previewDiet) {
      dietSelect.addEventListener('change', function () {
        previewDiet.textContent = this.value;
      });
    }

    const foodTypeRadios = document.querySelectorAll('input[name="foodType"]');
    foodTypeRadios.forEach((radio) => {
      radio.addEventListener('change', function () {
        if (previewType) {
          previewType.textContent = this.value;
          if (this.value === 'Cooked Meals') {
            previewType.className = 'px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#E8F3EE] text-[#1B4332] border border-[#A3C9B8]';
          } else {
            previewType.className = 'px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]';
          }
        }

        document.querySelectorAll('.bhoj-radio-card').forEach((card) => {
          card.className = 'bhoj-radio-card cursor-pointer p-4 rounded border border-[#DCD9D0] bg-white transition-all flex items-start gap-3';
        });

        const parentCard = this.closest('.bhoj-radio-card');
        if (parentCard) {
          if (this.value === 'Cooked Meals') {
            parentCard.className = 'bhoj-radio-card cursor-pointer p-4 rounded border-2 border-[#1B4332] bg-[#E8F3EE] transition-all flex items-start gap-3';
          } else {
            parentCard.className = 'bhoj-radio-card cursor-pointer p-4 rounded border-2 border-[#C84B31] bg-[#FEF3C7] transition-all flex items-start gap-3';
          }
        }

        // Context-aware defaults for temperature, packaging, and safe window
        const packSelect = document.getElementById('packaging-type');
        const shelfInput = document.getElementById('shelf-life');

        if (this.value === 'Raw Produce') {
          if (tempInput) tempInput.value = '22°C (Ambient)';
          if (packSelect) packSelect.value = 'Commercial Ventilated Plastic Crates';
          if (shelfInput) shelfInput.value = 24;
        } else {
          if (tempInput) tempInput.value = '68°C';
          if (packSelect) packSelect.value = 'Sealed Aluminum Food-Grade Trays';
          if (shelfInput) shelfInput.value = 4;
        }
        updateCalculations();
        updatePreviewTemperature();
      });
    });
  }

  // ==========================================
  // 5. Recent Submissions Feed
  // ==========================================
  function renderRecentSubmissions() {
    if (!global.BhojStore) return;

    const listContainer = document.getElementById('recent-submissions-list');
    if (!listContainer) return;

    const dispatches = global.BhojStore.getDispatches();
    const recent = dispatches.slice(0, 3);

    if (recent.length === 0) {
      listContainer.innerHTML = `
        <div class="text-center py-3 text-xs text-[#525B55] font-mono">
          No dispatches submitted yet in this session.
        </div>
      `;
      return;
    }

    listContainer.innerHTML = recent
      .map((item) => {
        let statusBadge = 'status-available';
        if (item.status === 'In-Transit') statusBadge = 'status-intransit';
        if (item.status === 'Delivered') statusBadge = 'status-delivered';

        return `
          <div class="p-3 rounded bg-[#FAF9F6] border border-[#DCD9D0] flex items-center justify-between gap-3 text-xs">
            <div>
              <div class="flex items-center gap-1.5 font-mono">
                <span class="font-bold text-[#141E18]">${escapeHtml(item.id)}</span>
                <span class="text-[#DCD9D0]">•</span>
                <span class="font-sans font-medium text-[#141E18] truncate max-w-[150px]">${escapeHtml(item.donorName)}</span>
              </div>
              <div class="text-[11px] text-[#525B55] font-mono mt-0.5">
                ${item.servings} serv • ${escapeHtml(item.foodType)}
              </div>
            </div>
            <span class="status-pill ${statusBadge}">
              <span class="status-dot"></span>
              <span>${escapeHtml(item.status)}</span>
            </span>
          </div>
        `;
      })
      .join('');
  }

  // ==========================================
  // 6. Form Submission
  // ==========================================
  function setupFormSubmission() {
    const form = document.getElementById('dispatch-form');
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      const chkTemp = document.getElementById('chk-temp-check');
      const chkPackaging = document.getElementById('chk-packaging');
      const chkSpoilage = document.getElementById('chk-no-spoilage');

      if (!chkTemp.checked || !chkPackaging.checked || !chkSpoilage.checked) {
        if (global.BhojToast) {
          global.BhojToast.error('Please check all 3 safety boxes before submitting.');
        }
        document.getElementById('hygiene-gate-container')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }

      const donorName = (document.getElementById('donor-name')?.value || '').trim();
      const donorCategory = document.getElementById('donor-category')?.value || 'Wedding Banquet';
      const dietType = document.getElementById('diet-type')?.value || 'Vegetarian';
      const contactPerson = (document.getElementById('contact-person')?.value || '').trim();
      const contactPhone = (document.getElementById('contact-phone')?.value || '').trim();

      const foodTypeEl = document.querySelector('input[name="foodType"]:checked');
      const foodType = foodTypeEl ? foodTypeEl.value : 'Cooked Meals';

      const servings = parseInt(document.getElementById('servings-input')?.value || 120, 10);
      const foodDescription = (document.getElementById('food-items-desc')?.value || '').trim();
      const preparedTime = document.getElementById('prepared-time')?.value || new Date().toISOString();
      const shelfLifeHours = parseInt(document.getElementById('shelf-life')?.value || 4, 10);
      const packagingType = document.getElementById('packaging-type')?.value || 'Sealed Aluminum Food-Grade Trays';
      const storageTemp = document.getElementById('temperature-input')?.value || '68°C';

      const lat = parseFloat(document.getElementById('donor-lat')?.value || DEFAULT_LAT);
      const lng = parseFloat(document.getElementById('donor-lng')?.value || DEFAULT_LNG);
      const address = (document.getElementById('donor-address')?.value || 'Central Delhi Hub, New Delhi').trim();

      if (!donorName) {
        if (global.BhojToast) global.BhojToast.warning('Please enter the kitchen or organization name.');
        document.getElementById('donor-name')?.focus();
        return;
      }
      if (!contactPhone) {
        if (global.BhojToast) global.BhojToast.warning('Please enter a contact phone number.');
        document.getElementById('contact-phone')?.focus();
        return;
      }
      if (!foodDescription) {
        if (global.BhojToast) global.BhojToast.warning('Please list the food items.');
        document.getElementById('food-items-desc')?.focus();
        return;
      }

      const payload = {
        donorName,
        donorCategory,
        foodType,
        foodTitle: `${foodType}: ${foodDescription.split(',')[0]} (${servings} Servings)`,
        servings,
        dietType,
        cookedAt: new Date(preparedTime).toISOString(),
        shelfLifeHours,
        expiryTime: new Date(Date.now() + shelfLifeHours * 60 * 60 * 1000).toISOString(),
        lat,
        lng,
        address,
        contactPhone,
        contactPerson,
        itemsDescription: foodDescription,
        packagingType,
        storageTemp,
        temperatureRecorded: storageTemp,
        tempCheck: true,
        cleanPackaging: true,
        noSpoiledItems: true,
        hygieneCertified: true,
        notes: `Packed in ${packagingType}. Direct courier pickup authorized.`
      };

      try {
        const newDispatch = global.BhojStore.addDispatch(payload);

        if (global.BhojToast) {
          global.BhojToast.success(`Food donation posted! ID: ${newDispatch.id}. Opening live broadcast map...`);
        }

        showSuccessModal(newDispatch);

        form.reset();
        document.getElementById('servings-input').value = 120;
        document.getElementById('shelf-life').value = 4;
        document.getElementById('prepared-time').value = getLocalDateTimeString();
        updateCalculations();
        updateHygieneGate();
        renderRecentSubmissions();
        goToStep(1, true);

      } catch (err) {
        console.error('[BhojDonate] Error adding dispatch:', err);
        if (global.BhojToast) {
          global.BhojToast.error('Failed to submit dispatch.');
        }
      }
    });
  }

  function showSuccessModal(dispatch) {
    const modal = document.getElementById('success-modal');
    if (!modal) return;

    document.getElementById('modal-success-id').textContent = dispatch.id;
    document.getElementById('modal-success-servings').textContent = `${dispatch.servings} servings (~${(dispatch.servings * 0.45).toFixed(1)} kg)`;
    document.getElementById('modal-success-zone').textContent = dispatch.address;

    // Generate and render FSSAI Digital Dispatch Pass & SVG QR
    if (global.BhojQRPass && typeof global.BhojQRPass.generatePass === 'function') {
      try {
        const pass = global.BhojQRPass.generatePass(dispatch);
        const passIdEl = document.getElementById('modal-pass-id');
        if (passIdEl) passIdEl.textContent = pass.passId;
        const qrSvgContainer = document.getElementById('modal-pass-qr-svg');
        if (qrSvgContainer) {
          global.BhojQRPass.renderSvgQr(pass.qrPayload, qrSvgContainer, { size: 160 });
        }
      } catch (err) {
        console.warn('[BhojDonate] Failed to generate FSSAI QR pass:', err);
      }
    }

    const btnFeed = document.getElementById('btn-view-on-feed');
    if (btnFeed) btnFeed.href = `volunteer.html?claim=${dispatch.id}&mode=donor`;

    modal.classList.remove('hidden');
    trapModalFocus(modal, () => modal.classList.add('hidden'));
  }

  function setupModalDismiss() {
    const modal = document.getElementById('success-modal');
    const dismissBtn = document.getElementById('btn-modal-dismiss');

    if (dismissBtn && modal) {
      dismissBtn.onclick = () => modal.classList.add('hidden');
    }
    if (modal) {
      modal.onclick = (e) => {
        if (e.target === modal) modal.classList.add('hidden');
      };
    }
  }

  function initDonate() {
    const preparedTimeInput = document.getElementById('prepared-time');
    if (preparedTimeInput && !preparedTimeInput.value) {
      preparedTimeInput.value = getLocalDateTimeString();
    }

    const btnNow = document.getElementById('btn-cooked-just-now');
    const btn1hr = document.getElementById('btn-cooked-1hr');
    const btn2hr = document.getElementById('btn-cooked-2hr');

    if (btnNow) btnNow.onclick = () => { if (preparedTimeInput) preparedTimeInput.value = getLocalDateTimeString(0); };
    if (btn1hr) btn1hr.onclick = () => { if (preparedTimeInput) preparedTimeInput.value = getLocalDateTimeString(1); };
    if (btn2hr) btn2hr.onclick = () => { if (preparedTimeInput) preparedTimeInput.value = getLocalDateTimeString(2); };

    document.querySelectorAll('.btn-preset-servings').forEach((btn) => {
      btn.addEventListener('click', function () {
        const val = this.getAttribute('data-servings');
        const input = document.getElementById('servings-input');
        if (input && val) {
          input.value = val;
          updateCalculations();
        }
      });
    });

    const servingsInput = document.getElementById('servings-input');
    const shelfLifeInput = document.getElementById('shelf-life');

    if (servingsInput) servingsInput.addEventListener('input', updateCalculations);
    if (shelfLifeInput) shelfLifeInput.addEventListener('input', updateCalculations);

    ['chk-temp-check', 'chk-packaging', 'chk-no-spoilage'].forEach((id) => {
      const chk = document.getElementById(id);
      if (chk) chk.addEventListener('change', updateHygieneGate);
    });

    // Real-time input listeners to clear validation error styling upon user typing
    ['donor-name', 'contact-person', 'contact-phone', 'food-items-desc', 'donor-address'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => clearFieldError(id, `${id}-error`));
      }
    });

    initDonorMap();
    setupStepTabs();
    setupLivePreview();
    renderRecentSubmissions();
    setupFormSubmission();
    setupModalDismiss();

    updateCalculations();
    updateHygieneGate();

    if (global.BhojStore && typeof global.BhojStore.subscribe === 'function') {
      global.BhojStore.subscribe(function () {
        renderRecentSubmissions();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDonate);
  } else {
    initDonate();
  }

})(typeof window !== 'undefined' ? window : this);
