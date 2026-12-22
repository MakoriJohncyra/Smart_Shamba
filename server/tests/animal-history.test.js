import assert from "node:assert/strict";
import test from "node:test";
import { pool } from "../src/config/db.js";
import { getAnimalHistory } from "../src/controllers/animal.controller.js";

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

test("animal history rejects an invalid animal ID before querying", async (t) => {
  let queryCalled = false;
  mockQueries(t, async () => {
    queryCalled = true;
    return { rows: [] };
  });

  const req = {
    params: { id: "not-a-number" },
    user: { role: "FARM_OWNER", farm_id: 7 },
  };
  const res = createResponse();

  await getAnimalHistory(req, res, assert.fail);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "Invalid animal ID");
  assert.equal(queryCalled, false);
});

test("animal history denies access to an animal outside the owner's farm", async (t) => {
  let capturedParams;
  mockQueries(t, async (sql, params) => {
    assert.match(sql, /FROM animal a/);
    capturedParams = params;
    return { rows: [] };
  });

  const req = {
    params: { id: "12" },
    user: { role: "FARM_OWNER", farm_id: 7 },
  };
  const res = createResponse();

  await getAnimalHistory(req, res, assert.fail);

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Animal not found or access denied");
  assert.deepEqual(capturedParams, ["12", "FARM_OWNER", 7]);
});

test("animal history returns all linked record groups after access is confirmed", async (t) => {
  const queries = [];
  mockQueries(t, async (sql) => {
    queries.push(sql);

    if (sql.includes("FROM animal a")) {
      return {
        rows: [{ animal_id: 12, farm_id: 7, tag_number: "A-012" }],
      };
    }

    return { rows: [] };
  });

  const req = {
    params: { id: "12" },
    user: { role: "VET_OFFICER", farm_id: 7 },
  };
  const res = createResponse();

  await getAnimalHistory(req, res, assert.fail);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.animal.tag_number, "A-012");
  assert.deepEqual(Object.keys(res.body.history), [
    "milk",
    "feeding",
    "breeding",
    "health",
    "vaccinations",
    "growth",
    "sales",
    "offspring",
  ]);
  assert.equal(queries.length, 9);
});
