import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DEFAULTS, readSettings, SETTINGS_VERSION } from "../src/settings.ts";

const file = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8"));

test("settings.ts follows appmeta/settings.json", () => {
  assert.equal(file.version, SETTINGS_VERSION);
  assert.equal(file.fields.sound.default, DEFAULTS.sound);
  assert.deepEqual(Object.keys(file.fields), ["sound"]);
});

test("stored settings are read field by field, with the defaults for anything else", () => {
  assert.deepEqual(readSettings({ sound: false }), { sound: false });
  assert.deepEqual(readSettings({ sound: "no" }), DEFAULTS);
  assert.deepEqual(readSettings(undefined), DEFAULTS);
});
