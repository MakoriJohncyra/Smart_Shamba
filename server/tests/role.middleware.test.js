import test from "node:test";
import assert from "node:assert/strict";
import { allowRoles } from "../src/middleware/role.middleware.js";

function invoke(middleware, req) {
  let status = null;
  let body = null;
  let nextCalled = false;

  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  middleware(req, res, () => {
    nextCalled = true;
  });

  return { status, body, nextCalled };
}

test("returns 401 when no authenticated user exists", () => {
  const result = invoke(
    allowRoles("ADMINISTRATOR"),
    {},
  );

  assert.equal(result.status, 401);
  assert.equal(result.nextCalled, false);
});

test("allows a user with an allowed role", () => {
  const result = invoke(
    allowRoles("ADMINISTRATOR", "FARM_OWNER"),
    { user: { role: "FARM_OWNER" } },
  );

  assert.equal(result.status, null);
  assert.equal(result.nextCalled, true);
});

test("returns 403 for a disallowed role", () => {
  const result = invoke(
    allowRoles("ADMINISTRATOR", "FARM_OWNER"),
    { user: { role: "FARM_WORKER" } },
  );

  assert.equal(result.status, 403);
  assert.equal(result.nextCalled, false);
});