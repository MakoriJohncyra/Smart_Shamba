import test from "node:test";
import assert from "node:assert/strict";

import { pool } from "../src/config/db.js";
import {
  createSale,
  updateSale,
  deleteSale,
} from "../src/controllers/sales.controller.js";
import {
  updateFinancialTransaction,
} from "../src/controllers/finance.controller.js";
import {
  createFeedRecord,
  updateFeedRecord,
  deleteFeedRecord,
} from "../src/controllers/feed.controller.js";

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

function createClient(t, handler) {
  const client = {
    query: t.mock.fn(handler),
    release: t.mock.fn(),
  };
  t.mock.method(pool, "connect", async () => client);
  return client;
}

const user = { user_id: 4, role: "FARM_OWNER", farm_id: 7 };

const saleInput = {
  product_description: "Fresh milk",
  quantity: 100,
  unit: "LITRES",
  unit_price: 70,
  buyer_name: "Demo Dairy Customer",
  sale_date: "2026-12-20",
};

test("sale creation inserts linked income and sale in one committed transaction", async (t) => {
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("FROM farm")) return { rows: [{ farm_id: 7 }] };
    return { rows: [] }; // Audit insert result is not used.
  });

  const calls = [];
  const client = createClient(t, async (sql, params) => {
    calls.push({ sql, params });
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return {};
    if (sql.includes("INSERT INTO financial_transaction")) {
      return { rows: [{ transaction_id: 90 }] };
    }
    if (sql.includes("INSERT INTO sale")) {
      return {
        rows: [{ sale_id: 12, transaction_id: params[1], total_amount: 7000 }],
      };
    }
    throw new Error(`Unexpected query: ${sql}`);
  });

  const res = createResponse();
  await createSale({ user, body: saleInput, ip: "127.0.0.1" }, res, assert.fail);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.sale.transaction_id, 90);
  assert.equal(calls[0].sql, "BEGIN");
  assert.match(calls[1].sql, /INSERT INTO financial_transaction/);
  assert.deepEqual(calls[1].params.slice(0, 3), [7, 7000, "2026-12-20"]);
  assert.match(calls[2].sql, /INSERT INTO sale/);
  assert.equal(calls[2].params[1], 90);
  assert.equal(calls.at(-1).sql, "COMMIT");
  assert.equal(client.release.mock.callCount(), 1);
});

test("sale creation rolls back income when sale insertion fails", async (t) => {
  t.mock.method(pool, "query", async () => ({ rows: [{ farm_id: 7 }] }));
  const calls = [];
  createClient(t, async (sql) => {
    calls.push(sql);
    if (sql.includes("INSERT INTO financial_transaction")) {
      return { rows: [{ transaction_id: 90 }] };
    }
    if (sql.includes("INSERT INTO sale")) throw new Error("sale insert failed");
    return {};
  });

  const res = createResponse();
  let forwarded;
  await createSale(
    { user, body: saleInput, ip: "127.0.0.1" },
    res,
    (error) => { forwarded = error; },
  );

  assert.equal(forwarded.message, "sale insert failed");
  assert.ok(calls.includes("ROLLBACK"));
  assert.ok(!calls.includes("COMMIT"));
  assert.equal(res.statusCode, null);
});

test("sale update synchronizes the linked income amount and date", async (t) => {
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("FROM sale")) {
      return {
        rows: [{
          sale_id: 12,
          farm_id: 7,
          transaction_id: 90,
          animal_id: null,
          product_description: "Fresh milk",
          quantity: 100,
          unit: "LITRES",
          unit_price: 70,
          buyer_name: "Buyer",
          sale_date: "2026-12-20",
        }],
      };
    }
    return { rows: [] };
  });

  const calls = [];
  createClient(t, async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("UPDATE sale")) {
      return { rows: [{ sale_id: 12, transaction_id: 90, total_amount: 8000 }] };
    }
    return { rows: [] };
  });

  const res = createResponse();
  await updateSale(
    {
      user,
      params: { id: "12" },
      body: { unit_price: 80, sale_date: "2026-12-21" },
      ip: "127.0.0.1",
    },
    res,
    assert.fail,
  );

  const incomeUpdate = calls.find((call) =>
    call.sql.includes("UPDATE financial_transaction"));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(incomeUpdate.params.slice(0, 2), [8000, "2026-12-21"]);
  assert.equal(incomeUpdate.params[3], 90);
  assert.equal(calls.at(-1).sql, "COMMIT");
});

