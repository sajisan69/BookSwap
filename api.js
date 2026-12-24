// BookSwap data layer.
//
// Exposes window.BookSwapApi with one interface and two implementations:
//   - SupabaseApi: real shared backend (used when config.js has keys)
//   - LocalApi:    demo mode backed by this browser's localStorage
//
// Interface (all async):
//   init()                         -> profile | null
//   onAuthChange(cb)               -> cb(profile | null) when the session changes
//   listBooks()                    -> Book[]
//   signUp({username,email,password}) -> { profile, needsConfirmation }
//   signIn({email,password})       -> profile
//   signOut()
//   getProfile()                   -> profile | null
//   getBook(bookId)                -> { url, points, charged }   (spends points once)
//   toggleWishlist(bookId)         -> boolean (true if now in wishlist)
//   uploadBook({title,author,category,cost,rating,url,cover?:Blob}) -> { book, points, reward }
//
// Book:    { id, title, author, category, cost, rating, trending, image, uploadedBy, createdAt }
// Profile: { id, username, email, points, wishlist:number[], owned:number[],
//            downloads:{bookId,title,at}[], uploads:{bookId,title,at}[] }

(function () {
    const CATEGORIES = ['Technology', 'Fiction', 'Science', 'Business', 'Other'];
    const UPLOAD_REWARD = 100;
    const SIGNUP_POINTS = 100;

    function validateUpload(b) {
        const title = (b.title || '').trim();
        const author = (b.author || '').trim();
        const url = (b.url || '').trim();
        const cost = Number.parseInt(b.cost, 10);
        const rating = Number.parseFloat(b.rating);
        if (!title || title.length > 150) throw new Error('Title is required (max 150 characters).');
        if (!author || author.length > 100) throw new Error('Author is required (max 100 characters).');
        if (!CATEGORIES.includes(b.category)) throw new Error('Pick a valid category.');
        if (!/^https?:\/\//i.test(url)) throw new Error('Download link must start with http:// or https://');
        if (!Number.isFinite(cost) || cost < 0 || cost > 1000) throw new Error('Cost must be between 0 and 1000 points.');
        if (!Number.isFinite(rating) || rating < 1 || rating > 5) throw new Error('Rating must be between 1 and 5.');
        const cover = b.cover || null;
        if (cover && (!/^image\/(jpeg|png|webp)$/.test(cover.type) || cover.size > 2 * 1024 * 1024)) throw new Error('Cover must be a JPG, PNG or WebP image under 2 MB.');
        return { title, author, category: b.category, url, cost, rating: Math.round(rating * 10) / 10, cover };
    }

    const blobToDataUrl = blob => new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(new Error('Could not read the cover image.'));
        r.readAsDataURL(blob);
    });

    // ---------------------------------------------------------------- Local
    function createLocalApi() {
        const K = { books: 'bs_books_v11', users: 'bs_users_v10', session: 'bs_session_v10' };
        const listeners = [];

        const read = (k, fallback) => {
            try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
            catch { return fallback; }
        };
        const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

        function books() {
            let b = read(K.books, null);
            if (!b) { b = window.BOOKSWAP_SEED_BOOKS.map(x => ({ ...x })); write(K.books, b); }
            return b;
        }
        function users() {
            let u = read(K.users, null);
            if (!u) {
                u = [{ id: 'local-admin', username: 'admin', email: 'admin@test.com', password: '123',
                       points: 500, wishlist: [], owned: [], downloads: [], uploads: [] }];
                write(K.users, u);
            }
            return u;
        }
        function currentRaw() {
            const id = read(K.session, null);
            return id ? users().find(u => u.id === id) || null : null;
        }
        function saveUser(user) {
            const all = users();
            const i = all.findIndex(u => u.id === user.id);
            if (i !== -1) all[i] = user; else all.push(user);
            write(K.users, all);
        }
        function toProfile(u) {
            if (!u) return null;
            const { password, ...rest } = u;
            return JSON.parse(JSON.stringify(rest));
        }
        const emit = () => { const p = toProfile(currentRaw()); listeners.forEach(cb => cb(p)); };
        const requireUser = () => {
            const u = currentRaw();
            if (!u) throw new Error('Please log in first.');
            return u;
        };

        return {
            mode: 'local',
            async init() { books(); users(); return toProfile(currentRaw()); },
            onAuthChange(cb) { listeners.push(cb); },
            async listBooks() { return books().map(({ downloadUrl, ...b }) => b); },

            async signUp({ username, email, password }) {
                username = (username || '').trim();
                email = (email || '').trim().toLowerCase();
                if (username.length < 3) throw new Error('Username must be at least 3 characters.');
                if ((password || '').length < 6) throw new Error('Password must be at least 6 characters.');
                const all = users();
                if (all.some(u => u.username.toLowerCase() === username.toLowerCase())) throw new Error('That username is taken.');
                if (all.some(u => u.email === email)) throw new Error('An account with that email already exists.');
                const user = { id: 'local-' + Date.now(), username, email, password, points: SIGNUP_POINTS,
                               wishlist: [], owned: [], downloads: [], uploads: [] };
                saveUser(user);
                write(K.session, user.id);
                emit();
                return { profile: toProfile(user), needsConfirmation: false };
            },

            async signIn({ email, password }) {
                const id = (email || '').trim().toLowerCase();
                const user = users().find(u => (u.email === id || u.username.toLowerCase() === id) && u.password === password);
                if (!user) throw new Error('Wrong email or password. (Demo account: admin@test.com / 123)');
                write(K.session, user.id);
                emit();
                return toProfile(user);
            },

            async signOut() { localStorage.removeItem(K.session); emit(); },
            async getProfile() { return toProfile(currentRaw()); },

            async getBook(bookId) {
                const user = requireUser();
                const book = books().find(b => b.id === bookId);
                if (!book) throw new Error('Book not found.');
                if (user.owned.includes(bookId)) return { url: book.downloadUrl, points: user.points, charged: false };
                if (user.points < book.cost) throw new Error(`Not enough points. You have ${user.points}, this book costs ${book.cost}.`);
                user.points -= book.cost;
                user.owned.push(bookId);
                user.downloads.unshift({ bookId, title: book.title, at: new Date().toISOString() });
                saveUser(user);
                return { url: book.downloadUrl, points: user.points, charged: true };
            },

            async toggleWishlist(bookId) {
                const user = requireUser();
                const i = user.wishlist.indexOf(bookId);
                if (i === -1) user.wishlist.push(bookId); else user.wishlist.splice(i, 1);
                saveUser(user);
                return i === -1;
            },

            async uploadBook(input) {
                const user = requireUser();
                const v = validateUpload(input);
                const all = books();
                const image = v.cover ? await blobToDataUrl(v.cover) : null;
                const book = { id: Date.now(), title: v.title, author: v.author, category: v.category,
                               cost: v.cost, rating: v.rating, trending: false, image,
                               downloadUrl: v.url, uploadedBy: user.id, createdAt: new Date().toISOString() };
                all.unshift(book);
                try { write(K.books, all); }
                catch { throw new Error('Browser storage is full. Try a smaller cover image.'); }
                user.points += UPLOAD_REWARD;
                user.owned.push(book.id);
                user.uploads.unshift({ bookId: book.id, title: book.title, at: book.createdAt });
                saveUser(user);
                const { downloadUrl, ...pub } = book;
                return { book: pub, points: user.points, reward: UPLOAD_REWARD };
            }
        };
    }

    // ------------------------------------------------------------- Supabase
    function createSupabaseApi(url, key) {
        const sb = window.supabase.createClient(url, key);
        const BOOK_COLS = 'id,title,author,category,cost,rating,trending,image,uploaded_by,created_at';

        const mapBook = r => ({
            id: r.id, title: r.title, author: r.author, category: r.category, cost: r.cost,
            rating: Number(r.rating), trending: r.trending, image: r.image,
            uploadedBy: r.uploaded_by, createdAt: r.created_at
        });
        const fail = (error, fallback) => {
            if (!error) return;
            throw new Error(error.message || fallback || 'Something went wrong.');
        };
        async function uid() {
            const { data } = await sb.auth.getSession();
            return data.session ? data.session.user : null;
        }

        async function loadProfile() {
            const user = await uid();
            if (!user) return null;
            const [prof, wish, purch, ups] = await Promise.all([
                sb.from('profiles').select('id,username,points').eq('id', user.id).maybeSingle(),
                sb.from('wishlist').select('book_id').eq('user_id', user.id),
                sb.from('purchases').select('book_id,created_at,books(title,uploaded_by)').eq('user_id', user.id).order('created_at', { ascending: false }),
                sb.from('books').select('id,title,created_at').eq('uploaded_by', user.id).order('created_at', { ascending: false })
            ]);
            fail(prof.error); fail(wish.error); fail(purch.error); fail(ups.error);
            if (!prof.data) return null;
            const purchases = purch.data || [];
            return {
                id: user.id,
                email: user.email,
                username: prof.data.username,
                points: prof.data.points,
                wishlist: (wish.data || []).map(w => w.book_id),
                owned: purchases.map(p => p.book_id),
                downloads: purchases
                    .filter(p => !p.books || p.books.uploaded_by !== user.id)
                    .map(p => ({ bookId: p.book_id, title: p.books ? p.books.title : 'Removed book', at: p.created_at })),
                uploads: (ups.data || []).map(b => ({ bookId: b.id, title: b.title, at: b.created_at }))
            };
        }

        return {
            mode: 'supabase',
            async init() { return loadProfile(); },
            onAuthChange(cb) {
                sb.auth.onAuthStateChange((event) => {
                    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
                        // Defer: calling Supabase inside this callback can deadlock the auth lock.
                        setTimeout(async () => cb(await loadProfile().catch(() => null)), 0);
                    }
                });
            },

            async listBooks() {
                const { data, error } = await sb.from('books').select(BOOK_COLS)
                    .order('created_at', { ascending: false }).order('id', { ascending: true });
                fail(error, 'Could not load books.');
                return data.map(mapBook);
            },

            async signUp({ username, email, password }) {
                username = (username || '').trim();
                if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) throw new Error('Username must be 3–24 letters, numbers or underscores.');
                const avail = await sb.rpc('username_available', { p_username: username });
                fail(avail.error);
                if (!avail.data) throw new Error('That username is taken.');
                const { data, error } = await sb.auth.signUp({
                    email: (email || '').trim(), password,
                    options: { data: { username }, emailRedirectTo: window.location.origin + window.location.pathname }
                });
                fail(error);
                if (!data.session) return { profile: null, needsConfirmation: true };
                return { profile: await loadProfile(), needsConfirmation: false };
            },

            async signIn({ email, password }) {
                const { error } = await sb.auth.signInWithPassword({ email: (email || '').trim(), password });
                fail(error);
                return loadProfile();
            },

            async signOut() { const { error } = await sb.auth.signOut(); fail(error); },
            getProfile: loadProfile,

            async getBook(bookId) {
                const { data, error } = await sb.rpc('purchase_book', { p_book_id: bookId });
                fail(error);
                return { url: data.url, points: data.points, charged: data.charged };
            },

            async toggleWishlist(bookId) {
                const user = await uid();
                if (!user) throw new Error('Please log in first.');
                const existing = await sb.from('wishlist').select('book_id').eq('user_id', user.id).eq('book_id', bookId).maybeSingle();
                fail(existing.error);
                if (existing.data) {
                    fail((await sb.from('wishlist').delete().eq('user_id', user.id).eq('book_id', bookId)).error);
                    return false;
                }
                fail((await sb.from('wishlist').insert({ user_id: user.id, book_id: bookId })).error);
                return true;
            },

            async uploadBook(input) {
                const v = validateUpload(input);
                const user = await uid();
                if (!user) throw new Error('Please log in first.');
                let image = null;
                if (v.cover) {
                    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[v.cover.type];
                    const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
                    const up = await sb.storage.from('covers').upload(path, v.cover, { contentType: v.cover.type, cacheControl: '31536000' });
                    fail(up.error, 'Could not upload the cover image.');
                    image = sb.storage.from('covers').getPublicUrl(path).data.publicUrl;
                }
                const args = {
                    p_title: v.title, p_author: v.author, p_category: v.category,
                    p_cost: v.cost, p_rating: v.rating, p_url: v.url
                };
                if (image) args.p_image = image;
                const { data, error } = await sb.rpc('upload_book', args);
                fail(error);
                const row = await sb.from('books').select(BOOK_COLS).eq('id', data.id).single();
                fail(row.error);
                return { book: mapBook(row.data), points: data.points, reward: data.reward };
            }
        };
    }

    const cfg = window.BOOKSWAP_CONFIG || {};
    const useSupabase = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
    window.BookSwapApi = useSupabase
        ? createSupabaseApi(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
        : createLocalApi();
    window.BOOKSWAP_CATEGORIES = CATEGORIES;
})();
