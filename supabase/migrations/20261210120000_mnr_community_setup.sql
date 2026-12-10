-- MNR Community for the SABHA platform (communities / units).
-- Block A — MNR The Heights and Block B — MNR The Majesty:
-- 5 floors × 4 flats (101–104 … 501–504) = 20 flats per block, 40 total.
-- Unit numbers stay unique as A-101 / B-101 so existing UNIQUE (community_id, number) holds.
-- Expense categories include the labels used in the apartment expense scrutiny sheet.
-- Idempotent: safe to re-run.

DO $$
DECLARE
  v_community uuid := 'a2000000-0000-4000-8000-000000000001';
  v_owner uuid;
  v_block text;
  v_floor integer;
  v_flat integer;
  v_number text;
BEGIN
  SELECT id INTO v_owner FROM public.profiles WHERE lower(email) = 'admin@mnr.local';
  IF v_owner IS NULL THEN
    SELECT id INTO v_owner FROM public.profiles WHERE lower(email) = 'admin@demo.sabha.app';
  END IF;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'No admin profile found to own MNR Community (expected admin@mnr.local)';
  END IF;

  INSERT INTO public.communities (id, name, address, city, created_by)
  VALUES (
    v_community,
    'MNR Community',
    'Block A — MNR The Heights · Block B — MNR The Majesty',
    'Hyderabad',
    v_owner
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    address = EXCLUDED.address,
    city = EXCLUDED.city;

  INSERT INTO public.community_settings (
    community_id,
    financial_year_start_month,
    statement_due_day,
    treasurer_approval_limit,
    committee_approval_limit,
    committee_quorum,
    auditor_seats,
    timezone
  ) VALUES (
    v_community, 4, 10, 5000, 25000, 2, 2, 'Asia/Kolkata'
  )
  ON CONFLICT (community_id) DO UPDATE SET
    treasurer_approval_limit = EXCLUDED.treasurer_approval_limit,
    committee_approval_limit = EXCLUDED.committee_approval_limit,
    committee_quorum = EXCLUDED.committee_quorum,
    auditor_seats = EXCLUDED.auditor_seats,
    timezone = EXCLUDED.timezone,
    updated_at = now();

  INSERT INTO public.community_memberships (community_id, profile_id, role, created_by)
  VALUES
    (v_community, v_owner, 'platform_admin', v_owner),
    (v_community, v_owner, 'committee_admin', v_owner),
    (v_community, v_owner, 'treasurer', v_owner)
  ON CONFLICT (community_id, profile_id, role) DO UPDATE SET status = 'active';

  -- Default platform categories plus labels that match the expense scrutiny sheet.
  INSERT INTO public.expense_categories (community_id, name, active)
  SELECT v_community, names.name, true
  FROM (VALUES
    ('Security'),
    ('Housekeeping'),
    ('Electricity'),
    ('Water'),
    ('Lift maintenance'),
    ('Plumbing'),
    ('Civil repairs'),
    ('Gardening'),
    ('Administration'),
    ('Insurance'),
    ('Emergency repairs'),
    ('Other'),
    ('Generator / diesel'),
    ('Events'),
    ('Waste / housekeeping'),
    ('Repairs / infrastructure'),
    ('Water / borewell')
  ) AS names(name)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.expense_categories ec
    WHERE ec.community_id = v_community AND lower(ec.name) = lower(names.name)
  );

  FOR v_block IN SELECT unnest(ARRAY['A', 'B']) LOOP
    FOR v_floor IN 1..5 LOOP
      FOR v_flat IN 1..4 LOOP
        -- Floor 1 flat 1 → A-101; floor 5 flat 4 → A-504.
        -- Number already carries the block letter so the UI does not show A-A-101.
        v_number := v_block || '-' || (v_floor * 100 + v_flat)::text;
        INSERT INTO public.units (community_id, block, number)
        SELECT v_community, NULL, v_number
        WHERE NOT EXISTS (
          SELECT 1 FROM public.units u
          WHERE u.community_id = v_community AND u.number = v_number
        );
      END LOOP;
    END LOOP;
  END LOOP;

  -- Maintenance and corpus funds, plus a society bank account.
  INSERT INTO public.accounts (community_id, code, name, description, account_type, fund_kind)
  SELECT v_community, code, name, description, 'fund', fund_kind
  FROM (VALUES
    ('fund-maintenance', 'Maintenance fund', 'Monthly maintenance collections and related spend', 'maintenance'),
    ('fund-corpus', 'Corpus fund', 'Long-term corpus', 'corpus')
  ) AS funds(code, name, description, fund_kind)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.accounts a
    WHERE a.community_id = v_community AND a.code = funds.code
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.bank_accounts WHERE community_id = v_community AND label = 'MNR Society Account'
  ) THEN
    INSERT INTO public.bank_accounts (community_id, label, masked_number)
    VALUES (v_community, 'MNR Society Account', 'XXXXXX0001');

    INSERT INTO public.accounts (community_id, code, name, account_type, bank_account_id)
    SELECT
      v_community,
      'bank-mnr',
      'MNR Society Account',
      'bank',
      b.id
    FROM public.bank_accounts b
    WHERE b.community_id = v_community AND b.label = 'MNR Society Account'
      AND NOT EXISTS (
        SELECT 1 FROM public.accounts a
        WHERE a.community_id = v_community AND a.code = 'bank-mnr'
      );
  END IF;
END $$;

-- Keep the legacy SocietyOS society/block/flat tables aligned (already seeded on host;
-- this upsert is for fresh environments).
INSERT INTO public.societies (
  id, name, display_name, city, address, total_flats, monthly_fee, status, timezone
) VALUES (
  'a1000000-0000-4000-8000-000000000001',
  'MNR Apartments',
  'MNR The Heights & The Majesty',
  'Hyderabad',
  'MNR Apartments — Block A: The Heights, Block B: The Majesty',
  40,
  2000,
  'active',
  'Asia/Kolkata'
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  display_name = EXCLUDED.display_name,
  total_flats = 40,
  monthly_fee = EXCLUDED.monthly_fee,
  address = EXCLUDED.address;

INSERT INTO public.blocks (id, society_id, name, floors, flats_per_floor)
VALUES
  ('a1000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-000000000001', 'A — MNR The Heights', 5, 4),
  ('a1000000-0000-4000-8000-0000000000b1', 'a1000000-0000-4000-8000-000000000001', 'B — MNR The Majesty', 5, 4)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  floors = 5,
  flats_per_floor = 4;

DO $$
DECLARE
  v_society uuid := 'a1000000-0000-4000-8000-000000000001';
  v_block_id uuid;
  v_block text;
  v_floor integer;
  v_flat integer;
  v_number text;
BEGIN
  FOR v_block, v_block_id IN
    SELECT 'A', 'a1000000-0000-4000-8000-0000000000a1'::uuid
    UNION ALL
    SELECT 'B', 'a1000000-0000-4000-8000-0000000000b1'::uuid
  LOOP
    FOR v_floor IN 1..5 LOOP
      FOR v_flat IN 1..4 LOOP
        v_number := v_block || '-' || (v_floor * 100 + v_flat)::text;
        INSERT INTO public.flats (society_id, block_id, number, floor, status)
        SELECT v_society, v_block_id, v_number, v_floor, 'occupied'
        WHERE NOT EXISTS (
          SELECT 1 FROM public.flats f
          WHERE f.block_id = v_block_id AND f.number = v_number
        );
      END LOOP;
    END LOOP;
  END LOOP;
END $$;
