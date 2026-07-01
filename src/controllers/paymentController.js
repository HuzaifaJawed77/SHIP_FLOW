const prisma = require("../config/db");
const { successResponse, errorResponse } = require("../utils/apiUtils");
const { createAuditLog } = require("../utils/auditUtils");

// POST /api/v1/payments/:orderId/confirm
// Simulated payment — in real world this would be Stripe webhook

const confirmPayment = async (req, res, next) => {
  try {
    const { orderId } = req.params;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true },
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    // Only order owner can confirm payment
    if (order.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    if (order.payment?.status === "COMPLETED") {
      return res.status(400).json({ success: false, message: "Payment already completed" });
    }

    if (order.status === "CANCELLED") {
      return res.status(400).json({ success: false, message: "Cannot pay for a cancelled order" });
    }

    // Update payment and order status in one transaction
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { orderId },
        data: { status: "COMPLETED" },
      });

      await tx.order.update({
        where: { id: orderId },
        data: { status: "CONFIRMED" },
      });

      await tx.notification.create({
        data: {
          userId: order.userId,
          message: `Payment confirmed for order #${orderId.slice(0, 8).toUpperCase()}. Your order is now being processed.`,
        },
      });
    });

    await createAuditLog({
      userId: req.user.id,
      action: "PAYMENT_CONFIRMED",
      entityType: "PAYMENT",
      entityId: orderId,
      newValue: { status: "COMPLETED" },
      ipAddress: req.ip,
    });

    successResponse(res, 200, "Payment confirmed. Order is now confirmed.");
  } catch (error) {
    next(error);
  }
};

const failPayment = async (req, res, next) => {
  try {
    const { orderId } = req.params;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true, items: true },
    });

    if (!order) {
      return errorResponse(res, 404, "Order not found");
    }

    if (order.userId !== req.user.id) {
      return errorResponse(res, 403, "Not authorized");
    }

    // Update payment to failed, cancel order, restore stock
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { orderId },
        data: { status: "FAILED" },
      });

      await tx.order.update({
        where: { id: orderId },
        data: { status: "CANCELLED" },
      });

      // Restore stock for every item
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            userId: req.user.id,
            type: "INCREASE",
            quantity: item.quantity,
            reason: "Payment failed — stock restored",
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: order.userId,
          message: `Payment failed for order #${orderId.slice(0, 8).toUpperCase()}. Stock has been restored.`,
        },
      });
    });

    successResponse(res,200,"Payment marked as failed. Order cancelled and stock restored.");
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/payments/:orderId
const getPaymentStatus = async (req, res, next) => {
  try {
    const payment = await prisma.payment.findUnique({
      where: { orderId: req.params.orderId },
    });

    if (!payment) {
      return errorResponse(res, 404, "Payment not found ");
    }

    successResponse(res, 200, "Payment fetched", payment);
  } catch (error) {
    next(error);
  }
};

module.exports = { confirmPayment, failPayment, getPaymentStatus };
