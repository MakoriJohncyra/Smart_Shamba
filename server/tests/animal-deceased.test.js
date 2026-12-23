import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { pool } from "../src/config/db.js";
import {
  markAnimalDeceased,
  updateAnimal,
} from "../src/controllers/animal.controller.js";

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

function createRequest(body = {}) {
  return {
    params: { id: "13" },
    body,
    user: { user_id: 5, role: "FARM_OWNER", farm_id: 7 },
    ip: "127.0.0.1",
  };
}

function mockQueries(t, implementation) {
  const query = mock.method(pool, "query", implementation);
  t.after(() => mock.restoreAll());
  return query;
}

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

test("marking an animal deceased preserves the record and stores death details", async (t) => {
  const queries = [];
  mockQueries(t, async (sql, values) => {
    queries.push({ sql, values });

    if (sql.includes("SELECT animal_id, farm_id")) {
      return {
        rows: [{
          animal_id: 13,
          farm_id: 7,
          tag_number: "A-013",
          name: "Nora",
          status: "ACTIVE",
          date_of_birth: new Date(2020, 0, 1),
        }],
      };
    }
    if (sql.includes("UPDATE animal")) {
      return {
        rows: [{
          animal_id: 13,
          farm_id: 7,
          tag_number: "A-013",
          name: "Nora",
          status: "DECEASED",
          death_date: "2020-01-15",
          cause_of_death: "Illness",
          death_notes: "Veterinary observations attached.",
        }],
      };
    }
    if (sql.includes("INSERT INTO audit_log")) return { rows: [] };
    throw new Error("Unexpected query");
  });

  const res = createResponse();
  await markAnimalDeceased(createRequest({
    death_date: "2020-01-15",
    cause_of_death: "  Illness  ",
    death_notes: "  Veterinary observations attached.  ",
  }), res, assert.fail);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.animal.status, "DECEASED");
  assert.match(res.body.message, /history has been preserved/);
  assert.equal(queries.length, 3);
  assert.match(queries[1].sql, /SET status = 'DECEASED'/);
  assert.doesNotMatch(queries[1].sql, /DELETE/i);
  assert.deepEqual(queries[1].values, [
    "2020-01-15",
    "Illness",
    "Veterinary observations attached.",
    "13",
  ]);
  assert.equal(queries[2].values[2], "ANIMAL_MARKED_DECEASED");
});

test("an existing death record can be corrected through the deceased workflow", async (t) => {
  const queries = [];
  mockQueries(t, async (sql, values) => {
    queries.push({ sql, values });

    if (sql.includes("SELECT animal_id, farm_id")) {
      return {
        rows: [{
          animal_id: 13,
          farm_id: 7,
          tag_number: "A-013",
          status: "DECEASED",
          date_of_birth: "2020-01-01",
        }],
      };
    }
    if (sql.includes("UPDATE animal")) {
      return {
        rows: [{
          animal_id: 13,
          farm_id: 7,
          tag_number: "A-013",
          status: "DECEASED",
          death_date: "2020-01-16",
          cause_of_death: "Complications",
          death_notes: null,
        }],
      };
    }
    if (sql.includes("INSERT INTO audit_log")) return { rows: [] };
    throw new Error("Unexpected query");
  });

  const res = createResponse();
  await markAnimalDeceased(createRequest({
    death_date: "2020-01-16",
    cause_of_death: "Complications",
    death_notes: "",
  }), res, assert.fail);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.message, "Death record updated successfully.");
  assert.deepEqual(queries[1].values, [
    "2020-01-16",
    "Complications",
    null,
    "13",
  ]);
  assert.equal(queries[2].values[2], "ANIMAL_DEATH_RECORD_UPDATED");
});

test("the deceased workflow requires a valid calendar date", async (t) => {
  const query = mockQueries(t, async () => ({ rows: [] }));

  for (const deathDate of [undefined, "2020-02-30", "15/01/2020"]) {
    const res = createResponse();
    await markAnimalDeceased(createRequest({ death_date: deathDate }), res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(
      res.body.message,
      "A valid death date is required in YYYY-MM-DD format.",
    );
  }

  assert.equal(query.mock.callCount(), 0);
});

test("the deceased workflow rejects a future death date before querying", async (t) => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const query = mockQueries(t, async () => ({ rows: [] }));
  const res = createResponse();

  await markAnimalDeceased(createRequest({
    death_date: formatLocalDate(tomorrow),
  }), res, assert.fail);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "Death date cannot be in the future.");
  assert.equal(query.mock.callCount(), 0);
});

test("the deceased workflow rejects a death date before the birth date", async (t) => {
  const query = mockQueries(t, async (sql) => {
    assert.match(sql, /SELECT animal_id, farm_id/);
    return {
      rows: [{
        animal_id: 13,
        farm_id: 7,
        status: "ACTIVE",
        date_of_birth: new Date(2024, 0, 10),
      }],
    };
  });
  const res = createResponse();

  await markAnimalDeceased(createRequest({ death_date: "2024-01-09" }), res, assert.fail);

  assert.equal(res.statusCode, 400);
  assert.equal(
    res.body.message,
    "Death date cannot be earlier than the animal's date of birth.",
  );
  assert.equal(query.mock.callCount(), 1);
});

test("the deceased workflow denies access to another farm's animal", async (t) => {
  const queries = [];
  mockQueries(t, async (sql, values) => {
    queries.push({ sql, values });
    return { rows: [] };
  });
  const res = createResponse();

  await markAnimalDeceased(createRequest({ death_date: "2020-01-15" }), res, assert.fail);

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Animal not found or access denied");
  assert.equal(queries.length, 1);
  assert.match(queries[0].sql, /\(\$2 = 'ADMINISTRATOR' OR farm_id = \$3\)/);
  assert.deepEqual(queries[0].values, ["13", "FARM_OWNER", 7]);
});

test("ordinary animal updates cannot directly assign DECEASED", async (t) => {
  const query = mockQueries(t, async () => ({ rows: [] }));
  const res = createResponse();

  await updateAnimal(createRequest({ status: "DECEASED" }), res, assert.fail);

  assert.equal(res.statusCode, 400);
  assert.equal(
    res.body.message,
    "Use the deceased workflow to record or update a death.",
  );
  assert.equal(query.mock.callCount(), 0);
});

test("ACTIVE and INACTIVE reactivation clear all death metadata", async (t) => {
  const queries = [];
  mockQueries(t, async (sql, values) => {
    queries.push({ sql, values });

    if (sql.includes("UPDATE animal")) {
      return {
        rows: [{
          animal_id: 13,
          farm_id: 7,
          tag_number: "A-013",
          status: values[0],
          death_date: null,
          cause_of_death: null,
          death_notes: null,
        }],
      };
    }
    if (sql.includes("INSERT INTO audit_log")) return { rows: [] };
    throw new Error("Unexpected query");
  });

  for (const status of ["ACTIVE", "INACTIVE"]) {
    const res = createResponse();
    await updateAnimal(createRequest({ status }), res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.animal.status, status);
    assert.equal(res.body.animal.death_date, null);
    assert.equal(res.body.animal.cause_of_death, null);
    assert.equal(res.body.animal.death_notes, null);
  }

  const updates = queries.filter(({ sql }) => sql.includes("UPDATE animal"));
  assert.equal(updates.length, 2);
  for (const [index, { sql, values }] of updates.entries()) {
    assert.match(sql, /death_date = NULL/);
    assert.match(sql, /cause_of_death = NULL/);
    assert.match(sql, /death_notes = NULL/);
    assert.deepEqual(values, [["ACTIVE", "INACTIVE"][index], "13", 7]);
  }
});
