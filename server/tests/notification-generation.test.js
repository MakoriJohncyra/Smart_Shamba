import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

import { pool, verifyRequiredSchema } from "../src/config/db.js";
import {
  createNotificationSyncMiddleware,
  syncInAppNotifications,
} from "../src/services/notification.service.js";
import { createNotification } from "../src/controllers/notification.controller.js";

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("notification sync does nothing for a user without a farm", async (t) => {
  const query = t.mock.method(pool, "query", async () => ({ rows: [] }));
  const result = await syncInAppNotifications(
    { user_id: 1, role: "ADMINISTRATOR", farm_id: null },
    "2026-12-23",
  );

  assert.deepEqual(result, { created_count: 0 });
  assert.equal(query.mock.callCount(), 0);
});

test("due vaccinations create deduplicated in-app alerts for active farm users", async (t) => {
  const inserts = [];
  let vaccinationQuery;
  t.mock.method(pool, "query", async (sql, params) => {
    if (sql.includes("FROM vaccination_record")) {
      vaccinationQuery = sql;
      return {
        rows: [{
          source_id: 8,
          vaccine_name: "FMD vaccine",
          due_date: new Date(2026, 11, 24),
          animal_id: 12,
          tag_number: "COW-012",
          animal_name: "Daisy",
        }],
      };
    }
    if (sql.includes("INSERT INTO notification")) {
      inserts.push({ sql, params });
      return { rows: [], rowCount: 2 };
    }
    return { rows: [], rowCount: 0 };
  });

  const result = await syncInAppNotifications(
    { user_id: 1, role: "FARM_OWNER", farm_id: 7 },
    "2026-12-23",
  );

  assert.equal(result.created_count, 2);
  assert.match(vaccinationQuery, /vr\.vaccination_record_id AS source_id/);
  assert.doesNotMatch(vaccinationQuery, /vr\.vaccination_id AS source_id/);
  assert.equal(inserts.length, 1);
  assert.match(inserts[0].sql, /ON CONFLICT \(user_id, event_key\) DO NOTHING/);
  assert.match(inserts[0].sql, /u\.farm_id = \$1/);
  assert.match(inserts[0].sql, /u\.is_active = TRUE/);
  assert.equal(inserts[0].params[0], 7);
  assert.equal(inserts[0].params[3], "VACCINATION_DUE");
  assert.equal(inserts[0].params[4], "2026-12-24");
  assert.equal(inserts[0].params[5], "VACCINATION:8:2026-12-24");
});

test("milk-yield alerts are persisted as in-app notifications", async (t) => {
  const records = [];
  for (let day = 13; day <= 23; day += 1) {
    records.push({
      animal_id: 12,
      tag_number: "COW-012",
      animal_name: "Daisy",
      record_date: `2026-12-${String(day).padStart(2, "0")}`,
      total_litres: day >= 21 ? 4 : 10,
    });
  }

  const inserts = [];
  t.mock.method(pool, "query", async (sql, params) => {
    if (sql.includes("FROM animal a") && sql.includes("JOIN milk_record")) {
      return { rows: records };
    }
    if (sql.includes("INSERT INTO notification")) {
      inserts.push({ sql, params });
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });

  const result = await syncInAppNotifications(
    { user_id: 1, role: "FARM_OWNER", farm_id: 7 },
    "2026-12-23",
  );

  assert.equal(result.created_count, 1);
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0].params[3], "MILK_YIELD_DROP");
  assert.equal(inserts[0].params[5], "MILK_DROP:12:2026-12-23");
  assert.match(inserts[0].params[2], /60% drop/);
});

test("manual notification creation requires a recipient", async (t) => {
  const query = t.mock.method(pool, "query", async () => ({ rows: [] }));
  const res = createResponse();

  await createNotification(
    {
      user: { user_id: 1, role: "FARM_OWNER", farm_id: 7 },
      body: { title: "Farm notice", message: "Check the herd." },
    },
    res,
    assert.fail,
  );

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /recipient/);
  assert.equal(query.mock.callCount(), 0);
});


test("successful farm source writes trigger notification synchronization", async () => {
  const calls = [];
  const middleware = createNotificationSyncMiddleware(async (user) => {
    calls.push(user);
    return { created_count: 0 };
  });
  const req = {
    method: "POST",
    originalUrl: "/api/v1/vaccinations",
    user: { user_id: 1, farm_id: 7 },
  };
  const res = new EventEmitter();
  res.statusCode = 201;
  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });
  res.emit("finish");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(nextCalled, true);
  assert.deepEqual(calls, [req.user]);
});

test("reads and unsuccessful writes do not trigger notification synchronization", async () => {
  const calls = [];
  const middleware = createNotificationSyncMiddleware(async (user) => {
    calls.push(user);
  });

  for (const [method, statusCode] of [["GET", 200], ["POST", 400]]) {
    const req = {
      method,
      originalUrl: "/api/v1/health",
      user: { user_id: 1, farm_id: 7 },
    };
    const res = new EventEmitter();
    res.statusCode = statusCode;
    middleware(req, res, () => {});
    res.emit("finish");
  }

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 0);
});

test("schema verification identifies missing workflow columns", async (t) => {
  const query = t.mock.method(pool, "query", async () => ({
    rows: [{ table_name: "sale", column_name: "transaction_id" }],
  }));

  await assert.rejects(verifyRequiredSchema(), (error) => {
    assert.equal(error.code, "SMART_SHAMBA_SCHEMA_OUTDATED");
    assert.match(error.message, /vaccination_record\.next_due_date/);
    assert.match(error.message, /notification\.event_key/);
    assert.doesNotMatch(error.message, /sale\.transaction_id/);
    return true;
  });
  assert.match(query.mock.calls[0].arguments[0], /information_schema\.columns/);
});

test("schema verification accepts all required workflow columns", async (t) => {
  const required = {
    animal: ["death_date", "cause_of_death", "death_notes"],
    vaccination_record: [
      "vaccination_record_id",
      "vaccination_date",
      "next_due_date",
      "administered_by",
      "batch_number",
      "notes",
    ],
    sale: ["transaction_id"],
    feed_record: ["transaction_id"],
    notification: ["event_type", "due_date", "event_key"],
  };
  t.mock.method(pool, "query", async () => ({
    rows: Object.entries(required).flatMap(([table_name, columns]) =>
      columns.map((column_name) => ({ table_name, column_name }))
    ),
  }));

  assert.deepEqual(await verifyRequiredSchema(), { verified: true });
});
