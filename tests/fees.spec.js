import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { outstandingFees } from "../src/fees.js";
for (const c of JSON.parse(
  readFileSync(new URL("./contract/fees.json", import.meta.url), "utf8"),
))
  test(c.label, () => expect(outstandingFees(c.invoices)).toBe(c.expected));
