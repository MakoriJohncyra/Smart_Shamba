import assert from "node:assert/strict";
import test from "node:test";
import { pool } from "../src/config/db.js";
import {
  calculateFeedCostPerLitre,
  calculateGrowthTargetProgress,
  detectYieldDrops,
  getNextFeedingDate,
  getYieldDropWindow,
} from "../src/services/decision-support.service.js";
import { getMilkYieldAlerts } from "../src/controllers/milk-alert.controller.js";
import { createGrowthTarget } from "../src/controllers/growth-target.controller.js";
import { updateFeedingSchedule } from "../src/controllers/feeding-schedule.controller.js";

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function mockQueries(t, implementation) {
  const originalQuery = pool.query;
  pool.query = implementation;
  t.after(() => {
    pool.query = originalQuery;
  });
}

function milkDay(animalId, date, litres) {
  return {
    animal_id: animalId,
    tag_number: `A-${animalId}`,
    animal_name: `Cow ${animalId}`,
    record_date: date,
    total_litres: litres,
  };
}

test("yield-drop rule compares three recent days with the preceding seven-day baseline", () => {
  const records = [];
  for (let day = 13; day <= 19; day += 1) {
    records.push(milkDay(1, `2026-12-${day}`, 20));
    records.push(milkDay(2, `2026-12-${day}`, 15));
  }
  for (let day = 20; day <= 22; day += 1) {
    records.push(milkDay(1, `2026-12-${day}`, 12));
    records.push(milkDay(2, `2026-12-${day}`, 15));
  }
  records.push(milkDay(3, "2026-12-22", 5));

  const alerts = detectYieldDrops(records, "2026-12-22");

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].animal_id, 1);
  assert.equal(alerts[0].baseline_average_litres, 20);
  assert.equal(alerts[0].recent_average_litres, 12);
  assert.equal(alerts[0].drop_percent, 40);
  assert.deepEqual(getYieldDropWindow("2026-12-22"), {
    startDate: "2026-12-13",
    recentStartDate: "2026-12-20",
    endDate: "2026-12-22",
  });
});

test("yield-drop rule includes the exact 20 percent threshold", () => {
  const records = [];
  for (let day = 13; day <= 19; day += 1) {
    records.push(milkDay(1, `2026-12-${day}`, 20));
  }
  for (let day = 20; day <= 22; day += 1) {
    records.push(milkDay(1, `2026-12-${day}`, 16));
  }
  assert.equal(detectYieldDrops(records, "2026-12-22").length, 1);
});

test("yield-drop rule requires enough recent and baseline recording days", () => {
  const records = [
    milkDay(1, "2026-12-19", 20),
    milkDay(1, "2026-12-20", 5),
    milkDay(1, "2026-12-21", 5),
    milkDay(1, "2026-12-22", 5),
  ];
  assert.deepEqual(detectYieldDrops(records, "2026-12-22"), []);
});

test("feed cost per litre uses total feed cost divided by milk produced", () => {
  assert.equal(calculateFeedCostPerLitre(1200, 300), 4);
  assert.equal(calculateFeedCostPerLitre(0, 300), 0);
  assert.equal(calculateFeedCostPerLitre(1200, 0), null);
  assert.equal(calculateFeedCostPerLitre(1200, null), null);
});

test("growth-target comparison reports progress, remaining weight and required gain", () => {
  const comparison = calculateGrowthTargetProgress(
    { starting_weight_kg: 100, target_weight_kg: 130, target_date: "2026-12-31" },
    115,
    "2026-12-22",
  );
  assert.equal(comparison.progress_percentage, 50);
  assert.equal(comparison.weight_gained_kg, 15);
  assert.equal(comparison.weight_remaining_kg, 15);
  assert.equal(comparison.days_remaining, 9);
  assert.equal(comparison.required_daily_gain_kg, 1.667);
  assert.equal(comparison.status, "IN_PROGRESS");
});

