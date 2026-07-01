const express = require("express");
const inventoryRouter = express.Router();
const { adjustStock, getLowStockProducts, getStockMovements } = require("../controllers/inventoryController");
const { protect, authorize } = require("../middleware/authMiddleware");

inventoryRouter.use(protect);

inventoryRouter.get("/low-stock", authorize("WAREHOUSE_MANAGER", "ADMIN", "SELLER"), getLowStockProducts);
inventoryRouter.put("/:productId/adjust", authorize("WAREHOUSE_MANAGER", "ADMIN"), adjustStock);
inventoryRouter.get("/:productId/movements", authorize("WAREHOUSE_MANAGER", "ADMIN", "SELLER"), getStockMovements);

module.exports = inventoryRouter;
