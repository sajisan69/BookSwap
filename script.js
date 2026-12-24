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
    loading: true,
    cover: null,        // Blob chosen for the book being shared
    coverUrl: null      // object URL used to preview it
};

const $ = id => document.getElementById(id);
const SHELF_ORDER = ['Technology', 'Science', 'Fiction', 'Business', 'Other'];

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
    Technology: ['#1e3a5f', '#2f6f8f'],
    Fiction:    ['#7a1f2b', '#c2410c'],
    Science:    ['#14532d', '#3f7d4e'],
    Business:   ['#1c1814', '#5b5348'],
    Other:      ['#4a2c5e', '#a1567a']
};

// Generated SVG cover for books without an image (or whose image fails to load).
function generatedCover(book) {
    const [c1, c2] = COVER_COLORS[book.category] || COVER_COLORS.Other;
    const words = String(book.title || 'Untitled').split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
        if ((line + ' ' + w).trim().length > 13 && line) { lines.push(line); line = w; }
        else line = (line + ' ' + w).trim();
    }
    if (line) lines.push(line);
    const shown = lines.slice(0, 4);
    if (lines.length > 4) shown[3] = shown[3].slice(0, 11) + '…';
    const startY = 128 - (shown.length - 1) * 15;
    const text = shown.map((l, i) =>
        `<text x="22" y="${startY + i * 30}" font-family="Georgia, 'Times New Roman', serif" font-size="25" font-weight="600" fill="#fff8ef">${escapeHtml(l)}</text>`
    ).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" viewBox="0 0 200 300">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
        <rect width="200" height="300" fill="url(#g)"/>
        <rect x="22" y="40" width="34" height="3" fill="#fff8ef" opacity=".8"/>
        ${text}
        <line x1="22" y1="248" x2="178" y2="248" stroke="#fff8ef" stroke-opacity=".35"/>
        <text x="22" y="270" font-family="Segoe UI, Arial, sans-serif" font-size="11" letter-spacing="1.5" fill="#fff8ef" fill-opacity=".85">${escapeHtml(String(book.author || 'Unknown author').toUpperCase().slice(0, 26))}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function setCover(img, book, eager) {
    img.alt = `Cover of ${book.title}`;
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    if (book.image) {
        img.addEventListener('error', () => { img.src = generatedCover(book); }, { once: true });
        img.src = book.image;
    } else {
        img.src = generatedCover(book);
    }
}

function coverEl(book, eager) {
    const wrap = document.createElement('div');
    wrap.className = 'book-cover';
    const img = document.createElement('img');
    setCover(img, book, eager);
    wrap.appendChild(img);
    return wrap;
}

