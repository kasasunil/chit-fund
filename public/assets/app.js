const params = new URLSearchParams(window.location.search);
const sessionCode = params.get('session');
const adminToken = params.get('admin');

const state = {
    session: null,
    participant: null,
    pending: false,
    lastBidAt: 0,
    lastStartedAt: null,
    startOverlayActive: false,
    poller: null,
};

const els = {
    createView: document.getElementById('createView'),
    joinView: document.getElementById('joinView'),
    auctionView: document.getElementById('auctionView'),
    createForm: document.getElementById('createForm'),
    joinForm: document.getElementById('joinForm'),
    sessionCode: document.getElementById('sessionCode'),
    joinSessionCode: document.getElementById('joinSessionCode'),
    joinChitAmount: document.getElementById('joinChitAmount'),
    memberCount: document.getElementById('memberCount'),
    currentAmount: document.getElementById('currentAmount'),
    bidderName: document.getElementById('bidderName'),
    statusMessage: document.getElementById('statusMessage'),
    startOverlay: document.getElementById('startOverlay'),
    winnerBand: document.getElementById('winnerBand'),
    winnerName: document.getElementById('winnerName'),
    memberActions: document.getElementById('memberActions'),
    adminActions: document.getElementById('adminActions'),
    adminShare: document.getElementById('adminShare'),
    shareLink: document.getElementById('shareLink'),
    copyShare: document.getElementById('copyShare'),
    recentBids: document.getElementById('recentBids'),
    toast: document.getElementById('toast'),
    customBidForm: document.getElementById('customBidForm'),
    customBid: document.getElementById('customBid'),
};

function formatRupees(amount) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
    }).format(amount || 0);
}

function storageKey() {
    return `chitParticipant:${sessionCode}`;
}

function getStoredParticipant() {
    if (!sessionCode) return null;
    try {
        return JSON.parse(localStorage.getItem(storageKey()));
    } catch {
        return null;
    }
}

function setStoredParticipant(participant) {
    localStorage.setItem(storageKey(), JSON.stringify(participant));
}

function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => {
        els.toast.hidden = true;
    }, 2600);
}

