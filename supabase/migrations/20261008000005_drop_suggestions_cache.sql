-- suggestions_cache was never read or written by the app (the only caller
-- always bypassed the cache), and its policies let anonymous requests read
-- and write rows with user_id = 'anon'. The cache code has been removed from
-- the get-meal-suggestions edge function, so drop the table.
drop table if exists public.suggestions_cache;
