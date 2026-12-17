import { runVerification } from "./verify.js";

const count = Number(process.argv[2] ?? "5");
runVerification(Number.isFinite(count) && count > 0 ? count : 5).catch(
  (err) => {
    console.error("[verify-pow] FATAL:", err);
    process.exit(1);
  },
);
