import { strict as assert } from "node:assert";
import { test } from "node:test";
import { decodeEdid, listsVcp } from "./identification";

test("cached EDID must include every advertised block with a valid checksum", () => {
  const bytes = Buffer.alloc(256);
  bytes.fill(255, 1, 7);
  bytes[126] = 1;
  bytes[127] = 5;
  bytes[128] = 2;
  bytes[255] = 254;
  assert.equal(decodeEdid(bytes).valid, true);
  assert.equal(decodeEdid(bytes.subarray(0, 128)).valid, false);
  bytes[200] = 1;
  assert.equal(decodeEdid(bytes).valid, false);
});

test("only top-level VCP codes count, not commands or feature values", () => {
  assert.equal(listsVcp("(cmds(C8) vcp(60(01 C8 11) C9 DF))", 0xc8), false);
  assert.equal(listsVcp("(vcp(60(01 0f 11) C8 C9))", 0xc8), true);
  assert.equal(listsVcp(null, 0xc8), null);
});
