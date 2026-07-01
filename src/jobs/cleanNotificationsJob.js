const cron = require("node-cron");
const prisma = require("../config/db");

// Runs every Sunday at 2am
// Deletes read notifications older than 30 days to keep DB clean
const cleanNotificationsJob = () => {
  cron.schedule("0 2 * * 0", async () => {
    console.log("⏰ Running notification cleanup...");
    try {
      const cutoffDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago

      const deleted = await prisma.notification.deleteMany({
        where: {
          isRead: true,
          createdAt: { lt: cutoffDate },
        },
      });

      console.log(`Cleaned up ${deleted.count} old notifications`);
    } catch (error) {
      console.error("Notification cleanup error:", error.message);
    }
  });
};

module.exports = cleanNotificationsJob;
