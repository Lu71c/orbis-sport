/* ==========================================================================
   MICHELANGELO SPORT - SPA ENGINE (MODALS, LOGIC & ORBIS TELEMETRY)
   ========================================================================== */

/* 0. ORBIS PRIVACY-FIRST ANALYTICS ENGINE (Zero Cookie • Zero IP • GDPR-Free) */
const ORBIS_ANALYTICS = (() => {
    const ENDPOINT = 'https://api.siteconsoleorbis.com/api/v1/analytics/hit';
    const SITE_ID = (document.body && document.body.getAttribute('data-orbis-site')) || 'orbis-sport';
    const DWELL_MS = 2000;
    const trackedSessionKeys = new Set();
    let activeModalTimer = null;

    function hasSessionFlag(key) {
        if (trackedSessionKeys.has(key)) return true;
        try {
            if (window.sessionStorage && sessionStorage.getItem(key) === '1') {
                trackedSessionKeys.add(key);
                return true;
            }
        } catch (_) {}
        return false;
    }

    function setSessionFlag(key) {
        trackedSessionKeys.add(key);
        try {
            if (window.sessionStorage) sessionStorage.setItem(key, '1');
        } catch (_) {}
    }

    function sendPulse(eventType, targetId, label = '') {
        if (!SITE_ID || !targetId) return;
        const params = new URLSearchParams({
            site_id: SITE_ID,
            event_type: eventType,
            target_id: targetId
        });
        if (label) params.set('label', label);

        const url = `${ENDPOINT}?${params.toString()}`;
        const payload = JSON.stringify({
            site_id: SITE_ID,
            event_type: eventType,
            target_id: targetId,
            label: label || ''
        });

        try {
            fetch(url, {
                method: 'POST',
                mode: 'cors',
                keepalive: true,
                headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                body: payload
            }).catch(() => {
                if (navigator.sendBeacon) {
                    try {
                        navigator.sendBeacon(url, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
                    } catch (_) {}
                }
            });
        } catch (_) {
            if (navigator.sendBeacon) {
                try {
                    navigator.sendBeacon(url, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
                } catch (_) {}
            }
        }
    }

    function trackPageView() {
        const lastSeg = (window.location.pathname.split('/').filter(Boolean).pop() || '').trim();
        const cleanPage = /\.html?$/i.test(lastSeg) ? lastSeg : 'index.html';
        const dedupKey = `orbis_pv_${SITE_ID}_${cleanPage}`;
        if (hasSessionFlag(dedupKey)) return;
        setSessionFlag(dedupKey);
        sendPulse('page_view', cleanPage);
    }

    function observeScrollSections() {
        const sections = document.querySelectorAll('[data-orbis-section]');
        if (!sections.length || !('IntersectionObserver' in window)) return;

        const activeTimers = new Map();
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                const secId = (entry.target.getAttribute('data-orbis-section') || '').trim();
                if (!secId) return;
                const secKey = `orbis_sec_${SITE_ID}_${secId}`;

                if (entry.isIntersecting) {
                    if (hasSessionFlag(secKey) || activeTimers.has(secId)) return;
                    const timerId = setTimeout(() => {
                        activeTimers.delete(secId);
                        if (hasSessionFlag(secKey)) return;
                        setSessionFlag(secKey);
                        sendPulse('section_view', secId);
                    }, DWELL_MS);
                    activeTimers.set(secId, timerId);
                } else if (activeTimers.has(secId)) {
                    clearTimeout(activeTimers.get(secId));
                    activeTimers.delete(secId);
                }
            });
        }, { threshold: 0.35 });

        sections.forEach((sec) => observer.observe(sec));
    }

    function startModalDwell(sectionId) {
        cancelModalDwell();
        if (!sectionId) return;
        const secKey = `orbis_sec_${SITE_ID}_${sectionId}`;
        if (hasSessionFlag(secKey)) return;

        activeModalTimer = setTimeout(() => {
            activeModalTimer = null;
            if (hasSessionFlag(secKey)) return;
            setSessionFlag(secKey);
            sendPulse('section_view', sectionId);
        }, DWELL_MS);
    }

    function cancelModalDwell() {
        if (activeModalTimer) {
            clearTimeout(activeModalTimer);
            activeModalTimer = null;
        }
    }

    function bindClickTracking() {
        document.addEventListener('click', (e) => {
            const trackEl = e.target.closest('[data-orbis-track]');
            if (!trackEl) return;
            const trackId = (trackEl.getAttribute('data-orbis-track') || '').trim();
            if (!trackId) return;
            const trackLabel = (trackEl.getAttribute('data-orbis-label') || trackEl.textContent || '').trim().slice(0, 80);
            sendPulse('track_click', trackId, trackLabel);
        });
    }

    return {
        init() {
            trackPageView();
            observeScrollSections();
            bindClickTracking();
        },
        startModalDwell,
        cancelModalDwell,
        trackCustom(trackId, label) {
            sendPulse('track_click', trackId, label);
        }
    };
})();

