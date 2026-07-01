const cron = require("node-cron");
const prisma = require("../config/db");

const lowStockJob = () => {
  cron.schedule("0 * * * *", async () => {
    console.log("⏰ Running low stock check...");
    try {
      const threshold = parseInt(process.env.LOW_STOCK_THRESHOLD) || 10;

      const lowStockProducts = await prisma.product.findMany({
        where: {
          stock: { lte: threshold },
          isDeleted: false,
          isActive: true,
        },
        include: {
          seller: { select: { id: true, name: true } },
        },
      });

      for (const product of lowStockProducts) {
        await prisma.notification.create({
          data: {
            userId: product.seller.id,
            message: `⚠️ Low stock alert: "${product.name}" has only ${product.stock} units remaining.`,
          },
        });
      }

      if (lowStockProducts.length > 0) {
        console.log(`Low stock alerts created for ${lowStockProducts.length} products`);
      }
    } catch (error) {
      console.error("Low stock job error:", error.message);
    }
  });
};

module.exports = lowStockJob;
