import { pool } from "../config/db.js";
import {
  detectYieldDrops,
  getYieldDropWindow,
  toDateString,
} from "./decision-support.service.js";

function animalLabel(row) {
  return row.tag_number || row.animal_name || `Animal ${row.animal_id}`;
}

function toDueDate(value) {
  return value instanceof Date
    ? toDateString(value)
    : String(value).slice(0, 10);
}

async function insertForActiveFarmUsers(farmId, event) {
  const result = await pool.query(
    `INSERT INTO notification (
      user_id,
      farm_id,
      title,
      message,
      channel,
      event_type,
      due_date,
      event_key
    )
    SELECT
      u.user_id,
      $1,
      $2,
      $3,
      'IN_APP',
      $4,
      $5,
      $6
    FROM "user" u
    WHERE u.farm_id = $1
      AND u.is_active = TRUE
    ON CONFLICT (user_id, event_key) DO NOTHING`,
    [
      farmId,
      event.title,
      event.message,
      event.eventType,
      event.dueDate,
      event.eventKey,
    ],
  );

  return result.rowCount || 0;
}

async function getDueEvents(farmId, asOf) {
  const events = [];

  const vaccinations = await pool.query(
    `SELECT
      vr.vaccination_record_id AS source_id,
      vr.vaccine_name,
      vr.next_due_date AS due_date,
      a.animal_id,
      a.tag_number,
      a.name AS animal_name
    FROM vaccination_record vr
    JOIN animal a ON a.animal_id = vr.animal_id
    WHERE a.farm_id = $1
      AND a.status = 'ACTIVE'
      AND vr.next_due_date IS NOT NULL
      AND vr.next_due_date BETWEEN
        ($2::date - INTERVAL '30 days') AND
        ($2::date + INTERVAL '7 days')`,
    [farmId, asOf],
  );

  for (const row of vaccinations.rows) {
    const label = animalLabel(row);
    const dueDate = toDueDate(row.due_date);
    events.push({
      eventType: "VACCINATION_DUE",
      eventKey: `VACCINATION:${row.source_id}:${dueDate}`,
      dueDate,
      title: `Vaccination due: ${label}`,
      message: `${row.vaccine_name} for ${label} is due on ${dueDate}.`,
    });
  }

  const followUps = await pool.query(
    `SELECT
      hr.health_record_id AS source_id,
      hr.diagnosis,
      hr.follow_up_date AS due_date,
      a.animal_id,
      a.tag_number,
      a.name AS animal_name
    FROM health_record hr
    JOIN animal a ON a.animal_id = hr.animal_id
    WHERE a.farm_id = $1
      AND a.status = 'ACTIVE'
      AND hr.follow_up_date IS NOT NULL
      AND hr.follow_up_date BETWEEN
        ($2::date - INTERVAL '30 days') AND
        ($2::date + INTERVAL '7 days')`,
    [farmId, asOf],
  );

  for (const row of followUps.rows) {
    const label = animalLabel(row);
    const dueDate = toDueDate(row.due_date);
    events.push({
      eventType: "HEALTH_FOLLOW_UP",
      eventKey: `HEALTH:${row.source_id}:${dueDate}`,
      dueDate,
      title: `Health follow-up: ${label}`,
      message: `${label} has a health follow-up on ${dueDate}${
        row.diagnosis ? ` for ${row.diagnosis}` : ""
      }.`,
    });
  }

  const calvings = await pool.query(
    `SELECT
      be.breeding_event_id AS source_id,
      be.expected_due_date AS due_date,
      a.animal_id,
      a.tag_number,
      a.name AS animal_name
    FROM breeding_event be
    JOIN animal a ON a.animal_id = be.animal_id
    WHERE a.farm_id = $1
      AND a.status = 'ACTIVE'
      AND be.expected_due_date IS NOT NULL
      AND be.expected_due_date BETWEEN
        ($2::date - INTERVAL '30 days') AND
        ($2::date + INTERVAL '14 days')`,
    [farmId, asOf],
  );

  for (const row of calvings.rows) {
    const label = animalLabel(row);
    const dueDate = toDueDate(row.due_date);
    events.push({
      eventType: "CALVING_DUE",
      eventKey: `CALVING:${row.source_id}:${dueDate}`,
      dueDate,
      title: `Expected calving: ${label}`,
      message: `${label} is expected to calve on ${dueDate}. Review the breeding record and prepare for calving.`,
    });
  }

  const schedules = await pool.query(
    `SELECT
      fs.schedule_id AS source_id,
      fs.feed_type,
      fs.quantity,
      fs.unit,
      fs.feeding_time,
      a.animal_id,
      a.tag_number,
      a.name AS animal_name
    FROM feeding_schedule fs
    LEFT JOIN animal a ON a.animal_id = fs.animal_id
    WHERE fs.farm_id = $1
      AND fs.is_active = TRUE
      AND fs.start_date <= $2::date
      AND (fs.end_date IS NULL OR fs.end_date >= $2::date)
      AND (
        fs.frequency = 'DAILY'
        OR (
          fs.frequency = 'WEEKLY'
          AND fs.day_of_week = EXTRACT(DOW FROM $2::date)::SMALLINT
        )
      )
      AND (a.animal_id IS NULL OR a.status = 'ACTIVE')`,
    [farmId, asOf],
  );

  for (const row of schedules.rows) {
    const label = row.animal_id ? animalLabel(row) : "the farm";
    const feedingTime = String(row.feeding_time).slice(0, 5);
    events.push({
      eventType: "FEEDING_SCHEDULE",
      eventKey: `FEEDING:${row.source_id}:${asOf}`,
      dueDate: asOf,
      title: `Feeding scheduled: ${label}`,
      message: `${row.feed_type} (${row.quantity} ${row.unit}) is scheduled for ${label} today at ${feedingTime}.`,
    });
  }

  return events;
}

