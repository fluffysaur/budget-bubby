-- Household IANA timezone setting (#230). Currency column already exists on households.
alter table public.households
    add column if not exists timezone text not null default 'Asia/Singapore';
