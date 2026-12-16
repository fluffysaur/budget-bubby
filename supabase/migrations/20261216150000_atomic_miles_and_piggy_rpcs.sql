-- Atomic SECURITY INVOKER RPCs for miles pool transfers and piggy-bank smashes.
-- Replaces sequential client-side mutations so partial failures roll back cleanly
-- while enforcing all table RLS policies and triggers.

create or replace function public.log_miles_transfer_atomic(
    p_source_pool_id uuid,
    p_target_airline text,
    p_points_spent numeric,
    p_miles_received numeric,
    p_target_pool_id uuid default null,
    p_create_target_pool boolean default false,
    p_target_pool_name text default null,
    p_target_preset_key text default null,
    p_target_unit_label text default 'miles',
    p_target_never_expires boolean default false,
    p_fee_sgd numeric default 0,
    p_transferred_at date default current_date,
    p_notes text default null
)
returns public.miles_transfers
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_source public.miles_pools;
    v_target_pool_id uuid := p_target_pool_id;
    v_existing_target_id uuid;
    v_transfer public.miles_transfers;
begin
    if coalesce(p_points_spent, 0) <= 0 or coalesce(p_miles_received, 0) <= 0 then
        raise exception 'Transfer amounts must be positive' using errcode = '22023';
    end if;

    select *
      into v_source
      from public.miles_pools
     where id = p_source_pool_id
       for update;

    if not found then
        raise exception 'Source miles pool not found' using errcode = 'P0002';
    end if;

    if v_source.balance < p_points_spent then
        raise exception 'Insufficient points in source pool' using errcode = '22023';
    end if;

    if v_target_pool_id is null and coalesce(p_create_target_pool, false) then
        select id
          into v_existing_target_id
          from public.miles_pools
         where household_id = v_source.household_id
           and owner_id = v_source.owner_id
           and kind = 'airline'
           and airline_code = p_target_airline
         limit 1
           for update;

        if found then
            v_target_pool_id := v_existing_target_id;
        else
            insert into public.miles_pools (
                household_id,
                owner_id,
                name,
                kind,
                preset_key,
                airline_code,
                unit_label,
                balance,
                never_expires
            )
            values (
                v_source.household_id,
                v_source.owner_id,
                coalesce(nullif(trim(p_target_pool_name), ''), p_target_airline),
                'airline',
                p_target_preset_key,
                p_target_airline,
                coalesce(nullif(trim(p_target_unit_label), ''), 'miles'),
                0,
                coalesce(p_target_never_expires, false)
            )
            returning id into v_target_pool_id;
        end if;
    elsif v_target_pool_id is not null and v_target_pool_id <> v_source.id then
        select id
          into v_existing_target_id
          from public.miles_pools
         where id = v_target_pool_id
           for update;

        if not found then
            raise exception 'Target miles pool not found' using errcode = 'P0002';
        end if;
    end if;

    update public.miles_pools
       set balance = balance - p_points_spent,
           updated_at = now()
     where id = v_source.id;

    if v_target_pool_id is not null then
        update public.miles_pools
           set balance = balance + p_miles_received,
               updated_at = now()
         where id = v_target_pool_id;
    end if;

    insert into public.miles_transfers (
        household_id,
        source_pool_id,
        target_pool_id,
        target_airline,
        points_spent,
        miles_received,
        fee_sgd,
        transferred_at,
        notes
    )
    values (
        v_source.household_id,
        v_source.id,
        v_target_pool_id,
        p_target_airline,
        p_points_spent,
        p_miles_received,
        greatest(0, coalesce(p_fee_sgd, 0)),
        coalesce(p_transferred_at, current_date),
        p_notes
    )
    returning * into v_transfer;

    return v_transfer;
end;
$$;

revoke all on function public.log_miles_transfer_atomic(
    uuid, text, numeric, numeric, uuid, boolean, text, text, text, boolean, numeric, date, text
) from public, anon;
grant execute on function public.log_miles_transfer_atomic(
    uuid, text, numeric, numeric, uuid, boolean, text, text, text, boolean, numeric, date, text
) to authenticated;

create or replace function public.smash_piggy_bank_atomic(
    p_piggy_id uuid,
    p_smashed_by uuid default null,
    p_target_date date default current_date
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_piggy public.piggy_banks;
    v_updated_piggy public.piggy_banks;
    v_goal public.savings_goals;
    v_total numeric := 0;
begin
    select *
      into v_piggy
      from public.piggy_banks
     where id = p_piggy_id
       for update;

    if not found then
        raise exception 'Piggy bank not found' using errcode = 'P0002';
    end if;

    if v_piggy.smashed_at is not null then
        raise exception 'Piggy bank is already smashed' using errcode = '22023';
    end if;

    select coalesce(round(sum(amount)::numeric, 2), 0)
      into v_total
      from public.piggy_coins
     where piggy_id = p_piggy_id;

    if v_total > 0 then
        insert into public.savings_goals (
            household_id,
            owner_id,
            title,
            target_amount,
            target_date,
            emoji,
            status,
            use_cpf_oa,
            cpf_oa_cap,
            goal_type,
            buffer_months
        )
        values (
            v_piggy.household_id,
            v_piggy.owner_id,
            v_piggy.name,
            v_total,
            coalesce(p_target_date, current_date),
            '🐷',
            'on_track',
            false,
            null,
            'standard',
            null
        )
        returning * into v_goal;
    end if;

    update public.piggy_banks
       set smashed_at = now(),
           smashed_by = p_smashed_by
     where id = p_piggy_id
     returning * into v_updated_piggy;

    return jsonb_build_object(
        'piggy', to_jsonb(v_updated_piggy),
        'goal', case when v_goal.id is not null then to_jsonb(v_goal) else null end
    );
end;
$$;

revoke all on function public.smash_piggy_bank_atomic(uuid, uuid, date) from public, anon;
grant execute on function public.smash_piggy_bank_atomic(uuid, uuid, date) to authenticated;