test("sale deletion removes linked income in the same transaction", async (t) => {
  t.mock.method(pool, "query", async () => ({ rows: [] }));
  const calls = [];
  createClient(t, async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("DELETE FROM sale")) {
      return {
        rows: [{
          sale_id: 12,
          farm_id: 7,
          transaction_id: 90,
          product_description: "Fresh milk",
          quantity: 100,
          total_amount: 7000,
        }],
      };
    }
    return { rows: [] };
  });

  const res = createResponse();
  await deleteSale(
    { user, params: { id: "12" }, ip: "127.0.0.1" },
    res,
    assert.fail,
  );

  assert.equal(res.statusCode, 200);
  const incomeDelete = calls.find((call) =>
    call.sql.includes("DELETE FROM financial_transaction"));
  assert.deepEqual(incomeDelete.params, [90]);
  assert.equal(calls.at(-1).sql, "COMMIT");
});

test("Finance rejects independent editing of sale-linked income", async (t) => {
  let queryCount = 0;
  t.mock.method(pool, "query", async (sql) => {
    queryCount += 1;
    if (sql.includes("FROM financial_transaction")) {
      return { rows: [{ transaction_id: 90, farm_id: 7 }] };
    }
    if (sql.includes("FROM sale")) return { rows: [{ sale_id: 12 }] };
    throw new Error(`Unexpected query: ${sql}`);
  });

  const res = createResponse();
  await updateFinancialTransaction(
    { user, params: { id: "90" }, body: { amount: 1 } },
    res,
    assert.fail,
  );

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /Sales page/);
  assert.equal(queryCount, 2);
});


const feedInput = {
  animal_id: null,
  feed_type: "Dairy meal",
  quantity: 20,
  unit: "kg",
  cost: 1200,
};

const existingFeed = {
  feed_record_id: 31,
  farm_id: 7,
  animal_id: null,
  transaction_id: 91,
  feed_type: "Dairy meal",
  quantity: 20,
  unit: "kg",
  cost: 1200,
  recorded_at: "2026-12-23T09:00:00Z",
};

test("feed creation inserts its linked expense in one committed transaction", async (t) => {
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("FROM farm")) return { rows: [{ farm_id: 7 }] };
    return { rows: [] };
  });
  const calls = [];
  const client = createClient(t, async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("INSERT INTO financial_transaction")) {
      return { rows: [{ transaction_id: 91 }] };
    }
    if (sql.includes("INSERT INTO feed_record")) {
      return { rows: [{ feed_record_id: 31, transaction_id: params[7] }] };
    }
    return {};
  });

  const res = createResponse();
  await createFeedRecord({ user, body: feedInput, ip: "127.0.0.1" }, res, assert.fail);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.data.transaction_id, 91);
  assert.match(calls[1].sql, /INSERT INTO financial_transaction/);
  assert.deepEqual(calls[1].params.slice(0, 2), [7, 1200]);
  assert.match(calls[2].sql, /INSERT INTO feed_record/);
  assert.equal(calls[2].params[7], 91);
  assert.equal(calls.at(-1).sql, "COMMIT");
  assert.equal(client.release.mock.callCount(), 1);
});