async function api(action, options = {}) {
    const url = new URL(`/api.php?action=${action}`, window.location.origin);
    if (sessionCode) url.searchParams.set('session', sessionCode);
    if (action === 'state' && adminToken) url.searchParams.set('admin', adminToken);

    const response = await fetch(url, {
        method: options.body ? 'POST' : 'GET',
        headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
        body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(data.error || 'Request failed.');
        error.status = response.status;
        error.data = data;
        throw error;
    }
    return data;
}

function setButtonsDisabled(disabled) {
    document.querySelectorAll('button').forEach((button) => {
        button.disabled = disabled || button.dataset.forceDisabled === 'true';
    });
}

function showOnly(view) {
    [els.createView, els.joinView, els.auctionView].forEach((node) => {
        node.hidden = node !== view;
    });
}

function render(data) {
    const previousStartedAt = state.session ? state.session.startedAt : null;
    if (data.session) {
        state.session = data.session;
    }
    if (data.participant) {
        state.participant = data.participant;
        setStoredParticipant(data.participant);
    }

    const session = state.session;
    if (!session) return;

    if (session.started && session.startedAt && previousStartedAt !== session.startedAt && state.lastStartedAt !== session.startedAt) {
        showStartOverlay(session.startedAt);
    }

    els.sessionCode.textContent = session.code;
    els.joinSessionCode.textContent = session.code;
    els.joinChitAmount.textContent = formatRupees(session.chitAmount);
    els.memberCount.textContent = session.participantCount;
    els.currentAmount.textContent = formatRupees(session.currentAmount);
    els.bidderName.textContent = session.locked
        ? (session.winnerName || session.currentBidderName || 'Auction locked')
        : (session.currentBidderName || 'Waiting for first auction');
    els.statusMessage.textContent = session.statusMessage;

    els.winnerBand.hidden = !session.locked;
    els.winnerName.textContent = session.winnerName || '';

    const isAdmin = Boolean(adminToken && session.isAdmin);
    const isMember = Boolean(state.participant && state.participant.id);
    els.adminActions.hidden = !isAdmin;
    els.memberActions.hidden = isAdmin || !isMember;
    els.adminShare.hidden = !isAdmin;

    const shareUrl = `${window.location.origin}${window.location.pathname}?session=${encodeURIComponent(session.code)}`;
    els.shareLink.value = shareUrl;

    const bids = data.recentBids || [];
    els.recentBids.innerHTML = bids.length
        ? bids.map((bid) => (
            `<li><strong>${escapeHtml(bid.bidder_name)}</strong><span>${formatRupees(Number(bid.amount_after))}</span></li>`
        )).join('')
        : '<li><strong>No bids yet</strong><span>--</span></li>';

    const shouldDisable = state.pending || session.locked || !session.started || state.startOverlayActive;
    els.memberActions.querySelectorAll('button').forEach((button) => {
        button.disabled = shouldDisable;
    });
    els.customBid.disabled = shouldDisable;
    els.adminActions.querySelectorAll('button').forEach((button) => {
        button.disabled = state.pending || session.locked;
    });
    const startButton = els.adminActions.querySelector('[data-admin-action="start"]');
    if (startButton) {
        startButton.disabled = state.pending || session.started || session.locked;
    }
    const lockButton = els.adminActions.querySelector('[data-admin-action="lock"]');
    if (lockButton) {
        lockButton.disabled = state.pending || session.locked;
    }

    if (isAdmin || isMember) {
        showOnly(els.auctionView);
    } else {
        showOnly(els.joinView);
    }
}

function showStartOverlay(startedAt) {
    state.lastStartedAt = startedAt;
    state.startOverlayActive = true;
    els.startOverlay.hidden = false;
    window.clearTimeout(showStartOverlay.timer);
    showStartOverlay.timer = window.setTimeout(() => {
        state.startOverlayActive = false;
        els.startOverlay.hidden = true;
        render({});
    }, 2200);
}

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

async function refresh() {
    if (!sessionCode) return;
    try {
        const data = await api('state');
        render(data);
    } catch (error) {
        showToast(error.message);
    }
}

async function submitBid(amountDelta) {
    if (state.pending || !state.participant || !state.session || state.session.locked || !state.session.started || state.startOverlayActive) return;
    const now = Date.now();
    if (now - state.lastBidAt < 900) return;
    state.lastBidAt = now;
    state.pending = true;
    render({});
    try {
        const data = await api('bid', {
            body: {
                participantId: state.participant.id,
                amountDelta,
                version: state.session.version,
                nonce: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
            },
        });
        render(data);
    } catch (error) {
        if (error.status === 409 && error.data) {
            render(error.data);
            showToast('Amount changed. Please try again.');
        } else {
            showToast(error.message);
        }
    } finally {
        state.pending = false;
        render({});
    }
}

async function adminAction(action) {
    if (state.pending || !state.session) return;
    state.pending = true;
    render({});
    try {
        const data = await api('admin', {
            body: {
                adminToken,
                adminAction: action,
            },
        });
        render(data);
    } catch (error) {
        showToast(error.message);
    } finally {
        state.pending = false;
        render({});
    }
}

els.createForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const chitAmount = document.getElementById('chitAmount').value;
    const openingAmount = document.getElementById('openingAmount').value || '0';
    setButtonsDisabled(true);
    try {
        const data = await api('create', { body: { chitAmount, openingAmount } });
        window.history.replaceState(null, '', data.adminUrl);
        window.location.href = data.adminUrl;
    } catch (error) {
        showToast(error.message);
        setButtonsDisabled(false);
    }
});

els.joinForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    state.pending = true;
    const name = document.getElementById('memberName').value;
    const phone = document.getElementById('memberPhone').value;
    try {
        const data = await api('join', { body: { name, phone } });
        render(data);
    } catch (error) {
        showToast(error.message);
    } finally {
        state.pending = false;
    }
});

els.memberActions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-bid]');
    if (!button) return;
    submitBid(Number(button.dataset.bid));
});

els.customBidForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const amount = Number(els.customBid.value);
    if (!amount || amount < 100) {
        showToast('Enter a custom bid amount.');
        return;
    }
    els.customBid.value = '';
    submitBid(amount);
});

els.adminActions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-admin-action]');
    if (!button) return;
    adminAction(button.dataset.adminAction);
});

els.copyShare.addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(els.shareLink.value);
        showToast('Share link copied.');
    } catch {
        els.shareLink.select();
        showToast('Link selected.');
    }
});

async function boot() {
    if (!sessionCode) {
        showOnly(els.createView);
        return;
    }
    state.participant = getStoredParticipant();
    await refresh();
    state.poller = window.setInterval(refresh, 1000);
}

boot();