async function getMilkDropEvents(farmId, asOf) {
  const window = getYieldDropWindow(asOf);
  const records = await pool.query(
    `SELECT
      a.animal_id,
      a.tag_number,
      a.name AS animal_name,
      m.record_date,
      SUM(m.quantity_litres) AS total_litres
    FROM animal a
    JOIN milk_record m ON m.animal_id = a.animal_id
    WHERE a.farm_id = $1
      AND a.status = 'ACTIVE'
      AND m.record_date BETWEEN $2::date AND $3::date
    GROUP BY
      a.animal_id,
      a.tag_number,
      a.name,
      m.record_date`,
    [farmId, window.startDate, window.endDate],
  );

  return detectYieldDrops(records.rows, asOf).map((alert) => ({
    eventType: "MILK_YIELD_DROP",
    eventKey: `MILK_DROP:${alert.animal_id}:${asOf}`,
    dueDate: asOf,
    title: `Milk yield drop: ${animalLabel(alert)}`,
    message: `${animalLabel(alert)} averaged ${alert.recent_average_litres} L recently, compared with ${alert.baseline_average_litres} L in the baseline period (${alert.drop_percent}% drop).`,
  }));
}

// Generate alerts during ordinary API use. The unique event key makes this safe
// to run from both the notifications page and the header's unread-count poll.
export async function syncInAppNotifications(user, asOf) {
  if (!user?.farm_id) return { created_count: 0 };

  const today = asOf || new Date().toISOString().slice(0, 10);
  const dueEvents = await getDueEvents(user.farm_id, today);
  const milkEvents = await getMilkDropEvents(user.farm_id, today);

  let createdCount = 0;
  for (const event of [...dueEvents, ...milkEvents]) {
    createdCount += await insertForActiveFarmUsers(user.farm_id, event);
  }

  return { created_count: createdCount };
}

const NOTIFICATION_WRITE_METHODS = new Set(["POST", "PUT", "PATCH"]);
const NOTIFICATION_SOURCE_PREFIXES = [
  "/api/v1/vaccinations",
  "/api/v1/health",
  "/api/v1/breeding",
  "/api/v1/feed/schedules",
  "/api/v1/milk",
];

function isNotificationSourceWrite(req) {
  if (!NOTIFICATION_WRITE_METHODS.has(req.method)) return false;

  const path = String(req.originalUrl || "").split("?")[0];
  return NOTIFICATION_SOURCE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

// Run after successful writes so notification failures cannot invalidate a
// farm record that has already been saved. Notification reads remain a fallback.
export function createNotificationSyncMiddleware(
  syncNotifications = syncInAppNotifications,
) {
  return function notificationSyncMiddleware(req, res, next) {
    res.once("finish", () => {
      if (
        res.statusCode < 200 ||
        res.statusCode >= 300 ||
        !req.user?.farm_id ||
        !isNotificationSourceWrite(req)
      ) {
        return;
      }

      Promise.resolve(syncNotifications(req.user)).catch((error) => {
        console.error(
          "Notification synchronization failed after a successful farm write.",
          error,
        );
      });
    });

    next();
  };
}

export const syncNotificationsAfterFarmWrite =
  createNotificationSyncMiddleware();
