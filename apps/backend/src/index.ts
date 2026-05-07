import "dotenv/config";
import { buildApp } from "./app";
import { env } from "./config/env";
import { stripePayoutReportQueue } from "./jobs/queues";

// Start background job workers
import "./jobs/workers";

async function registerRepeatableJobs() {
  // Weekly payout report — every Monday at 09:00 UTC
  await stripePayoutReportQueue.add(
    "weekly-payout-report",
    {},
    {
      repeat: { pattern: "0 9 * * 1" },
      jobId: "weekly-payout-report",
    }
  );
}

async function main() {
  const app = await buildApp();

  await registerRepeatableJobs();

  try {
    await app.listen({ port: env.PORT, host: "0.0.0.0" });
    console.log(`Backend running on port ${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
