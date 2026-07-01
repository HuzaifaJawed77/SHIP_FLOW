const express = require("express");
const paymentRouter = express.Router();
const { confirmPayment, failPayment, getPaymentStatus } = require("../controllers/paymentController");
const { protect } = require("../middleware/authMiddleware");

paymentRouter.use(protect);

paymentRouter.get("/:orderId", getPaymentStatus);
paymentRouter.post("/:orderId/confirm", confirmPayment);
paymentRouter.post("/:orderId/fail", failPayment);

module.exports = paymentRouter;
