const prisma = require("../config/db");
const redis = require("../config/redis");
const {successResponse,errorResponse,getPagination,} = require("../utils/apiUtils");
const { acquireLock, releaseLock } = require("../utils/lockUtils");
const { createAuditLog } = require("../utils/auditUtils");
const {sendOrderConfirmationEmail, sendShippingUpdateEmail} = require("../utils/emailUtils");

// POST /api/v1/orders/checkout
const checkOut = async (req, res, next) => {
  const userId = req.user.id;
  const { shippingAddress } = req.body;
  let acquiredLocks = [];

  try {
    const cart = await redis.hgetall(`cart:${userId}`);
    if (!cart || Object.keys(cart).length === 0)
      return errorResponse(res, 400, "Your cart is empty");

    const productIds = Object.keys(cart);
    for (const productId of productIds) {
      const locked = await acquireLock(`product:${productId}`, 15);
      if (!locked) {
        for (const lockedId of acquiredLocks) {
          await releaseLock(`product:${lockedId}`);
        }
        return errorResponse(
          res,
          409,
          "A product is being processed by another user. Please try again.",
        );
      }
      acquiredLocks.push(productId);
    }

    const order = await prisma.$transaction(async (tx) => {
    const products = await tx.$queryRaw`
  SELECT id, name, price, stock, version
  FROM "Product"
  WHERE id = ANY(${productIds}::text[])
  FOR UPDATE
`;
      let totalAmount = 0;
      const orderItemsData = [];
      for (const product of products) {
        const quantity = parseInt(cart[product.id]);

        if (product.stock < quantity) {
          throw new Error(
            `"${product.name}" is out of stock. Only ${product.stock} left.`,
          );
        }
        totalAmount += parseFloat(product.price) * quantity;
        orderItemsData.push({
          productId: product.id,
          quantity,
          price: product.price,
        });
      }

      for (const item of orderItemsData) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: { decrement: item.quantity },
            version: { increment: 1 },
          },
        });

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            userId,
            type: "DECREASE",
            quantity: item.quantity,
            reason: "Order placed",
          },
        });
      }

      const newOrder = await tx.order.create({
        data: {
          userId,
          totalAmount,
          shippingAddress,
          status: "PENDING",
          items: {
            create: orderItemsData,
          },
        },
        include: { items: true },
      });

      await tx.payment.create({
        data: {
          orderId: newOrder.id,
          amount: totalAmount,
          status: "PENDING",
        },
      });

      // Step 3f — Create notification
      await tx.notification.create({
        data: {
          userId,
          message: `Your order #${newOrder.id.slice(0, 8).toUpperCase()} has been placed successfully!`,
        },
      });

      return newOrder;
    });

    await redis.del(`cart:${userId}`);
    await sendOrderConfirmationEmail(
      req.user.email,
      req.user.name,
      order.id,
      order.totalAmount,
    );

    await createAuditLog({
      userId,
      action: "ORDER_CREATED",
      entityType: "ORDER",
      entityId: order.id,
      newValue: {
        totalAmount: order.totalAmount,
        itemCount: order.items.length,
      },
      ipAddress: req.ip,
    });

    successResponse(res, 201, "Order placed successfully", {
      orderId: order.id,
      totalAmount: order.totalAmount,
      status: order.status,
      itemCount: order.items.length,
    });
  } catch (error) {
    next(error);
  } finally {
    // ALWAYS release all Redis locks whether success or failure
    for (const productId of acquiredLocks) {
      await releaseLock(`product:${productId}`);
    }
  }
};

// GET /api/v1/orders/my-orders

const getMyOrders = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const { status } = req.query;

    const where = { userId: req.user.id };
    if (status) where.status = status;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          items: {
            include: {
              product: { select: { name: true, price: true } },
            },
          },
          payment: { select: { status: true, amount: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    successResponse(res, 200, "Orders fetched", {
      total,
      page,
      totalPages: Math.ceil(total / limit),
      orders,
    });
  } catch (error) {
    next(error);
  }
};

const getOrderById = async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: {
          include: {
            product: { select: { name: true, price: true } },
          },
        },
        payment: true,
        user: { select: { name: true, email: true } },
      },
    });

    if (!order) {
      return errorResponse(res, 404, "Order not found");
    }

    if (req.user.role === "CUSTOMER" && order.userId !== req.user.id) {
      return errorResponse(res, 403, "Not Authorized");
    }

    return successResponse(res, 200, "Order fetched", order);
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/orders/:id/status
const updateOrderStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const validStatuses = [
      "CONFIRMED",
      "PROCESSING",
      "SHIPPED",
      "DELIVERED",
      "CANCELLED",
    ];

    if (!validStatuses.includes(status)) {
      return errorResponse(res, 400, " Invalid status");
    }

    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { user: { select: { name: true, email: true } } },
    });

    if (!order) {
      return errorResponse(res, 404, "Order not found");
    }

    const oldStatus = order.status;

    const updated = await prisma.order.update({
      where: { id: req.params.id },
      data: { status },
    });

    await prisma.notification.create({
      data: {
        userId: order.userId,
        message: `Your order #${order.id.slice(0, 8).toUpperCase()} status updated to: ${status}`,
      },
    });

    await sendShippingUpdateEmail(
      order.user.email,
      order.user.name,
      order.id,
      status,
    );

    await createAuditLog({
      userId: req.user.id,
      action: "ORDER_STATUS_UPDATED",
      entityType: "ORDER",
      entityId: order.id,
      oldValue: { status: oldStatus },
      newValue: { status },
      ipAddress: req.ip,
    });

    successResponse(res, 200, "Order status updated", updated);
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/orders/:id/cancel
const cancelOrder = async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (order.userId !== req.user.id && req.user.role !== "ADMIN") {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    if (!["PENDING", "CONFIRMED"].includes(order.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel order with status: ${order.status}`,
      });
    }

    await prisma.$transaction(async (tx) => {
      // Restore stock for each item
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
            reason: "Order cancelled — stock restored",
          },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: { status: "CANCELLED" },
      });

      await tx.payment.updateMany({
        where: { orderId: order.id },
        data: { status: "REFUNDED" },
      });

      await tx.notification.create({
        data: {
          userId: order.userId,
          message: `Your order #${order.id.slice(0, 8).toUpperCase()} has been cancelled.`,
        },
      });
    });

    await createAuditLog({
      userId: req.user.id,
      action: "ORDER_CANCELLED",
      entityType: "ORDER",
      entityId: order.id,
      oldValue: { status: order.status },
      newValue: { status: "CANCELLED" },
      ipAddress: req.ip,
    });

    successResponse(res, 200, "Order cancelled and stock restored");
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/orders (Admin — all orders)
const getAllOrders = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const { status } = req.query;

    const where = {};
    if (status) where.status = status;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          user: { select: { name: true, email: true } },
          payment: { select: { status: true } },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    successResponse(res, 200, "All orders fetched", {
      total,
      page,
      totalPages: Math.ceil(total / limit),
      orders,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {getAllOrders , getMyOrders , getOrderById, cancelOrder , checkOut, updateOrderStatus};