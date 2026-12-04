import test from "node:test";
import assert from "node:assert/strict";
import { centerCrop, clampCrop, validCrop } from "../src/features/image-vault/crop-model.ts";
test("center crop landscape and portrait", () => {
 assert.deepEqual(centerCrop(2400,1600), {left:560,top:0,units:320});
 assert.deepEqual(centerCrop(1200,2400), {left:0,top:450,units:300});
 assert.ok(validCrop(centerCrop(1001,801),1001,801));
});
test("crop bounds and integer validation", () => {
 assert.deepEqual(clampCrop({left:5000,top:-2,units:100},1000,1000),{left:600,top:0,units:100});
 assert.equal(validCrop({left:601,top:0,units:100},1000,1000),false);
 assert.equal(validCrop({left:0,top:0,units:1.5},1000,1000),false);
});
