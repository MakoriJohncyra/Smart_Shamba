
-- ============================================================
-- SMART SHAMBA - DATABASE SEED
-- Sample data for all five group members to use consistently.
--
-- Demo password for all seeded accounts:
-- SmartShamba@123
--
-- Run against an initialized smart_shamba database.
-- Safe to execute repeatedly.
-- ============================================================

BEGIN;

-- Required for generating bcrypt-compatible password hashes.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- 1. FARMS
-- ============================================================

INSERT INTO farm (farm_name, location, contact_phone)
SELECT 'Smart Shamba Demo Farm', 'Eldoret, Kenya', '+254700000001'
WHERE NOT EXISTS (
    SELECT 1 FROM farm
    WHERE farm_name = 'Smart Shamba Demo Farm'
);

INSERT INTO farm (farm_name, location, contact_phone)
SELECT 'Green Valley Dairy Farm', 'Nakuru, Kenya', '+254700000002'
WHERE NOT EXISTS (
    SELECT 1 FROM farm
    WHERE farm_name = 'Green Valley Dairy Farm'
);

-- ============================================================
-- 2. USERS
-- All demo accounts use the same password.
-- Passwords are hashed using bcrypt-compatible Blowfish.
-- ============================================================

INSERT INTO "user" (
    farm_id,
    full_name,
    email,
    phone,
    password_hash,
    role
)
SELECT
    f.farm_id,
    u.full_name,
    u.email,
    u.phone,
    crypt('SmartShamba@123', gen_salt('bf', 12)),
    u.role
FROM (
    VALUES
        ('Demo Administrator', 'admin@smartshamba.test',
         '+254711000001', 'ADMINISTRATOR'),

        ('Demo Farm Owner', 'owner@smartshamba.test',
         '+254711000002', 'FARM_OWNER'),

        ('Demo Farm Manager', 'manager@smartshamba.test',
         '+254711000003', 'FARM_MANAGER'),

        ('Demo Farm Worker', 'worker@smartshamba.test',
         '+254711000004', 'FARM_WORKER'),

        ('Demo Veterinary Officer', 'vet@smartshamba.test',
         '+254711000005', 'VET_OFFICER')
) AS u(full_name, email, phone, role)
CROSS JOIN farm f
WHERE f.farm_name = 'Smart Shamba Demo Farm'
ON CONFLICT (email) DO NOTHING;

-- ============================================================
-- 3. ANIMALS
-- ============================================================

INSERT INTO animal (
    farm_id,
    tag_number,
    name,
    species,
    breed,
    sex,
    date_of_birth,
    status
)
SELECT
    f.farm_id,
    a.tag_number,
    a.name,
    'Cattle',
    a.breed,
    a.sex,
    a.date_of_birth::DATE,
    'ACTIVE'
FROM farm f
CROSS JOIN (
    VALUES
        ('SH001', 'Bella', 'Friesian', 'FEMALE', '2022-03-15'),
        ('SH002', 'Max', 'Ayrshire', 'MALE', '2021-06-20'),
        ('SH003', 'Daisy', 'Friesian', 'FEMALE', '2023-01-10'),
        ('SH004', 'Coco', 'Jersey', 'FEMALE', '2022-08-05'),
        ('SH005', 'Rocky', 'Guernsey', 'MALE', '2021-11-12'),
        ('SH006', 'Luna', 'Friesian', 'FEMALE', '2023-04-18'),
        ('SH007', 'Molly', 'Ayrshire', 'FEMALE', '2022-12-01'),
        ('SH008', 'Charlie', 'Jersey', 'MALE', '2023-07-25')
) AS a(tag_number, name, breed, sex, date_of_birth)
WHERE f.farm_name = 'Smart Shamba Demo Farm'
ON CONFLICT (farm_id, tag_number) DO NOTHING;

-- ============================================================
-- 4. CALF
-- ============================================================

