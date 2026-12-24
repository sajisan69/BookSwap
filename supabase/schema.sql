-- BookSwap database schema for Supabase.
-- Run this once in your project's SQL Editor (Dashboard → SQL Editor → New query).
--
-- Security model
--   * Anyone can browse the catalogue, but download links are NOT readable directly:
--     they are only returned by purchase_book(), after points are spent.
--   * Points can only change through purchase_book() / upload_book(), which run
--     on the server. Clients cannot update their own profile row.

-- ------------------------------------------------------------------ tables

create table if not exists public.profiles (
    id          uuid primary key references auth.users (id) on delete cascade,
    username    text not null unique check (username ~ '^[A-Za-z0-9_]{3,24}$'),
    points      integer not null default 100 check (points >= 0),
    created_at  timestamptz not null default now()
);

create table if not exists public.books (
    id            bigint generated always as identity primary key,
    title         text not null check (char_length(title) between 1 and 150),
    author        text not null check (char_length(author) between 1 and 100),
    category      text not null check (category in ('Technology','Fiction','Science','Business','Other')),
    cost          integer not null default 0 check (cost between 0 and 1000),
    rating        numeric(2,1) not null default 4.0 check (rating between 1 and 5),
    trending      boolean not null default false,
    image         text,
    download_url  text not null check (download_url ~* '^https?://'),
    uploaded_by   uuid references public.profiles (id) on delete set null,
    created_at    timestamptz not null default now()
);

create table if not exists public.purchases (
    user_id     uuid not null references public.profiles (id) on delete cascade,
    book_id     bigint not null references public.books (id) on delete cascade,
    created_at  timestamptz not null default now(),
    primary key (user_id, book_id)
);

create table if not exists public.wishlist (
    user_id     uuid not null references public.profiles (id) on delete cascade,
    book_id     bigint not null references public.books (id) on delete cascade,
    created_at  timestamptz not null default now(),
    primary key (user_id, book_id)
);

-- --------------------------------------------------------- row level security

alter table public.profiles  enable row level security;
alter table public.books     enable row level security;
alter table public.purchases enable row level security;
alter table public.wishlist  enable row level security;

drop policy if exists "profiles: read own"   on public.profiles;
drop policy if exists "books: public read"   on public.books;
drop policy if exists "purchases: read own"  on public.purchases;
drop policy if exists "wishlist: read own"   on public.wishlist;
drop policy if exists "wishlist: add own"    on public.wishlist;
drop policy if exists "wishlist: remove own" on public.wishlist;

create policy "profiles: read own"   on public.profiles  for select using (id = auth.uid());
create policy "books: public read"   on public.books     for select using (true);
create policy "purchases: read own"  on public.purchases for select using (user_id = auth.uid());
create policy "wishlist: read own"   on public.wishlist  for select using (user_id = auth.uid());
create policy "wishlist: add own"    on public.wishlist  for insert with check (user_id = auth.uid());
create policy "wishlist: remove own" on public.wishlist  for delete using (user_id = auth.uid());

-- Table privileges: clients may only read (and edit their wishlist).
revoke all on public.profiles, public.books, public.purchases, public.wishlist from anon, authenticated;
grant select on public.profiles, public.purchases to authenticated;
grant select, insert, delete on public.wishlist to authenticated;
-- Every book column except download_url is publicly readable.
grant select (id, title, author, category, cost, rating, trending, image, uploaded_by, created_at)
    on public.books to anon, authenticated;

-- ------------------------------------------------------------------ functions

-- Create a profile row whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
    v_name text := nullif(trim(new.raw_user_meta_data ->> 'username'), '');
begin
    if v_name is null or v_name !~ '^[A-Za-z0-9_]{3,24}$' then
        v_name := 'reader_' || substr(replace(new.id::text, '-', ''), 1, 8);
    end if;
    if exists (select 1 from public.profiles where lower(username) = lower(v_name)) then
        v_name := left(v_name, 19) || '_' || substr(replace(new.id::text, '-', ''), 1, 4);
    end if;
    insert into public.profiles (id, username) values (new.id, v_name);
    return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

create or replace function public.username_available(p_username text)
returns boolean language sql security definer set search_path = public stable as $$
    select not exists (select 1 from public.profiles where lower(username) = lower(trim(p_username)));
$$;

-- Spend points on a book (once) and return its download link.
create or replace function public.purchase_book(p_book_id bigint)
returns json language plpgsql security definer set search_path = public as $$
declare
    v_uid    uuid := auth.uid();
    v_cost   integer;
    v_url    text;
    v_points integer;
