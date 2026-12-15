-- meals.ingredients is jsonb. POST /api/meals used to JSON.stringify the
-- ingredient array before saving, which stored a jsonb *string* containing an
-- array instead of an array. The route now sends the array itself; unwrap any
-- rows saved the old way.
update public.meals
   set ingredients = (ingredients #>> '{}')::jsonb
 where jsonb_typeof(ingredients) = 'string'
   and left(btrim(ingredients #>> '{}'), 1) = '[';
