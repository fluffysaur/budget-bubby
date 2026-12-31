-- Each person's My Bubby colour (scarf and initial), seen by both partners.
-- A palette name such as 'ocean', 'none' for no scarf, or null until they pick.

alter table public.household_members
add column if not exists profile_colour text;