INSERT INTO calf (
    farm_id,
    animal_id,
    mother_animal_id,
    birth_date,
    birth_weight_kg,
    notes
)
SELECT
    f.farm_id,
    calf_animal.animal_id,
    mother.animal_id,
    '2024-05-10',
    32.50,
    'Healthy demo calf.'
FROM farm f
JOIN animal calf_animal
    ON calf_animal.farm_id = f.farm_id
   AND calf_animal.tag_number = 'SH008'
JOIN animal mother
    ON mother.farm_id = f.farm_id
   AND mother.tag_number = 'SH003'
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND NOT EXISTS (
    SELECT 1 FROM calf c
    WHERE c.animal_id = calf_animal.animal_id
);

-- ============================================================
-- 5. MILK RECORDS
-- ============================================================

INSERT INTO milk_record (
    animal_id,
    recorded_by,
    record_date,
    session,
    quantity_litres,
    notes
)
SELECT
    a.animal_id,
    u.user_id,
    CURRENT_DATE - sample.day_offset,
    sample.session,
    sample.quantity,
    'Demo milk production record.'
FROM farm f
JOIN animal a ON a.farm_id = f.farm_id
JOIN "user" u ON u.email = 'manager@smartshamba.test'
CROSS JOIN (
    VALUES
        (1, 'MORNING', 12.50, 'SH001'),
        (1, 'EVENING', 10.00, 'SH001'),
        (2, 'MORNING', 14.00, 'SH003'),
        (2, 'EVENING', 11.50, 'SH003'),
        (3, 'MORNING', 9.50, 'SH004'),
        (3, 'EVENING', 8.00, 'SH004')
) AS sample(day_offset, session, quantity, tag)
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND a.tag_number = sample.tag
AND NOT EXISTS (
    SELECT 1 FROM milk_record m
    WHERE m.animal_id = a.animal_id
      AND m.record_date = CURRENT_DATE - sample.day_offset
      AND m.session = sample.session
);

-- ============================================================
-- 6. FEED RECORDS
-- ============================================================

INSERT INTO feed_record (
    farm_id,
    animal_id,
    recorded_by,
    feed_type,
    quantity,
    unit,
    cost
)
SELECT
    f.farm_id,
    a.animal_id,
    u.user_id,
    sample.feed_type,
    sample.quantity,
    sample.unit,
    sample.cost
FROM farm f
JOIN "user" u ON u.email = 'worker@smartshamba.test'
JOIN animal a ON a.farm_id = f.farm_id
CROSS JOIN (
    VALUES
        ('SH001', 'Dairy Meal', 5.00, 'KG', 350.00),
        ('SH003', 'Napier Grass', 15.00, 'KG', 150.00),
        ('SH004', 'Hay', 8.00, 'KG', 200.00)
) AS sample(tag, feed_type, quantity, unit, cost)
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND a.tag_number = sample.tag
AND NOT EXISTS (
    SELECT 1 FROM feed_record fr
    WHERE fr.farm_id = f.farm_id
      AND fr.animal_id = a.animal_id
      AND fr.feed_type = sample.feed_type
      AND fr.recorded_at::DATE = CURRENT_DATE
);

-- ============================================================
-- 7. BREEDING EVENTS
-- ============================================================

INSERT INTO breeding_event (
    animal_id,
    event_type,
    event_date,
    sire_reference,
    expected_due_date,
    outcome,
    recorded_by,
    notes
)
SELECT
    a.animal_id,
    'SERVICE',
    CURRENT_DATE - 30,
    'BULL-001',
    CURRENT_DATE + 240,
    'Pending pregnancy confirmation.',
    u.user_id,
    'Demo breeding record.'
FROM animal a
JOIN farm f ON f.farm_id = a.farm_id
JOIN "user" u ON u.email = 'manager@smartshamba.test'
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND a.tag_number = 'SH001'
AND NOT EXISTS (
    SELECT 1 FROM breeding_event b
    WHERE b.animal_id = a.animal_id
      AND b.event_type = 'SERVICE'
      AND b.event_date = CURRENT_DATE - 30
);