begin
    if v_uid is null then raise exception 'Please log in first.'; end if;

    select cost, download_url into v_cost, v_url from books where id = p_book_id;
    if not found then raise exception 'Book not found.'; end if;

    if exists (select 1 from purchases where user_id = v_uid and book_id = p_book_id) then
        select points into v_points from profiles where id = v_uid;
        return json_build_object('url', v_url, 'points', v_points, 'charged', false);
    end if;

    update profiles set points = points - v_cost
        where id = v_uid and points >= v_cost
        returning points into v_points;
    if not found then
        select points into v_points from profiles where id = v_uid;
        raise exception 'Not enough points. You have %, this book costs %.', coalesce(v_points, 0), v_cost;
    end if;

    insert into purchases (user_id, book_id) values (v_uid, p_book_id);
    return json_build_object('url', v_url, 'points', v_points, 'charged', true);
end $$;

-- Add a book to the library. Rewards +100 points for up to 5 uploads per 24 hours.
-- Cover images live in the public 'covers' storage bucket.

-- Public bucket for cover images: anyone can view, max 2 MB, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

-- Logged-in users may only upload into their own folder: covers/<their user id>/...
drop policy if exists "covers: upload own folder" on storage.objects;
create policy "covers: upload own folder" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop function if exists public.upload_book(text, text, text, integer, numeric, text);