/* 1. Precaricamento istantaneo delle immagini WebP nella RAM del browser */
const preloadAssetNames = [
    'hero-sport',
    'palestra',
    'padel',
    'piscina',
    'calcio',
    'palestra-principale',
    'padel-principale',
    'piscina-principale',
    'calcio-principale'
];

preloadAssetNames.forEach((name) => {
    const img = new Image();
    img.src = `img/${name}.webp`;
});

/* ==========================================================================
   FUNZIONI DI SISTEMA (ROUTING E MODALI DA TEMPLATE HTML)
   ========================================================================== */
const VALID_MODAL_KEYS = new Set([
    'chi-siamo',
    'palestra',
    'padel',
    'piscina',
    'calcio',
    'orari-mappa'
]);

function getModalTemplate(hash) {
    if (!VALID_MODAL_KEYS.has(hash)) return null;
    return document.getElementById(`tpl-modal-${hash}`);
}

function openModal(hash) {
    const tpl = getModalTemplate(hash);
    if (!tpl) return;

    const overlay = document.getElementById('modal-overlay');
    const contentBox = document.getElementById('modal-content-box');
    const dynamicBody = document.getElementById('modal-dynamic-body');
    if (!overlay || !dynamicBody) return;

    // Aggiornamento stato attivo dei bottoni dock
    document.querySelectorAll('.dock-btn').forEach((btn) => btn.classList.remove('active'));
    const activeBtn = document.querySelector(`.dock-btn[href="#${hash}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    // Telemetria SPA: timer lettura reale della sezione (>2s) senza gonfiare gli accessi pagina
    ORBIS_ANALYTICS.startModalDwell(hash);

    const modalTitle = tpl.getAttribute('data-title') || '';
    const modalSubtitle = tpl.getAttribute('data-subtitle') || '';

    dynamicBody.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.5rem; gap: 10px;">
            <div>
                <h2 id="dyn-modal-title" style="font-size: 1.8rem; color: var(--primary); text-transform: uppercase;"></h2>
                <p id="dyn-modal-subtitle" style="font-size: 0.9rem; color: var(--text-muted);"></p>
            </div>
            <button type="button" onclick="closeModal()" style="background: rgba(255,255,255,0.1); border: none; color: white; width: 36px; height: 36px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 1.2rem; flex-shrink: 0;" title="Chiudi" aria-label="Chiudi">✖</button>
        </div>
        <div class="modal-inner-content"></div>
        <div style="text-align: center; margin-top: 2rem; padding-top: 1.5rem; border-top: 1px solid rgba(255,255,255,0.1);">
            <button type="button" onclick="closeModal()" style="background: transparent; border: 1px solid var(--glass-border); color: var(--text-muted); padding: 10px 22px; border-radius: 8px; cursor: pointer; font-size: 0.85rem; font-weight: 600; transition: all 0.2s ease;">← Chiudi e torna alla Home</button>
        </div>
    `;

    const titleEl = document.getElementById('dyn-modal-title');
    const subEl = document.getElementById('dyn-modal-subtitle');
    const innerContainer = dynamicBody.querySelector('.modal-inner-content');

    if (titleEl) titleEl.textContent = modalTitle;
    if (subEl) subEl.textContent = modalSubtitle;
    if (innerContainer) {
        innerContainer.appendChild(tpl.content.cloneNode(true));
    }

    // Data dinamica odierna nel modale Padel
    if (hash === 'padel') {
        const dateElement = document.getElementById('padel-data-oggi');
        if (dateElement) {
            const oggi = new Date();
            const dataFormattata = oggi.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
            dateElement.textContent = `📅 Oggi: ${dataFormattata.charAt(0).toUpperCase() + dataFormattata.slice(1)}`;
        }
    }

    overlay.classList.remove('hidden');
    overlay.setAttribute('aria-hidden', 'false');
    if (contentBox) contentBox.scrollTop = 0;
}

function closeModal() {
    ORBIS_ANALYTICS.cancelModalDwell();
    const overlay = document.getElementById('modal-overlay');
    if (overlay) {
        overlay.classList.add('hidden');
        overlay.setAttribute('aria-hidden', 'true');
    }
    if (window.location.hash) {
        history.replaceState(null, document.title, window.location.pathname + window.location.search);
    }

    document.querySelectorAll('.dock-btn').forEach((btn) => btn.classList.remove('active'));
}

function handleHashChange() {
    const hash = window.location.hash.replace('#', '').trim();
    if (hash && VALID_MODAL_KEYS.has(hash)) {
        openModal(hash);
    } else {
        closeModal();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    ORBIS_ANALYTICS.init();

    const overlay = document.getElementById('modal-overlay');
    if (overlay) {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });
    }

    document.querySelectorAll('.sport-node, .dock-btn[href^="#"]').forEach((link) => {
        link.addEventListener('click', () => {
            const targetHash = (link.getAttribute('href') || '').replace('#', '').trim();
            if (targetHash && window.location.hash.replace('#', '') === targetHash) {
                openModal(targetHash);
            }
        });
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
    });

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange();
});

