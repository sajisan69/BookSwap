// BookSwap UI. All data access goes through window.BookSwapApi (see api.js).

const api = window.BookSwapApi;

const state = {
    books: [],
    user: null,
    category: 'All',
    query: '',
    sort: 'newest',
    view: 'home',
    previewId: null,
    loading: true
};

const $ = id => document.getElementById(id);

// ------------------------------------------------------------------ helpers

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function formatDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) +
        ' · ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const COVER_COLORS = {
    Technology: ['#4f46e5', '#06b6d4'],
    Fiction:    ['#db2777', '#f59e0b'],
    Science:    ['#059669', '#3b82f6'],
    Business:   ['#0f172a', '#64748b'],
    Other:      ['#7c3aed', '#ec4899']
};

// Generated SVG cover for books without an image (or whose image fails to load).
function generatedCover(book) {
    const [c1, c2] = COVER_COLORS[book.category] || COVER_COLORS.Other;
    const words = String(book.title).split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
        if ((line + ' ' + w).trim().length > 14 && line) { lines.push(line); line = w; }
        else line = (line + ' ' + w).trim();
    }
    if (line) lines.push(line);
    const shown = lines.slice(0, 4);
    if (lines.length > 4) shown[3] = shown[3].slice(0, 12) + '…';
    const startY = 150 - (shown.length - 1) * 14;
    const text = shown.map((l, i) =>
        `<text x="100" y="${startY + i * 28}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="20" font-weight="700" fill="#fff">${escapeHtml(l)}</text>`
    ).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" viewBox="0 0 200 300">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
        <rect width="200" height="300" fill="url(#g)"/>
        <rect x="12" y="12" width="176" height="276" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.5" rx="4"/>
        ${text}
        <text x="100" y="262" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="rgba(255,255,255,.85)">${escapeHtml(String(book.author).slice(0, 26))}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function setCover(img, book) {
    img.alt = `Cover of ${book.title}`;
    img.loading = 'lazy';
    img.decoding = 'async';
    if (book.image) {
        img.addEventListener('error', () => { img.src = generatedCover(book); }, { once: true });
        img.src = book.image;
    } else {
        img.src = generatedCover(book);
    }
}

function toast(message, type = 'info') {
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', info: 'fa-info-circle' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${escapeHtml(message)}</span>`;
    $('toastContainer').appendChild(el);
    setTimeout(() => {
        el.classList.add('hide');
        el.addEventListener('animationend', () => el.remove(), { once: true });
    }, type === 'error' ? 5000 : 3200);
}

async function withBusy(button, fn) {
    if (!button || button.disabled) return;
    button.disabled = true;
    button.classList.add('is-busy');
    try { return await fn(); }
    finally { button.disabled = false; button.classList.remove('is-busy'); }
}

const isOwned = id => !!state.user && state.user.owned.includes(id);
const inWishlist = id => !!state.user && state.user.wishlist.includes(id);
const findBook = id => state.books.find(b => b.id === id);

// ---------------------------------------------------------------- rendering

function skeletons(n) {
    return Array.from({ length: n }, () =>
        '<div class="book-card skeleton"><div class="sk-img"></div><div class="sk-line"></div><div class="sk-line short"></div></div>'
    ).join('');
}

function costLabel(book) {
    if (isOwned(book.id)) return '<span class="owned-tag"><i class="fas fa-check"></i> Owned</span>';
    if (book.cost === 0) return '<span class="free-tag">Free</span>';
    return `<span><i class="fas fa-coins text-warning"></i> ${book.cost}</span>`;
}

function createBookCard(book) {
    const card = document.createElement('article');
    card.className = 'book-card';
    card.dataset.id = book.id;
    const owned = isOwned(book.id);
    const wished = inWishlist(book.id);
    card.innerHTML = `
        <div class="cover-wrap" data-action="preview">
            <img>
            <button class="wish-toggle ${wished ? 'active' : ''}" data-action="wish" aria-label="${wished ? 'Remove from' : 'Add to'} wishlist" aria-pressed="${wished}">
                <i class="${wished ? 'fas' : 'far'} fa-heart"></i>
            </button>
            ${book.trending ? '<span class="trend-tag"><i class="fas fa-fire"></i></span>' : ''}
        </div>
        <div class="book-info" data-action="preview">
            <h4 title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</h4>
            <p>${escapeHtml(book.author)}</p>
            <div class="card-stats">
                ${costLabel(book)}
                <span><i class="fas fa-star text-warning"></i> ${Number(book.rating).toFixed(1)}</span>
            </div>
        </div>
        <div class="card-actions">
            <button class="btn-card btn-card-primary" data-action="get">
                <i class="fas ${owned ? 'fa-book-open' : 'fa-download'}"></i> ${owned ? 'Open' : 'Get'}
            </button>
            <button class="btn-card btn-card-outline" data-action="preview" aria-label="Preview ${escapeHtml(book.title)}">
                <i class="fas fa-eye"></i>
            </button>
        </div>`;
    setCover(card.querySelector('img'), book);
    return card;
}