create or replace function public.upload_book(
    p_title text, p_author text, p_category text, p_cost integer, p_rating numeric, p_url text,
    p_image text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
    v_uid    uuid := auth.uid();
    v_id     bigint;
    v_recent integer;
    v_reward integer := 0;
    v_points integer;
    v_image  text := nullif(trim(coalesce(p_image, '')), '');
begin
    if v_uid is null then raise exception 'Please log in first.'; end if;

    -- Only accept covers stored in this project's covers bucket, in the uploader's own folder.
    if v_image is not null and v_image not like 'https://%/storage/v1/object/public/covers/' || v_uid::text || '/%' then
        raise exception 'Invalid cover image.';
    end if;

    select count(*) into v_recent from books
        where uploaded_by = v_uid and created_at > now() - interval '24 hours';

    insert into books (title, author, category, cost, rating, image, download_url, uploaded_by)
        values (trim(p_title), trim(p_author), p_category, p_cost, round(p_rating, 1), v_image, trim(p_url), v_uid)
        returning id into v_id;

    -- Uploaders own their own book.
    insert into purchases (user_id, book_id) values (v_uid, v_id);

    if v_recent < 5 then v_reward := 100; end if;
    update profiles set points = points + v_reward where id = v_uid returning points into v_points;

    return json_build_object('id', v_id, 'points', v_points, 'reward', v_reward);
end $$;

revoke execute on function public.upload_book(text, text, text, integer, numeric, text, text) from public, anon;
grant  execute on function public.upload_book(text, text, text, integer, numeric, text, text) to authenticated;

revoke execute on function public.handle_new_user()                 from public, anon, authenticated;
revoke execute on function public.purchase_book(bigint)             from public, anon;
grant  execute on function public.purchase_book(bigint)             to authenticated;
grant  execute on function public.username_available(text)          to anon, authenticated;

-- ---------------------------------------------------------------- seed data
-- Starter catalogue (only inserted when the table is empty).
-- All public domain or openly licensed books with real, freely shareable PDFs.

insert into public.books (title, author, category, cost, rating, trending, image, download_url)
select * from (values
    ('Pro Git', 'Scott Chacon & Ben Straub', 'Technology', 40, 4.8, true, 'images/books/progit.jpg', 'https://github.com/progit/progit2/releases/download/2.1.449/progit.pdf'),
    ('Think Python', 'Allen B. Downey', 'Technology', 35, 4.7, true, 'images/books/thinkpython.jpg', 'https://greenteapress.com/thinkpython2/thinkpython2.pdf'),
    ('Eloquent JavaScript', 'Marijn Haverbeke', 'Technology', 45, 4.7, true, 'images/books/eloquentjs.jpg', 'https://eloquentjavascript.net/Eloquent_JavaScript.pdf'),
    ('Think Java', 'Allen B. Downey & Chris Mayfield', 'Technology', 35, 4.4, false, 'images/books/thinkjava.jpg', 'https://greenteapress.com/thinkjava7/thinkjava2.pdf'),
    ('Mathematics for Computer Science', 'Eric Lehman, F. Thomson Leighton & Albert R. Meyer', 'Technology', 60, 4.6, false, 'images/books/mcs.jpg', 'https://courses.csail.mit.edu/6.042/spring18/mcs.pdf'),
    ('Think Complexity', 'Allen B. Downey', 'Technology', 40, 4.3, false, 'images/books/thinkcomplexity.jpg', 'https://greenteapress.com/complexity2/thinkcomplexity2.pdf'),
    ('University Physics, Volume 1', 'OpenStax', 'Science', 55, 4.6, true, 'images/books/os-physics.png', 'https://assets.openstax.org/oscms-prodcms/media/documents/university-physics-volume-1_-_WEB.pdf'),
    ('Chemistry 2e', 'OpenStax', 'Science', 50, 4.5, false, 'images/books/os-chemistry.png', 'https://assets.openstax.org/oscms-prodcms/media/documents/chemistry-2e_-_WEB.pdf'),
    ('Astronomy 2e', 'OpenStax', 'Science', 50, 4.7, true, 'images/books/os-astronomy.png', 'https://assets.openstax.org/oscms-prodcms/media/documents/astronomy-2e_-_WEB.pdf'),
    ('Introduction to Probability', 'Charles M. Grinstead & J. Laurie Snell', 'Science', 45, 4.4, false, 'images/books/probability.jpg', 'https://math.dartmouth.edu/~prob/prob/prob.pdf'),
    ('Think Stats', 'Allen B. Downey', 'Science', 35, 4.3, false, 'images/books/thinkstats.jpg', 'https://greenteapress.com/thinkstats2/thinkstats2.pdf'),
    ('Think Bayes', 'Allen B. Downey', 'Science', 35, 4.4, false, 'images/books/thinkbayes.jpg', 'https://greenteapress.com/thinkbayes/thinkbayes.pdf'),
    ('Pride and Prejudice', 'Jane Austen', 'Fiction', 20, 4.7, true, 'images/books/pride.jpg', 'https://www.planetebook.com/free-ebooks/pride-and-prejudice.pdf'),
    ('Frankenstein', 'Mary Shelley', 'Fiction', 20, 4.5, true, 'images/books/frankenstein.jpg', 'https://www.planetebook.com/free-ebooks/frankenstein.pdf'),
    ('The Great Gatsby', 'F. Scott Fitzgerald', 'Fiction', 25, 4.5, true, 'images/books/gatsby.jpg', 'https://www.planetebook.com/free-ebooks/the-great-gatsby.pdf'),
    ('Alice''s Adventures in Wonderland', 'Lewis Carroll', 'Fiction', 15, 4.4, false, 'images/books/alice.jpg', 'https://www.planetebook.com/free-ebooks/alices-adventures-in-wonderland.pdf'),
    ('Dracula', 'Bram Stoker', 'Fiction', 20, 4.5, true, 'images/books/dracula.jpg', 'https://www.planetebook.com/free-ebooks/dracula.pdf'),
    ('Moby Dick', 'Herman Melville', 'Fiction', 25, 4.1, false, 'images/books/mobydick.jpg', 'https://www.planetebook.com/free-ebooks/moby-dick.pdf'),
    ('The Picture of Dorian Gray', 'Oscar Wilde', 'Fiction', 20, 4.6, false, 'images/books/doriangray.jpg', 'https://www.planetebook.com/free-ebooks/the-picture-of-dorian-gray.pdf'),
    ('Jane Eyre', 'Charlotte Brontë', 'Fiction', 20, 4.5, false, 'images/books/janeeyre.jpg', 'https://www.planetebook.com/free-ebooks/jane-eyre.pdf'),
    ('The Time Machine', 'H. G. Wells', 'Fiction', 15, 4.2, false, 'images/books/timemachine.jpg', 'https://www.planetebook.com/free-ebooks/the-time-machine.pdf'),
    ('Wuthering Heights', 'Emily Brontë', 'Fiction', 20, 4.3, false, 'images/books/wuthering.jpg', 'https://www.planetebook.com/free-ebooks/wuthering-heights.pdf'),
    ('The Art of War', 'Sun Tzu', 'Other', 15, 4.6, true, 'images/books/artofwar.jpg', 'https://sites.ualberta.ca/~enoch/Readings/The_Art_Of_War.pdf'),
    ('The Prince', 'Niccolò Machiavelli', 'Other', 15, 4.2, false, 'images/books/prince.jpg', 'https://www.planetebook.com/free-ebooks/the-prince.pdf'),
    ('The Odyssey', 'Homer', 'Other', 20, 4.4, false, 'images/books/odyssey.jpg', 'https://www.planetebook.com/free-ebooks/the-odyssey.pdf')
) as v (title, author, category, cost, rating, trending, image, download_url)
where not exists (select 1 from public.books);
