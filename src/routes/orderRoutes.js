const express = require("express");
const orderRouter = express.Router();
const{checkOut , getAllOrders , getMyOrders , getOrderById , updateOrderStatus , cancelOrder} = require("../controllers/orderController");
const {protect , authorize} = require("../middleware/authMiddleware");
const {orderValidation} = require("../middleware/validationMiddleware");
const { checkoutLimiter } = require("../middleware/rateLimitMiddleware");

orderRouter.use(protect);

orderRouter.post("/checkout", authorize("CUSTOMER"), checkoutLimiter, orderValidation, checkOut);
orderRouter.get("/my-orders", authorize("CUSTOMER"), getMyOrders);
orderRouter.post("/:id/cancel", cancelOrder);

orderRouter.get("/" , authorize("ADMIN") , getAllOrders);
orderRouter.get("/:id", getOrderById);
orderRouter.put("/:id/status", authorize("WAREHOUSE_MANAGER", "ADMIN"), updateOrderStatus);

module.exports = orderRouter;                
