const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

// Prisma 7 requires an explicit driver adapter — connection URL
// now lives in process.env.DATABASE_URL (loaded via dotenv in server.js)
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

// Create a single Prisma instance and reuse it everywhere
const prisma = new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === "development" ? ["query", "error"] : ["error"],
});

module.exports = prisma;