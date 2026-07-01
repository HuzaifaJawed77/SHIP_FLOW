const express = require("express");
const cartRouter = express.Router();
const { addToCart, getCart, updateCartItem, removeFromCart, clearCart } = require("../controllers/cartController");
const { protect, authorize } = require("../middleware/authMiddleware");

// All cart routes require login and CUSTOMER role
cartRouter.use(protect, authorize("CUSTOMER"));

cartRouter.get("/", getCart);
cartRouter.post("/add", addToCart);
cartRouter.put("/update", updateCartItem);
cartRouter.delete("/remove/:productId", removeFromCart);
cartRouter.delete("/clear", clearCart);

module.exports = cartRouter;