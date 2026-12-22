import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { pool } from "../src/config/db.js";
import cloudinary from "../src/config/cloudinary.config.js";
import { uploadAnimalImageController } from "../src/controllers/animal-image.controller.js";

const ENV_KEYS = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
];

function setCloudinaryCredentials() {
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "test-secret";
}

function clearCloudinaryCredentials() {
  ENV_KEYS.forEach((key) => delete process.env[key]);
}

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

function createRequest() {
  return {
    params: { id: "13" },
    user: { user_id: 5, role: "FARM_OWNER", farm_id: 7 },
    file: {
      buffer: Buffer.from("test-image"),
      mimetype: "image/jpeg",
    },
    ip: "127.0.0.1",
  };
}

test("animal image upload reports missing Cloudinary configuration", async (t) => {
  clearCloudinaryCredentials();
  t.after(() => mock.restoreAll());

  mock.method(pool, "query", async () => ({
    rows: [{ animal_id: 13, farm_id: 7, image_public_id: null }],
  }));
  const upload = mock.method(cloudinary.uploader, "upload");
  const req = createRequest();
  const res = createResponse();

  await uploadAnimalImageController(req, res, (error) => {
    throw error;
  });

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.success, false);
  assert.match(res.body.message, /not configured/);
  assert.equal(upload.mock.callCount(), 0);
});

test("animal image upload denies animals outside the user's farm before uploading", async (t) => {
  setCloudinaryCredentials();
  t.after(() => mock.restoreAll());

  const queries = [];
  mock.method(pool, "query", async (query, values) => {
    queries.push({ query, values });
    return { rows: [] };
  });
  const upload = mock.method(cloudinary.uploader, "upload");
  const req = createRequest();
  const res = createResponse();

  await uploadAnimalImageController(req, res, (error) => {
    throw error;
  });

  assert.equal(res.statusCode, 404);
  assert.equal(queries.length, 1);
  assert.match(queries[0].query, /AND farm_id = \$2/);
  assert.deepEqual(queries[0].values, ["13", 7]);
  assert.equal(upload.mock.callCount(), 0);
});

test("animal image upload saves Cloudinary data and removes the previous image", async (t) => {
  setCloudinaryCredentials();
  t.after(() => mock.restoreAll());

  const queries = [];
  mock.method(pool, "query", async (query, values) => {
    queries.push({ query, values });
    if (query.includes("SELECT animal_id")) {
      return {
        rows: [
          {
            animal_id: 13,
            farm_id: 7,
            image_public_id: "smart-shamba/animals/old-photo",
          },
        ],
      };
    }
    return { rows: [] };
  });

  mock.method(cloudinary.uploader, "upload", async () => ({
    secure_url: "https://res.cloudinary.com/test/image/upload/new-photo.jpg",
    public_id: "smart-shamba/animals/new-photo",
  }));
  const destroy = mock.method(cloudinary.uploader, "destroy", async () => ({
    result: "ok",
  }));

  const req = createRequest();
  const res = createResponse();
  await uploadAnimalImageController(req, res, (error) => {
    throw error;
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(
    res.body.data.image_url,
    "https://res.cloudinary.com/test/image/upload/new-photo.jpg",
  );
  assert.equal(res.body.data.image_public_id, "smart-shamba/animals/new-photo");
  assert.equal(destroy.mock.callCount(), 1);
  assert.equal(
    destroy.mock.calls[0].arguments[0],
    "smart-shamba/animals/old-photo",
  );
  assert.equal(queries.length, 3);
  assert.match(queries[1].query, /SET image_url = \$1/);
  assert.match(queries[2].query, /INSERT INTO audit_log/);
  assert.ok(queries[2].values.includes("ANIMAL_IMAGE_UPLOADED"));
});
