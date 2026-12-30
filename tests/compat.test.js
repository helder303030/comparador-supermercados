import test from "node:test";
import assert from "node:assert/strict";

test("substitutos para telemóveis antigos", async () => {
  for (const [alvo, nome] of [[Object, "groupBy"], [Array.prototype, "toSorted"], [AbortSignal, "timeout"], [globalThis, "structuredClone"], [Array.prototype, "at"], [String.prototype, "at"]]) delete alvo[nome];
  await import("../app/compat.js");
  assert.deepEqual({ ...Object.groupBy([1, 2, 3], (x) => (x % 2 ? "i" : "p")) }, { i: [1, 3], p: [2] });
  const l = [3, 1, 2];
  assert.deepEqual([l.toSorted((a, b) => a - b), l], [[1, 2, 3], [3, 1, 2]]);
  assert.equal(l.at(-1) + "abc".at(0), "2a");
  const o = { a: [{ b: null }] };
  assert.deepEqual(structuredClone(o), o);
  assert.notEqual(structuredClone(o).a, o.a);
  assert.equal(AbortSignal.timeout(5).aborted, false);
  for (const k in l) assert.ok(/^\d$/.test(k), "não aparecem ao percorrer listas");
});