function toast(message, type = 'info') {
    const icons = { success: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info' };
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

function priceHtml(book) {
    if (isOwned(book.id)) return '<span class="price owned"><i class="fas fa-check"></i> Yours</span>';
    if (book.cost === 0) return '<span class="price free">Free</span>';
    return `<span class="price"><i class="fas fa-coins"></i> ${book.cost}</span>`;
}

function createBookCard(book) {
    const card = document.createElement('article');
    card.className = 'book-card';
    card.dataset.id = book.id;
    const owned = isOwned(book.id);
    const wished = inWishlist(book.id);
    card.innerHTML = `
        <div class="cover-wrap" data-action="preview" role="button" tabindex="0" aria-label="Open ${escapeHtml(book.title)}">
            ${book.trending ? '<span class="ribbon" title="Trending"><i class="fas fa-fire"></i></span>' : ''}
            <button class="wish-toggle ${wished ? 'active' : ''}" data-action="wish" aria-label="${wished ? 'Remove from' : 'Save to'} wishlist" aria-pressed="${wished}">
                <i class="${wished ? 'fas' : 'far'} fa-heart"></i>
            </button>
            ${owned ? '<span class="owned-mark"><i class="fas fa-check"></i> In your library</span>' : ''}
        </div>
        <div class="book-info" data-action="preview">
            <h4 title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</h4>
            <p>${escapeHtml(book.author)}</p>
        </div>
        <div class="card-foot">
            ${priceHtml(book)}
            <span class="rating"><i class="fas fa-star"></i> ${Number(book.rating).toFixed(1)}</span>
            <button class="get-btn" data-action="get">${owned ? 'Open' : 'Get'}</button>
        </div>`;
    card.querySelector('.cover-wrap').prepend(coverEl(book));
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

function renderChips() {
    const counts = {};
    state.books.forEach(b => { counts[b.category] = (counts[b.category] || 0) + 1; });
    const shelves = SHELF_ORDER.filter(c => counts[c]);
    if (state.category !== 'All' && !counts[state.category]) state.category = 'All';
    const chip = (cat, label, n) =>
        `<button class="cat-btn ${state.category === cat ? 'active' : ''}" data-category="${cat}" role="tab" aria-selected="${state.category === cat}">${label} <span class="n">${n}</span></button>`;
    $('categoryTabs').innerHTML = chip('All', 'All books', state.books.length) + shelves.map(c => chip(c, c, counts[c])).join('');
}

function renderHeroArt() {
    const art = $('heroArt');
    if (art.dataset.ready) return;
    const picks = state.books.filter(b => b.image).slice(0, 5);
    if (picks.length < 3) return;
    const layout = [
        { x: '-62%', r: '-14deg', y: '14px', z: 1 },
        { x: '-32%', r: '-7deg', y: '4px', z: 2 },
        { x: '0%', r: '0deg', y: '0px', z: 5 },
        { x: '32%', r: '7deg', y: '4px', z: 2 },
        { x: '62%', r: '14deg', y: '14px', z: 1 }
    ];
    const order = picks.length === 5 ? [1, 3, 0, 4, 2] : [0, 1, 2];
    art.replaceChildren(...picks.map((book, i) => {
        const slot = layout[picks.length === 5 ? order[i] : [1, 2, 3][i]];
        const el = document.createElement('div');
        el.className = 'fan-book';
        el.style.cssText = `--x:${slot.x};--r:${slot.r};--y:${slot.y};z-index:${slot.z};--d:${i * 0.08}s`;
        el.appendChild(coverEl(book, true));
        return el;
    }));
    art.dataset.ready = '1';

    const authCovers = $('authCovers');
    authCovers.replaceChildren(...state.books.filter(b => b.image).slice(0, 12).map(b => coverEl(b)));
}

function greeting() {
    const h = new Date().getHours();
    return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function renderHome() {
    if (state.loading) {
        $('trendingGrid').innerHTML = skeletons(6);
        $('booksGrid').innerHTML = skeletons(10);
        $('noResults').hidden = true;
        return;
    }
    const u = state.user;
    const browsing = !state.query && state.category === 'All';

    // Header area: marketing hero for guests, a personal welcome for members.
    $('heroBanner').hidden = !!u || !browsing;
    $('howItWorks').hidden = !!u || !browsing;
    $('welcomeBar').hidden = !u || !browsing;
    if (!u) {
        const authors = new Set(state.books.map(b => b.author)).size;
        $('statBooks').textContent = state.books.length;
        $('statShelves').textContent = new Set(state.books.map(b => b.category)).size;
        $('statFree').textContent = authors;
        renderHeroArt();
    } else {
        const affordable = state.books.filter(b => !isOwned(b.id) && b.cost <= u.points).length;
        $('welcomeGreeting').textContent = greeting();
        $('welcomeTitle').innerHTML = `Hello, <em>${escapeHtml(u.username)}</em>.`;
        $('welcomeText').textContent = `You have ${u.points} points, enough to unlock ${affordable} book${affordable === 1 ? '' : 's'} on the shelf. ${u.owned.length ? `${u.owned.length} already in your library.` : ''}`.trim();
        renderHeroArt();
    }

    $('trendingSection').hidden = !browsing;
    if (browsing) renderGrid('trendingGrid', state.books.filter(b => b.trending), null);

    renderChips();
    const list = filteredBooks();
    $('collectionEyebrow').textContent = state.query ? 'Search' : state.category === 'All' ? 'The full collection' : 'Shelf';
    $('collectionTitle').textContent = state.query
        ? `${list.length} result${list.length === 1 ? '' : 's'} for “${state.query}”`
        : state.category === 'All' ? 'The Library' : state.category;
    renderGrid('booksGrid', list, 'noResults');
}

function renderWishlist() {
    if (!state.user) return;
    renderGrid('wishlistGrid', state.books.filter(b => inWishlist(b.id)), 'emptyWish');
}

function renderHistory() {
    if (!state.user) return;
    const list = (entries, verb) => entries.map(entry => {
        const book = findBook(entry.bookId) || { title: entry.title, author: '', category: 'Other' };
        const btn = document.createElement('button');
        btn.className = 'history-item';
        btn.dataset.id = entry.bookId;
        btn.innerHTML = `
            <span class="history-text">
                <strong>${escapeHtml(entry.title)}</strong>
                <small>${verb} ${formatDate(entry.at)}</small>
            </span>
            <i class="fas fa-chevron-right history-chevron"></i>`;
        btn.prepend(coverEl(book));
        return btn;
    });
    const { downloads, uploads } = state.user;
    $('downloadHistoryList').replaceChildren(...list(downloads, 'Unlocked'));
    $('uploadHistoryList').replaceChildren(...list(uploads, 'Shared'));
    $('emptyDownHist').hidden = downloads.length > 0;
    $('emptyUpHist').hidden = uploads.length > 0;
}

let lastPoints = null;
function renderUser() {
    const u = state.user;
    const initial = u ? escapeHtml(u.username.charAt(0).toUpperCase()) : '?';
    $('uName').textContent = u ? u.username : 'Guest';
    $('uStatus').textContent = u ? `${u.points} points` : 'Not logged in';
    $('uAvatar').innerHTML = initial;
    $('uAvatar2').innerHTML = initial;
    $('account').hidden = !u;
    $('authBtn').hidden = !!u;
    $('pointsDisplay').hidden = !u;
    $('uPoints').textContent = u ? u.points : 0;
    if (u && lastPoints !== null && lastPoints !== u.points) {
        const badge = $('pointsDisplay');
        badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump');
    }
    lastPoints = u ? u.points : null;
    $('wishCount').textContent = u && u.wishlist.length ? u.wishlist.length : '';
    $('tabAccountLabel').textContent = u ? 'Account' : 'Log in';
    if (!u) closeUserMenu();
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
    closeUserMenu();
    if (view !== 'home' && !state.user) { openAuthModal('login'); return; }
    state.view = view;
    document.querySelectorAll('.view-section').forEach(el => { el.hidden = el.id !== 'view-' + view; });
    document.querySelectorAll('.nav-item[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === view));
    if (view === 'wishlist') renderWishlist();
    if (view === 'history') { renderHistory(); switchHistoryTab('downloads'); }
    if (view === 'upload') renderUploadPreview();
    window.scrollTo({ top: 0, behavior: 'instant' });
}

function handleRestrictedAction(view) {
    if (!state.user) { openAuthModal(view === 'upload' ? 'signup' : 'login'); toast('Log in or join to use this.', 'info'); }
    else switchView(view);
}

function switchHistoryTab(tab) {
    $('hist-downloads').hidden = tab !== 'downloads';
    $('hist-uploads').hidden = tab !== 'uploads';
    document.querySelectorAll('#view-history .tab-link')
        .forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
}

function scrollToLibrary() { $('library').scrollIntoView({ behavior: 'smooth' }); }
function scrollShelf(dir) { const s = $('trendingGrid'); s.scrollBy({ left: dir * s.clientWidth * 0.8, behavior: 'smooth' }); }

function clearFilters() {
    state.query = '';
    state.category = 'All';
    $('searchInput').value = '';
    renderHome();
}

async function getBook(bookId, button) {
    const book = findBook(bookId);
    if (!book) return;
    if (!state.user) { openAuthModal('login'); toast('Log in to unlock books.', 'info'); return; }
    if (!isOwned(bookId) && state.user.points < book.cost) {
        toast(`Not enough points: you have ${state.user.points}, this costs ${book.cost}. Share a book to earn 100.`, 'error');
        return;
    }
    // Open the tab synchronously so popup blockers allow it, then point it at the file.
    const win = window.open('', '_blank');
    await withBusy(button, async () => {
        try {
            const res = await api.getBook(bookId);
            if (win) { win.opener = null; win.location.href = res.url; }
            else window.location.href = res.url;
            toast(res.charged ? `“${book.title}” unlocked for ${book.cost} points.` : `Opening “${book.title}”…`, 'success');
            await refreshUser();
        } catch (err) {
            if (win) win.close();
            toast(err.message, 'error');
        }
    });
}

async function toggleWishlist(bookId, button) {
    if (!state.user) { openAuthModal('login'); toast('Log in to save books.', 'info'); return; }
    await withBusy(button, async () => {
        try {
            const added = await api.toggleWishlist(bookId);
            toast(added ? 'Saved to your wishlist.' : 'Removed from your wishlist.', 'success');
            await refreshUser();
        } catch (err) { toast(err.message, 'error'); }
    });
}

// -------------------------------------------------------------- cover upload

const MAX_COVER_INPUT = 5 * 1024 * 1024;

// Downscale the chosen image to at most 600×900 and re-encode as JPEG so uploads stay small.
function prepareCover(file) {
    return new Promise((resolve, reject) => {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { reject(new Error('Please choose a JPG, PNG or WebP image.')); return; }
        if (file.size > MAX_COVER_INPUT) { reject(new Error('That image is over 5 MB. Please choose a smaller one.')); return; }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const scale = Math.min(1, 600 / img.width, 900 / img.height);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not process that image.')), 'image/jpeg', 0.85);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image.')); };
        img.src = url;
    });
}

async function setCoverFile(file) {
    if (!file) return;
    try {
        const blob = await prepareCover(file);
        if (state.coverUrl) URL.revokeObjectURL(state.coverUrl);
        state.cover = blob;
        state.coverUrl = URL.createObjectURL(blob);
        renderUploadPreview();
    } catch (err) { toast(err.message, 'error'); }
    finally { $('upCover').value = ''; }
}

function clearCover() {
    if (state.coverUrl) URL.revokeObjectURL(state.coverUrl);
    state.cover = null;
    state.coverUrl = null;
    renderUploadPreview();
}

function renderUploadPreview() {
    const img = $('upPreviewImg');
    img.src = state.coverUrl || generatedCover({
        title: $('upTitle').value.trim() || 'Your book title',
        author: $('upAuthor').value.trim() || 'Author name',
        category: $('upCategory').value
    });
    $('coverRemove').hidden = !state.cover;
    $('coverHintText').textContent = state.cover ? 'Change cover' : 'Upload cover';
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
                url: $('upUrl').value, cost: $('upCost').value, rating: $('upRating').value,
                cover: state.cover
            });
            state.books.unshift(res.book);
            form.reset();
            clearCover();
            await refreshUser();
            toast(res.reward
                ? `“${res.book.title}” is on the shelf! +${res.reward} points.`
                : `“${res.book.title}” is on the shelf! (Daily reward limit reached.)`, 'success');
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
    $('pCost').innerHTML = book.cost === 0 ? 'Free' : `<i class="fas fa-coins" style="color:var(--gold)"></i> ${book.cost}`;
    const img = $('pImg');
    const fresh = img.cloneNode(false); // drop any old error listener
    img.replaceWith(fresh);
    setCover(fresh, book, true);
    $('pDesc').textContent = book.trending
        ? `One of this week's most-read books on the ${book.category} shelf. Unlock it once and it stays in your library: open the PDF any time, free.`
        : `From the ${book.category} shelf. Unlock it once and it stays in your library: open the PDF any time, free.`;

    const u = state.user;
    const owned = isOwned(book.id);
    const bal = $('pBalance');
    bal.hidden = !u || owned || book.cost === 0;
    if (u && !owned && book.cost > 0) {
        const left = u.points - book.cost;
        bal.classList.toggle('short', left < 0);
        bal.innerHTML = left < 0
            ? `<i class="fas fa-circle-exclamation"></i> You have ${u.points} points. Share a book to earn 100 more.`
            : `<i class="fas fa-coins"></i> You have ${u.points} points, ${left} left after unlocking.`;
    }

    const dl = $('dlBtn');
    dl.innerHTML = !u
        ? '<i class="fas fa-right-to-bracket"></i> Log in to unlock'
        : owned
            ? '<i class="fas fa-book-open"></i> Open PDF'
            : book.cost === 0
                ? '<i class="fas fa-download"></i> Get it free'
                : `<i class="fas fa-unlock"></i> Unlock for ${book.cost} pts`;
    dl.onclick = () => getBook(book.id, dl);

    const wished = inWishlist(book.id);
    const wb = $('wishBtn');
    wb.innerHTML = `<i class="${wished ? 'fas' : 'far'} fa-heart"${wished ? ' style="color:#dc2626"' : ''}></i> ${wished ? 'Saved' : 'Save'}`;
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
    closeUserMenu();
    switchAuthTab(tab);
    openModal('authModal');
    setTimeout(() => $(tab === 'login' ? 'logEmail' : 'signUser').focus(), 60);
}
function closeAuthModal() { closeModal('authModal'); }

