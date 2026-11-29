import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { REQUEST_ID_PATTERN } from "../src/lib/request-id.ts";

test("review and proof accept IDs issued by the create endpoint", () => {
  const id = randomUUID();
  assert.ok(REQUEST_ID_PATTERN.test(id));
  assert.equal(REQUEST_ID_PATTERN.test(id.replace("-", "-abcd-")), false);
});