/* ==========================================================================
   FUNZIONALITÀ INTERATTIVE (PADEL, PALESTRA, CALCIO)
   ========================================================================== */

// 1. PADEL: Flusso Prenotazione a 2 Step
let selectedPadelTime = '';

function openCoachSelection(time) {
    selectedPadelTime = time;
    ORBIS_ANALYTICS.trackCustom('padel-slot-selezionato', 'Padel: Scelta Orario');

    const step1 = document.getElementById('padel-step-1');
    const step2 = document.getElementById('padel-step-2');
    const timeDisplay = document.getElementById('selected-padel-time');

    if (step1 && step2 && timeDisplay) {
        step1.style.display = 'none';
        step2.style.display = 'block';
        timeDisplay.textContent = time;
    }
}

function backToPadelSlots() {
    const step1 = document.getElementById('padel-step-1');
    const step2 = document.getElementById('padel-step-2');
    if (step1 && step2) {
        step1.style.display = 'block';
        step2.style.display = 'none';
    }
}

function prenotaPadel(coach) {
    ORBIS_ANALYTICS.trackCustom('conversion-padel-whatsapp', 'Conversione Padel: Prenotazione WhatsApp');
    const numeroTelefono = '390551234567';
    const msg = coach === 'Senza Maestro'
        ? `Ciao! Vorrei prenotare il campo libero da Padel per oggi alle ${selectedPadelTime}.`
        : `Ciao! Vorrei prenotare il campo da Padel per oggi alle ${selectedPadelTime} con il maestro '${coach}'.`;
    window.open(`https://wa.me/${numeroTelefono}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    closeModal();
}

// 2. PALESTRA: Checkout Simulato PayPal
function simulateCheckout(planName, price) {
    const container = document.querySelector('.modal-inner-content');
    if (!container) return;

    if (!document.getElementById('orbis-pulse-keyframes')) {
        const style = document.createElement('style');
        style.id = 'orbis-pulse-keyframes';
        style.textContent = '@keyframes pulse { 0% { opacity: 0.5; transform: scale(0.95); } 50% { opacity: 1; transform: scale(1.05); } 100% { opacity: 0.5; transform: scale(0.95); } }';
        document.head.appendChild(style);
    }

    container.innerHTML = `
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 4rem 0; min-height: 300px;">
            <div style="font-size: 3rem; animation: pulse 1s infinite;">⏳</div>
            <h3 style="color: var(--primary); margin-top: 1.5rem;">Connessione a PayPal...</h3>
            <p style="color: var(--text-muted); font-size: 0.85rem;">Creazione transazione sicura in corso.</p>
        </div>
    `;

    setTimeout(() => {
        const receiptId = 'MS-' + Math.random().toString(36).slice(2, 11).toUpperCase();
        container.innerHTML = `
            <div style="text-align: center; padding: 2rem 1rem;">
                <div style="font-size: 4rem; margin-bottom: 1rem;">✅</div>
                <h2 style="color: var(--primary); margin-bottom: 0.5rem;">Pagamento Approvato</h2>
                <p style="color: white; margin-bottom: 2rem;">Benvenuto nel team Michelangelo Sport!</p>

                <div style="background: rgba(0,0,0,0.4); border: 1px solid var(--glass-border); border-radius: 12px; padding: 1.5rem; text-align: left; max-width: 320px; margin: 0 auto 2rem auto;">
                    <div style="margin-bottom: 0.8rem;"><span style="color: var(--text-muted); font-size: 0.8rem;">PIANO SCELTO:</span><br><strong id="receipt-plan" style="color: white;"></strong></div>
                    <div style="margin-bottom: 0.8rem;"><span style="color: var(--text-muted); font-size: 0.8rem;">IMPORTO TRANSAZIONE:</span><br><strong id="receipt-price" style="color: white;"></strong></div>
                    <div><span style="color: var(--text-muted); font-size: 0.8rem;">ID RICEVUTA:</span><br><span id="receipt-id" style="font-family: monospace; color: var(--accent);"></span></div>
                </div>

                <button type="button" onclick="closeModal()" style="background: var(--primary); color: #022c22; border: none; padding: 12px 28px; border-radius: 8px; font-weight: bold; cursor: pointer;">Torna alla Home</button>
            </div>
        `;
        const pEl = document.getElementById('receipt-plan');
        const prEl = document.getElementById('receipt-price');
        const idEl = document.getElementById('receipt-id');
        if (pEl) pEl.textContent = planName;
        if (prEl) prEl.textContent = price;
        if (idEl) idEl.textContent = receiptId;
    }, 1800);
}

// 3. CALCIO: Validazione Form e Generazione Pass Sicura
function submitCalcioForm(event) {
    event.preventDefault();
    const teamInput = document.getElementById('team-name');
    const captainInput = document.getElementById('captain');
    const phoneInput = document.getElementById('phone');
    const tournamentInput = document.getElementById('tournament-type');

    if (!teamInput || !tournamentInput) return;

    const team = teamInput.value.trim();
    const captain = captainInput ? captainInput.value.trim() : '';
    const phone = phoneInput ? phoneInput.value.trim() : '';
    const tournament = tournamentInput.value.trim();
    const code = 'CUP-' + Math.floor(1000 + Math.random() * 9000);

    ORBIS_ANALYTICS.trackCustom('conversion-calcio-pass', 'Conversione Calcio: Pass Torneo Generato');

    const formWrapper = document.getElementById('calcio-form-wrapper');
    const passResult = document.getElementById('calcio-pass-result');
    const teamEl = document.getElementById('calcio-pass-team');
    const tournEl = document.getElementById('calcio-pass-tournament');
    const codeEl = document.getElementById('calcio-pass-code');
    const waBtn = document.getElementById('btn-calcio-whatsapp');

    if (teamEl) teamEl.textContent = team;
    if (tournEl) tournEl.textContent = tournament;
    if (codeEl) codeEl.textContent = code;

    if (waBtn) {
        const waMsg = `Ciao! Ho pre-iscritto la squadra "${team}" (Capitano: ${captain}, Tel: ${phone}) al torneo "${tournament}". Codice Pass: ${code}`;
        waBtn.href = `https://wa.me/390551234567?text=${encodeURIComponent(waMsg)}`;
    }

    if (formWrapper && passResult) {
        formWrapper.style.display = 'none';
        passResult.style.display = 'block';
    }
}