test("growth-target comparison identifies achieved and overdue targets", () => {
  const target = {
    starting_weight_kg: 100,
    target_weight_kg: 130,
    target_date: "2026-12-01",
  };
  assert.equal(
    calculateGrowthTargetProgress(target, 135, "2026-12-22").status,
    "ACHIEVED",
  );
  const overdue = calculateGrowthTargetProgress(target, 110, "2026-12-22");
  assert.equal(overdue.status, "OVERDUE");
  assert.equal(overdue.required_daily_gain_kg, null);
});

test("next feeding date handles daily time rollover and inactive schedules", () => {
  const schedule = {
    frequency: "DAILY",
    feeding_time: "06:30:00",
    start_date: "2026-12-01",
    end_date: null,
    is_active: true,
  };
  assert.equal(
    getNextFeedingDate(schedule, new Date("2026-12-22T05:30:00")),
    "2026-12-22",
  );
  assert.equal(
    getNextFeedingDate(schedule, new Date("2026-12-22T08:00:00")),
    "2026-12-23",
  );
  assert.equal(
    getNextFeedingDate(
      { ...schedule, is_active: false },
      new Date("2026-12-22T05:30:00"),
    ),
    null,
  );
});

test("next feeding date finds the selected weekday and respects the end date", () => {
  const weekly = {
    frequency: "WEEKLY",
    day_of_week: 5,
    feeding_time: "17:00:00",
    start_date: "2026-12-01",
    end_date: "2026-12-25",
    is_active: true,
  };
  assert.equal(
    getNextFeedingDate(weekly, new Date("2026-12-22T08:00:00")),
    "2026-12-25",
  );
  assert.equal(
    getNextFeedingDate(
      { ...weekly, end_date: "2026-12-24" },
      new Date("2026-12-22T08:00:00"),
    ),
    null,
  );
});

test("milk alert endpoint rejects invalid animal IDs before querying", async (t) => {
  let called = false;
  mockQueries(t, async () => {
    called = true;
    return { rows: [] };
  });
  const res = createResponse();
  await getMilkYieldAlerts(
    { user: { role: "FARM_OWNER", farm_id: 7 }, query: { animal_id: "bad" } },
    res,
    assert.fail,
  );
  assert.equal(res.statusCode, 400);
  assert.equal(called, false);
});

test("milk alert endpoint scopes its query to the authenticated farm", async (t) => {
  let captured;
  mockQueries(t, async (sql, params) => {
    captured = { sql, params };
    return { rows: [] };
  });
  const res = createResponse();
  await getMilkYieldAlerts(
    { user: { role: "FARM_OWNER", farm_id: 7 }, query: {} },
    res,
    assert.fail,
  );
  assert.equal(res.statusCode, 200);
  assert.match(captured.sql, /a\.farm_id = \$3/);
  const expectedWindow = getYieldDropWindow();
  assert.deepEqual(captured.params, [
    expectedWindow.startDate,
    expectedWindow.endDate,
    7,
  ]);
  assert.equal(res.body.count, 0);
});

test("growth-target creation rejects an animal outside the user's farm", async (t) => {
  mockQueries(t, async () => ({
    rows: [
      {
        animal_id: 12,
        farm_id: 8,
        status: "ACTIVE",
        starting_weight_kg: 100,
        starting_measured_on: "2026-12-01",
      },
    ],
  }));
  const res = createResponse();
  await createGrowthTarget(
    {
      user: { role: "FARM_OWNER", farm_id: 7, user_id: 1 },
      body: { animal_id: 12, target_weight_kg: 130, target_date: "2027-01-31" },
    },
    res,
    assert.fail,
  );
  assert.equal(res.statusCode, 403);
});

test("feeding-schedule update rejects records outside the user's farm", async (t) => {
  let queryCount = 0;
  mockQueries(t, async () => {
    queryCount += 1;
    return { rows: [{ schedule_id: 4, farm_id: 8 }] };
  });
  const res = createResponse();
  await updateFeedingSchedule(
    {
      params: { id: "4" },
      user: { role: "FARM_OWNER", farm_id: 7 },
      body: {},
    },
    res,
    assert.fail,
  );
  assert.equal(res.statusCode, 403);
  assert.equal(queryCount, 1);
});