test("feed creation rolls back its expense when feed insertion fails", async (t) => {
  t.mock.method(pool, "query", async () => ({ rows: [{ farm_id: 7 }] }));
  const calls = [];
  createClient(t, async (sql) => {
    calls.push(sql);
    if (sql.includes("INSERT INTO financial_transaction")) {
      return { rows: [{ transaction_id: 91 }] };
    }
    if (sql.includes("INSERT INTO feed_record")) throw new Error("feed insert failed");
    return {};
  });

  const res = createResponse();
  let forwarded;
  await createFeedRecord(
    { user, body: feedInput, ip: "127.0.0.1" },
    res,
    (error) => { forwarded = error; },
  );

  assert.equal(forwarded.message, "feed insert failed");
  assert.ok(calls.includes("ROLLBACK"));
  assert.ok(!calls.includes("COMMIT"));
  assert.equal(res.statusCode, null);
});

test("feed update synchronizes its linked expense amount", async (t) => {
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("SELECT * FROM feed_record")) {
      return { rows: [existingFeed] };
    }
    return { rows: [] };
  });
  const calls = [];
  createClient(t, async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("UPDATE feed_record")) {
      return { rows: [{ ...existingFeed, cost: 1500 }] };
    }
    return { rows: [] };
  });

  const res = createResponse();
  await updateFeedRecord(
    { user, params: { id: "31" }, body: { cost: 1500 }, ip: "127.0.0.1" },
    res,
    assert.fail,
  );

  const expenseUpdate = calls.find((call) =>
    call.sql.includes("UPDATE financial_transaction"));
  assert.equal(res.statusCode, 200);
  assert.equal(expenseUpdate.params[0], 1500);
  assert.equal(expenseUpdate.params[2], 91);
  assert.equal(calls.at(-1).sql, "COMMIT");
});

test("removing a feed cost unlinks and deletes its expense", async (t) => {
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("SELECT * FROM feed_record")) {
      return { rows: [existingFeed] };
    }
    return { rows: [] };
  });
  const calls = [];
  createClient(t, async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("UPDATE feed_record")) {
      return { rows: [{ ...existingFeed, cost: null, transaction_id: null }] };
    }
    return { rows: [] };
  });

  const res = createResponse();
  await updateFeedRecord(
    { user, params: { id: "31" }, body: { cost: null }, ip: "127.0.0.1" },
    res,
    assert.fail,
  );

  const feedUpdate = calls.find((call) => call.sql.includes("UPDATE feed_record"));
  const expenseDelete = calls.find((call) =>
    call.sql.includes("DELETE FROM financial_transaction"));
  assert.equal(res.statusCode, 200);
  assert.equal(feedUpdate.params[5], null);
  assert.deepEqual(expenseDelete.params, [91]);
  assert.ok(calls.indexOf(feedUpdate) < calls.indexOf(expenseDelete));
  assert.equal(calls.at(-1).sql, "COMMIT");
});

test("feed deletion removes its linked expense in the same transaction", async (t) => {
  t.mock.method(pool, "query", async () => ({ rows: [] }));
  const calls = [];
  createClient(t, async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("DELETE FROM feed_record")) return { rows: [existingFeed] };
    return { rows: [] };
  });

  const res = createResponse();
  await deleteFeedRecord(
    { user, params: { id: "31" }, ip: "127.0.0.1" },
    res,
    assert.fail,
  );

  const expenseDelete = calls.find((call) =>
    call.sql.includes("DELETE FROM financial_transaction"));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(expenseDelete.params, [91]);
  assert.equal(calls.at(-1).sql, "COMMIT");
});

test("Finance rejects independent editing of feed-linked expenses", async (t) => {
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("FROM financial_transaction")) {
      return { rows: [{ transaction_id: 91, farm_id: 7 }] };
    }
    if (sql.includes("FROM sale")) return { rows: [] };
    if (sql.includes("FROM feed_record")) return { rows: [{ feed_record_id: 31 }] };
    throw new Error(`Unexpected query: ${sql}`);
  });

  const res = createResponse();
  await updateFinancialTransaction(
    { user, params: { id: "91" }, body: { amount: 1 } },
    res,
    assert.fail,
  );

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /Feed page/);
});