function renderGrid(gridId, books, emptyId) {
    const grid = $(gridId);
    grid.replaceChildren(...books.map(createBookCard));
    if (emptyId) $(emptyId).hidden = books.length > 0;
}

function filteredBooks() {
    const q = state.query.toLowerCase();
    let list = state.books.filter(b =>
        (state.category === 'All' || b.category === state.category) &&
        (!q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.category.toLowerCase().includes(q))
    );
    const sorters = {
        newest: null,
        rating: (a, b) => b.rating - a.rating,
        'cost-asc': (a, b) => a.cost - b.cost,
        title: (a, b) => a.title.localeCompare(b.title)
    };
    if (sorters[state.sort]) list = [...list].sort(sorters[state.sort]);
    return list;
}

function renderHome() {
    if (state.loading) {
        $('trendingGrid').innerHTML = skeletons(6);
        $('booksGrid').innerHTML = skeletons(12);
        $('noResults').hidden = true;
        return;
    }
    const browsing = !state.query && state.category === 'All';
    $('trendingSection').hidden = !browsing;
    $('heroBanner').hidden = !browsing || !!state.user;
    if (browsing) renderGrid('trendingGrid', state.books.filter(b => b.trending), null);

    const list = filteredBooks();
    $('collectionTitle').textContent = state.query
        ? `${list.length} result${list.length === 1 ? '' : 's'} for “${state.query}”`
        : state.category === 'All' ? 'Explore Collection' : state.category;
    renderGrid('booksGrid', list, 'noResults');
}

function renderWishlist() {
    if (!state.user) return;
    renderGrid('wishlistGrid', state.books.filter(b => inWishlist(b.id)), 'emptyWish');
}

function renderHistory() {
    if (!state.user) return;
    const item = (entry, icon) => `
        <button class="history-item" data-id="${entry.bookId}">
            <span class="history-icon ${icon === 'fa-download' ? 'dl' : 'up'}"><i class="fas ${icon}"></i></span>
            <span class="history-text">
                <strong>${escapeHtml(entry.title)}</strong>
                <small>${formatDate(entry.at)}</small>
            </span>
            <i class="fas fa-chevron-right history-chevron"></i>
        </button>`;
    const { downloads, uploads } = state.user;
    $('downloadHistoryList').innerHTML = downloads.map(d => item(d, 'fa-download')).join('');
    $('uploadHistoryList').innerHTML = uploads.map(u => item(u, 'fa-cloud-upload-alt')).join('');
    $('emptyDownHist').hidden = downloads.length > 0;
    $('emptyUpHist').hidden = uploads.length > 0;
}

function renderUser() {
    const u = state.user;
    $('uName').textContent = u ? u.username : 'Guest';
    $('uStatus').textContent = u ? `${u.points} points` : 'Not logged in';
    $('uAvatar').innerHTML = u
        ? `<span>${escapeHtml(u.username.charAt(0).toUpperCase())}</span>`
        : '<i class="fas fa-user"></i>';
    $('uAvatar').classList.toggle('signed-in', !!u);
    $('pointsDisplay').hidden = !u;
    $('uPoints').textContent = u ? u.points : 0;
    $('wishCount').textContent = u && u.wishlist.length ? u.wishlist.length : '';
    document.querySelectorAll('.lock-icon').forEach(el => { el.hidden = !!u; });
    const authBtn = $('authBtn');
    authBtn.textContent = u ? 'Logout' : 'Login / Join';
    authBtn.onclick = u ? logout : () => openAuthModal('login');
}

function renderAll() {
    renderUser();
    renderHome();
    if (state.view === 'wishlist') renderWishlist();
    if (state.view === 'history') renderHistory();
    if (state.previewId !== null && $('previewModal').classList.contains('open')) fillPreview(findBook(state.previewId));
}

// ------------------------------------------------------------------ actions

async function refreshUser() {
    state.user = await api.getProfile();
    renderAll();
}

function switchView(view) {
    if (view !== 'home' && !state.user) { openAuthModal('login'); return; }
    state.view = view;
    document.querySelectorAll('.view-section').forEach(el => { el.hidden = el.id !== 'view-' + view; });
    document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === view));
    if (view === 'wishlist') renderWishlist();
    if (view === 'history') { renderHistory(); switchHistoryTab('downloads'); }
    $('contentBody').scrollTop = 0;
    closeSidebar();
}

