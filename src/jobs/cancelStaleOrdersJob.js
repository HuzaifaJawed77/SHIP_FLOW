const cron = require("node-cron");
const prisma = require("../config/db");

// Runs every day at midnight
// Cancels orders stuck in PENDING for more than 24 hours
const cancelStaleOrdersJob = () => {
  cron.schedule("0 0 * * *", async () => {
    console.log("⏰ Running stale order cancellation...");
    try {
      const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours ago

      const staleOrders = await prisma.order.findMany({
        where: {
          status: "PENDING",
          createdAt: { lt: cutoffTime },
        },
        include: { items: true },
      });

      for (const order of staleOrders) {
        await prisma.$transaction(async (tx) => {
          await tx.order.update({
            where: { id: order.id },
            data: { status: "CANCELLED" },
          });

          for (const item of order.items) {
            await tx.product.update({
              where: { id: item.productId },
              data: { stock: { increment: item.quantity } },
            });

            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                userId: order.userId,
                type: "INCREASE",
                quantity: item.quantity,
                reason: "Order auto-cancelled after 24 hours — stock restored",
              },
            });
          }

          await tx.notification.create({
            data: {
              userId: order.userId,
              message: `Your order #${order.id.slice(0, 8).toUpperCase()} was automatically cancelled due to no payment within 24 hours.`,
            },
          });
        });
      }

      console.log(`Auto-cancelled ${staleOrders.length} stale orders`);
    } catch (error) {
      console.error("Stale orders job error:", error.message);
    }
  });
};

module.exports = cancelStaleOrdersJob;
