import "dotenv/config";
import { createDatabase } from "../src/server/db";
import { seedDemoData } from "./demo-data";

const database = createDatabase();
try {
  await seedDemoData(database);
  console.log("Demo sections and publications are available.");
} finally {
  await database.$disconnect();
}
