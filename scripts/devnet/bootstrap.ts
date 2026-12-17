import { runSetup } from "./setup.js";

runSetup().catch((err) => {
  console.error("[bootstrap] FATAL:", err);
  process.exit(1);
});