function switchAuthTab(tab) {
    document.querySelectorAll('.auth-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('loginForm').classList.toggle('active', tab === 'login');
    $('signupForm').classList.toggle('active', tab === 'signup');
    $('authTitle').textContent = tab === 'login' ? 'Welcome back' : 'Join BookSwap';
    $('authSub').textContent = tab === 'login'
        ? 'Log in to unlock books and keep your wishlist.'
        : 'Free to join. Start with 100 points and share books to earn more.';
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
    closeUserMenu();
    try { await api.signOut(); } catch (err) { toast(err.message, 'error'); return; }
    state.user = null;
    switchView('home');
    renderAll();
    toast('You have been logged out.', 'info');
}

// ------------------------------------------------------- account menu & theme

function toggleUserMenu() {
    const menu = $('userMenu');
    menu.hidden = !menu.hidden;
    $('avatarBtn').setAttribute('aria-expanded', String(!menu.hidden));
}
function closeUserMenu() {
    $('userMenu').hidden = true;
    $('avatarBtn').setAttribute('aria-expanded', 'false');
}
function accountTab() {
    if (!state.user) { openAuthModal('login'); return; }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toggleUserMenu();
}

function applyThemeLabel() {
    const isDark = document.documentElement.classList.contains('dark-mode');
    $('themeIcon').className = isDark ? 'fas fa-sun' : 'fas fa-moon';
    $('themeBtn').setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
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
        if (!e.target.closest('#account')) closeUserMenu();
        const target = e.target.closest('[data-action]');
        const card = e.target.closest('.book-card');
        if (!target || !card || card.classList.contains('skeleton')) return;
        const id = Number(card.dataset.id);
        const action = target.dataset.action;
        if (action === 'wish') { e.stopPropagation(); toggleWishlist(id, target); }
        else if (action === 'get') getBook(id, target);
        else if (action === 'preview') openPreview(id);
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Enter' && e.target.matches('.cover-wrap[data-action="preview"]')) {
            const card = e.target.closest('.book-card');
            if (card && !card.classList.contains('skeleton')) openPreview(Number(card.dataset.id));
        }
    });

    document.querySelectorAll('.history-list').forEach(list => list.addEventListener('click', e => {
        const item = e.target.closest('.history-item');
        if (item) openPreview(Number(item.dataset.id));
    }));

    $('categoryTabs').addEventListener('click', e => {
        const btn = e.target.closest('.cat-btn');
        if (!btn) return;
        state.category = btn.dataset.category;
        renderHome();
    });

    const onSearch = debounce(() => {
        state.query = $('searchInput').value.trim();
        if (state.view !== 'home') switchView('home');
        renderHome();
        if (state.query) $('library').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 180);
    $('searchInput').addEventListener('input', onSearch);

    $('sortSelect').addEventListener('change', e => { state.sort = e.target.value; renderHome(); });
    $('uploadForm').addEventListener('submit', handleUpload);
    $('loginForm').addEventListener('submit', processLogin);
    $('signupForm').addEventListener('submit', processSignup);

    // Upload form: live cover preview + image picker with drag and drop.
    ['upTitle', 'upAuthor', 'upCategory'].forEach(id => $(id).addEventListener('input', () => { if (!state.cover) renderUploadPreview(); }));
    $('upCover').addEventListener('change', e => setCoverFile(e.target.files[0]));
    $('coverRemove').addEventListener('click', clearCover);
    const drop = $('coverDrop');
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('dragging'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('dragging')));
    drop.addEventListener('drop', e => { e.preventDefault(); setCoverFile(e.dataTransfer.files[0]); });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') { closePreviewModal(); closeAuthModal(); closeUserMenu(); }
        if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
            e.preventDefault();
            $('searchInput').focus();
        }
    });

    const topbar = $('topbar');
    const onScroll = () => topbar.classList.toggle('scrolled', window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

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