function handleRestrictedAction(view) {
    if (!state.user) { closeSidebar(); openAuthModal('login'); toast('Log in to use this feature.', 'info'); }
    else switchView(view);
}

function switchHistoryTab(tab) {
    $('hist-downloads').hidden = tab !== 'downloads';
    $('hist-uploads').hidden = tab !== 'uploads';
    document.querySelectorAll('.history-tabs-container .tab-link')
        .forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
}

async function getBook(bookId, button) {
    const book = findBook(bookId);
    if (!book) return;
    if (!state.user) { openAuthModal('login'); toast('Log in to download books.', 'info'); return; }
    if (!isOwned(bookId) && state.user.points < book.cost) {
        toast(`Not enough points — you have ${state.user.points}, this costs ${book.cost}. Upload a book to earn 100.`, 'error');
        return;
    }
    // Open the tab synchronously so popup blockers allow it, then point it at the file.
    const win = window.open('', '_blank');
    await withBusy(button, async () => {
        try {
            const res = await api.getBook(bookId);
            if (win) { win.opener = null; win.location.href = res.url; }
            else window.location.href = res.url;
            toast(res.charged ? `“${book.title}” unlocked — ${book.cost} points spent.` : `Opening “${book.title}”…`, 'success');
            await refreshUser();
        } catch (err) {
            if (win) win.close();
            toast(err.message, 'error');
        }
    });
}

async function toggleWishlist(bookId, button) {
    if (!state.user) { openAuthModal('login'); toast('Log in to save books to your wishlist.', 'info'); return; }
    await withBusy(button, async () => {
        try {
            const added = await api.toggleWishlist(bookId);
            toast(added ? 'Added to wishlist.' : 'Removed from wishlist.', 'success');
            await refreshUser();
        } catch (err) { toast(err.message, 'error'); }
    });
}

async function handleUpload(e) {
    e.preventDefault();
    if (!state.user) { openAuthModal('login'); return; }
    const form = e.target;
    if (!form.reportValidity()) return;
    await withBusy($('uploadSubmit'), async () => {
        try {
            const res = await api.uploadBook({
                title: $('upTitle').value, author: $('upAuthor').value, category: $('upCategory').value,
                url: $('upUrl').value, cost: $('upCost').value, rating: $('upRating').value
            });
            state.books.unshift(res.book);
            form.reset();
            await refreshUser();
            toast(res.reward
                ? `“${res.book.title}” published! +${res.reward} points.`
                : `“${res.book.title}” published! (Daily upload reward limit reached.)`, 'success');
            switchView('home');
        } catch (err) { toast(err.message, 'error'); }
    });
}

// -------------------------------------------------------------------- modals

function openModal(id) {
    $(id).classList.add('open');
    document.body.classList.add('modal-open');
}
function closeModal(id) {
    $(id).classList.remove('open');
    if (!document.querySelector('.modal-overlay.open')) document.body.classList.remove('modal-open');
}

function fillPreview(book) {
    if (!book) return;
    $('pTitle').textContent = book.title;
    $('pAuthor').textContent = 'by ' + book.author;
    $('pCategory').textContent = book.category;
    $('pRating').textContent = Number(book.rating).toFixed(1);
    $('pCost').textContent = book.cost === 0 ? 'Free' : `${book.cost} pts`;
    const img = $('pImg');
    img.replaceWith(img.cloneNode(false)); // drop any old error listener
    setCover($('pImg'), book);
    $('pImg').loading = 'eager';
    $('pDesc').textContent = `Dive into “${book.title}” by ${book.author}, from our ${book.category} collection.`;

    const owned = isOwned(book.id);
    const dl = $('dlBtn');
    dl.innerHTML = !state.user
        ? '<i class="fas fa-sign-in-alt"></i> Log in to download'
        : owned
            ? '<i class="fas fa-book-open"></i> Open (owned)'
            : `<i class="fas fa-download"></i> Get for ${book.cost === 0 ? 'free' : book.cost + ' pts'}`;
    dl.onclick = () => getBook(book.id, dl);

    const wished = inWishlist(book.id);
    const wb = $('wishBtn');
    wb.innerHTML = `<i class="${wished ? 'fas' : 'far'} fa-heart"></i> ${wished ? 'Saved' : 'Wishlist'}`;
    wb.setAttribute('aria-pressed', wished);
    wb.onclick = () => toggleWishlist(book.id, wb);
}

function openPreview(id) {
    const book = findBook(id);
    if (!book) { toast('That book is no longer available.', 'error'); return; }
    state.previewId = id;
    fillPreview(book);
    openModal('previewModal');
}
function closePreviewModal() { closeModal('previewModal'); state.previewId = null; }

function openAuthModal(tab) {
    switchAuthTab(tab);
    openModal('authModal');
    setTimeout(() => $(tab === 'login' ? 'logEmail' : 'signUser').focus(), 50);
}
function closeAuthModal() { closeModal('authModal'); }

function switchAuthTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('loginForm').classList.toggle('active', tab === 'login');
    $('signupForm').classList.toggle('active', tab === 'signup');
}

async function processLogin(e) {
    e.preventDefault();
    await withBusy(e.target.querySelector('button[type=submit]'), async () => {
        try {
            state.user = await api.signIn({ email: $('logEmail').value, password: $('logPass').value });
            e.target.reset();
            closeAuthModal();
            renderAll();
            toast(`Welcome back, ${state.user ? state.user.username : ''}!`, 'success');
        } catch (err) { toast(err.message, 'error'); }
    });
}

async function processSignup(e) {
    e.preventDefault();
    if (!e.target.reportValidity()) return;
    await withBusy(e.target.querySelector('button[type=submit]'), async () => {
        try {
            const res = await api.signUp({
                username: $('signUser').value, email: $('signEmail').value, password: $('signPass').value
            });
            e.target.reset();
            closeAuthModal();
            if (res.needsConfirmation) {
                toast('Account created! Check your email to confirm it, then log in.', 'success');
                return;
            }
            state.user = res.profile;
            renderAll();
            toast(`Welcome to BookSwap, ${state.user.username}! You have ${state.user.points} points.`, 'success');
        } catch (err) { toast(err.message, 'error'); }
    });
}

async function logout() {
    try { await api.signOut(); } catch (err) { toast(err.message, 'error'); return; }
    state.user = null;
    switchView('home');
    renderAll();
    toast('You have been logged out.', 'info');
}

// --------------------------------------------------------- sidebar & theme

function openSidebar() { document.body.classList.add('sidebar-open'); }
function closeSidebar() { document.body.classList.remove('sidebar-open'); }

function applyThemeLabel() {
    const isDark = document.documentElement.classList.contains('dark-mode');
    $('themeText').textContent = isDark ? 'Light Mode' : 'Dark Mode';
    $('themeIcon').className = isDark ? 'fas fa-sun' : 'fas fa-moon';
}
function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark-mode');
    localStorage.setItem('bs_theme', isDark ? 'dark' : 'light');
    applyThemeLabel();
}

function acceptCookies() {
    localStorage.setItem('bs_cookies_accepted', 'true');
    $('cookieBanner').hidden = true;
}

// ---------------------------------------------------------------- startup

function bindEvents() {
    // One delegated handler for every book card on the page.
    document.addEventListener('click', e => {
        const target = e.target.closest('[data-action]');
        const card = e.target.closest('.book-card');
        if (!target || !card || card.classList.contains('skeleton')) return;
        const id = Number(card.dataset.id);
        const action = target.dataset.action;
        if (action === 'wish') { e.stopPropagation(); toggleWishlist(id, target); }
        else if (action === 'get') getBook(id, target);
        else if (action === 'preview') openPreview(id);
    });

    document.querySelectorAll('.history-list').forEach(list => list.addEventListener('click', e => {
        const item = e.target.closest('.history-item');
        if (item) openPreview(Number(item.dataset.id));
    }));

    $('categoryTabs').addEventListener('click', e => {
        const btn = e.target.closest('.cat-btn');
        if (!btn) return;
        state.category = btn.dataset.category;
        document.querySelectorAll('.cat-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderHome();
    });

    const onSearch = debounce(() => {
        state.query = $('searchInput').value.trim();
        if (state.view !== 'home') switchView('home');
        renderHome();
    }, 150);
    $('searchInput').addEventListener('input', onSearch);

    $('sortSelect').addEventListener('change', e => { state.sort = e.target.value; renderHome(); });
    $('uploadForm').addEventListener('submit', handleUpload);
    $('loginForm').addEventListener('submit', processLogin);
    $('signupForm').addEventListener('submit', processSignup);

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') { closePreviewModal(); closeAuthModal(); closeSidebar(); }
        if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
            e.preventDefault();
            $('searchInput').focus();
        }
    });

    api.onAuthChange(profile => { state.user = profile; renderAll(); });
}

document.addEventListener('DOMContentLoaded', async () => {
    $('year').textContent = new Date().getFullYear();
    applyThemeLabel();
    if (api.mode === 'local') { $('modePill').hidden = false; $('demoHint').hidden = false; }
    if (!localStorage.getItem('bs_cookies_accepted')) $('cookieBanner').hidden = false;
    bindEvents();
    renderAll();

    try {
        const [user, books] = await Promise.all([api.init(), api.listBooks()]);
        state.user = user;
        state.books = books;
    } catch (err) {
        console.error(err);
        toast('Could not load the library: ' + err.message, 'error');
    } finally {
        state.loading = false;
        renderAll();
    }
});
