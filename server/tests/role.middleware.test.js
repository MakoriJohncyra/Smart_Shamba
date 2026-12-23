import test from "node:test";
import assert from "node:assert/strict";
import { allowRoles } from "../src/middleware/role.middleware.js";
import {
  hasPermission,
  PERMISSIONS,
  ROLES,
} from "../../client/src/utils/permissions.js";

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

test("farm workers can record daily operations without managerial permissions", () => {
  const worker = { role: ROLES.FARM_WORKER };

  assert.equal(hasPermission(worker, PERMISSIONS.RECORD_MILK), true);
  assert.equal(hasPermission(worker, PERMISSIONS.RECORD_FEED), true);
  assert.equal(hasPermission(worker, PERMISSIONS.UPDATE_ANIMAL), false);
  assert.equal(hasPermission(worker, PERMISSIONS.VIEW_FINANCE), false);
  assert.equal(hasPermission(worker, PERMISSIONS.VIEW_SALES), false);
});

test("veterinary officers retain animal care without operational recording rights", () => {
  const veterinaryOfficer = { role: ROLES.VET_OFFICER };

  assert.equal(hasPermission(veterinaryOfficer, PERMISSIONS.MANAGE_ANIMAL_CARE), true);
  assert.equal(hasPermission(veterinaryOfficer, PERMISSIONS.RECORD_MILK), false);
  assert.equal(hasPermission(veterinaryOfficer, PERMISSIONS.RECORD_FEED), false);
  assert.equal(hasPermission(veterinaryOfficer, PERMISSIONS.VIEW_FINANCE), false);
});