-- ============================================================
-- 8. HEALTH RECORDS
-- ============================================================

INSERT INTO health_record (
    animal_id,
    attended_by,
    visit_date,
    symptoms,
    diagnosis,
    treatment,
    follow_up_date,
    notes
)
SELECT
    a.animal_id,
    u.user_id,
    CURRENT_DATE - 7,
    'Reduced appetite.',
    'Mild digestive disturbance.',
    'Veterinary observation and supportive care.',
    CURRENT_DATE + 7,
    'Demo veterinary health record.'
FROM animal a
JOIN farm f ON f.farm_id = a.farm_id
JOIN "user" u ON u.email = 'vet@smartshamba.test'
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND a.tag_number = 'SH004'
AND NOT EXISTS (
    SELECT 1 FROM health_record h
    WHERE h.animal_id = a.animal_id
      AND h.visit_date = CURRENT_DATE - 7
      AND h.diagnosis = 'Mild digestive disturbance.'
);

-- ============================================================
-- 9. VACCINATION RECORDS
-- ============================================================

INSERT INTO vaccination_record (
    animal_id,
    vaccine_name,
    vaccination_date,
    next_due_date,
    administered_by,
    batch_number,
    notes
)
SELECT
    a.animal_id,
    'Foot and Mouth Disease Vaccine',
    CURRENT_DATE - 30,
    CURRENT_DATE + 150,
    u.user_id,
    'FMD-DEMO-001',
    'Demo vaccination record.'
FROM animal a
JOIN farm f ON f.farm_id = a.farm_id
JOIN "user" u ON u.email = 'vet@smartshamba.test'
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND a.tag_number = 'SH001'
AND NOT EXISTS (
    SELECT 1 FROM vaccination_record v
    WHERE v.animal_id = a.animal_id
      AND v.batch_number = 'FMD-DEMO-001'
);

-- ============================================================
-- 10. GROWTH RECORDS
-- ============================================================

INSERT INTO growth_record (
    animal_id,
    measured_on,
    weight_kg,
    height_cm,
    notes
)
SELECT
    a.animal_id,
    CURRENT_DATE - 14,
    280.50,
    125.00,
    'Demo growth measurement.'
FROM animal a
JOIN farm f ON f.farm_id = a.farm_id
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND a.tag_number = 'SH003'
AND NOT EXISTS (
    SELECT 1 FROM growth_record g
    WHERE g.animal_id = a.animal_id
      AND g.measured_on = CURRENT_DATE - 14
);

-- ============================================================
-- 11. FINANCIAL TRANSACTIONS
-- ============================================================

INSERT INTO financial_transaction (
    farm_id,
    transaction_type,
    category,
    amount,
    transaction_date,
    description,
    recorded_by
)
SELECT
    f.farm_id,
    sample.transaction_type,
    sample.category,
    sample.amount,
    CURRENT_DATE - sample.day_offset,
    sample.description,
    u.user_id
FROM farm f
JOIN "user" u ON u.email = 'owner@smartshamba.test'
CROSS JOIN (
    VALUES
        ('INCOME', 'Milk Sales', 25000.00, 2, 'Milk sales revenue.'),
        ('EXPENSE', 'Animal Feed', 8500.00, 3, 'Purchased dairy feed.'),
        ('EXPENSE', 'Veterinary Services', 3000.00, 5, 'Veterinary service costs.')
) AS sample(transaction_type, category, amount, day_offset, description)
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND NOT EXISTS (
    SELECT 1 FROM financial_transaction ft
    WHERE ft.farm_id = f.farm_id
      AND ft.category = sample.category
      AND ft.transaction_date = CURRENT_DATE - sample.day_offset
      AND ft.amount = sample.amount
);

