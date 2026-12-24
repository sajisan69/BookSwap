-- BookSwap migration 002: let readers upload a cover image when sharing a book.
-- Run once in Dashboard → SQL Editor if your database was created before this change.
-- (Fresh installs get the same thing from schema.sql.)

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

-- upload_book() gains an optional cover image URL.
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
