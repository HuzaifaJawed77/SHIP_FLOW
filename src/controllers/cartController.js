const prisma = require("../config/db");
const redis = require("../config/redis");
const { successResponse, errorResponse } = require("../utils/apiUtils");

// Cart is stored in Redis as a hash
// Key: cart:userId
// Field: productId
// Value: quantity

const CART_TTL = 7 * 24 * 60 * 60; // 7 days in seconds

const getCartFromRedis = async (userId) => {
  const cart = await redis.hgetall(`cart:${userId}`);
  return cart || {};
};

// POST /api/v1/cart/add
const addToCart = async (req, res, next) => {
  try {
    const { productId, quantity = 1 } = req.body;
    const userId = req.user.id;

    const product = await prisma.product.findFirst({
      where: { id: productId, isDeleted: false, isActive: true },
      select: { id: true, name: true, price: true, stock: true },
    });

    if (!product) {
      return errorResponse(res, 404, "Product Not Found");
    }
    if (product.stock < quantity) {
      return errorResponse(res, 400, `Only ${product.stock} units available`);
    }
    const currentQty = await redis.hget(`cart:${userId}`, productId);
    const newQty = (parseInt(currentQty) || 0) + parseInt(quantity);
    if (newQty > product.stock) {
      return errorResponse(
        res,
        400,
        `Cannot add more. Only ${product.stock} units in stock.`,
      );
    }
    await redis.hset(`cart:${userId}`, productId, newQty);
    await redis.expire(`cart:${userId}`, CART_TTL);

    successResponse(res, 200, "Item added to cart", {
      productId,
      productName: product.name,
      quantity: newQty,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/cart
const getCart = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const cart = await getCartFromRedis(userId);

    if (Object.keys(cart).length === 0) {
      return successResponse(res, 200, "Cart is empty", {
        items: [],
        total: 0,
      });
    }
    const productIds = Object.keys(cart);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, isDeleted: false },
      select: { id: true, name: true, price: true, stock: true },
    });

    // Build cart items with product details
    let total = 0;
    const items = products.map((product) => {
      const quantity = parseInt(cart[product.id]);
      const subtotal = parseFloat(product.price) * quantity;
      total += subtotal;
      return {
        productId: product.id,
        name: product.name,
        price: product.price,
        quantity,
        subtotal: subtotal.toFixed(2),
        inStock: product.stock >= quantity,
      };
    });

    const itemCount = items.reduce((total, item) => total + item.quantity, 0);

    successResponse(res, 200, "Cart fetched", {
      items,
      total: total.toFixed(2),
      itemCount,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/cart/update
const updateCartItem = async (req, res, next) => {
  try {
    const { productId, quantity } = req.body;
    const userId = req.user.id;

    if (quantity <= 0) {
      await redis.hdel(`cart:${userId}`, productId);
      return successResponse(res, 200, "Item removed from cart");
    }

    // Validate stock
    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        isDeleted: false,
        isActive: true,
      },
      select: { stock: true },
    });

    if (!product) {
      return errorResponse(res, 404, "Product Not Found");
    }
    if (product.stock < quantity) {
      return errorResponse(res, 400, `Only ${product.stock} units available`);
    }

    await redis.hset(`cart:${userId}`, productId, quantity);
    await redis.expire(`cart:${userId}`, CART_TTL);

    successResponse(res, 200, "Cart updated", { productId, quantity });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/v1/cart/remove/:productId
const removeFromCart = async (req, res, next) => {
  try {
    const userId = req.user.id;
    await redis.hdel(`cart:${userId}`, req.params.productId);
    successResponse(res, 200, "Item removed from cart");
  } catch (error) {
    next(error);
  }
};

// DELETE /api/v1/cart/clear
const clearCart = async (req, res, next) => {
  try {
    await redis.del(`cart:${req.user.id}`);
    successResponse(res, 200, "Cart cleared");
  } catch (error) {
    next(error);
  }
};

module.exports = {
  addToCart,
  getCart,
  updateCartItem,
  removeFromCart,
  clearCart,
};