-- ============================================================
-- 12. SALES
-- ============================================================

WITH sale_context AS (
    SELECT
        f.farm_id,
        a.animal_id,
        u.user_id
    FROM farm f
    JOIN animal a ON a.farm_id = f.farm_id
    JOIN "user" u ON u.email = 'owner@smartshamba.test'
    WHERE f.farm_name = 'Smart Shamba Demo Farm'
    AND a.tag_number = 'SH001'
    AND NOT EXISTS (
        SELECT 1 FROM sale s
        WHERE s.farm_id = f.farm_id
          AND s.product_description = 'Fresh milk'
          AND s.buyer_name = 'Demo Dairy Customer'
          AND s.sale_date = CURRENT_DATE - 2
    )
), sale_income AS (
    INSERT INTO financial_transaction (
        farm_id,
        transaction_type,
        category,
        amount,
        transaction_date,
        description,
        recorded_by
    )
    SELECT
        farm_id,
        'INCOME',
        'Sales',
        7000.00,
        CURRENT_DATE - 2,
        'Sale: Fresh milk — Buyer: Demo Dairy Customer',
        user_id
    FROM sale_context
    RETURNING transaction_id, farm_id
)
INSERT INTO sale (
    farm_id,
    transaction_id,
    animal_id,
    product_description,
    quantity,
    unit,
    unit_price,
    total_amount,
    buyer_name,
    sale_date,
    recorded_by
)
SELECT
    c.farm_id,
    i.transaction_id,
    c.animal_id,
    'Fresh milk',
    100.00,
    'LITRES',
    70.00,
    7000.00,
    'Demo Dairy Customer',
    CURRENT_DATE - 2,
    c.user_id
FROM sale_context c
JOIN sale_income i ON i.farm_id = c.farm_id;

-- ============================================================
-- 13. NOTIFICATIONS
-- ============================================================

INSERT INTO notification (
    user_id,
    farm_id,
    title,
    message,
    channel
)
SELECT
    u.user_id,
    f.farm_id,
    'Welcome to Smart Shamba',
    'Your demo Smart Shamba account is ready.',
    'IN_APP'
FROM farm f
JOIN "user" u ON u.email = 'owner@smartshamba.test'
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND NOT EXISTS (
    SELECT 1 FROM notification n
    WHERE n.user_id = u.user_id
      AND n.title = 'Welcome to Smart Shamba'
);

-- ============================================================
-- 14. AUDIT LOGS
-- ============================================================

INSERT INTO audit_log (
    user_id,
    farm_id,
    action,
    entity_name,
    entity_id,
    details
)
SELECT
    u.user_id,
    f.farm_id,
    'DEMO_SEED_CREATED',
    'farm',
    f.farm_id,
    jsonb_build_object(
        'source', 'seed.sql',
        'description', 'Initial demo farm data'
    )
FROM farm f
JOIN "user" u ON u.email = 'admin@smartshamba.test'
WHERE f.farm_name = 'Smart Shamba Demo Farm'
AND NOT EXISTS (
    SELECT 1 FROM audit_log al
    WHERE al.farm_id = f.farm_id
      AND al.action = 'DEMO_SEED_CREATED'
      AND al.entity_name = 'farm'
);

COMMIT;

-- ============================================================
-- SEED SUMMARY
-- ============================================================

SELECT 'Farms' AS entity, COUNT(*) AS total
FROM farm
WHERE farm_name IN ('Smart Shamba Demo Farm', 'Green Valley Dairy Farm')

UNION ALL

SELECT 'Demo Users', COUNT(*)
FROM "user"
WHERE email LIKE '%@smartshamba.test'

UNION ALL

SELECT 'Demo Animals', COUNT(*)
FROM animal a
JOIN farm f ON f.farm_id = a.farm_id
WHERE f.farm_name = 'Smart Shamba Demo Farm';
