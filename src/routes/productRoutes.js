const express = require("express");
const productRouter = express.Router();
const { createProduct, getAllProducts, getProductById, updateProduct, deleteProduct } = require("../controllers/productController");
const { protect, authorize } = require("../middleware/authMiddleware");
const { productValidation } = require("../middleware/validationMiddleware");

// Public
productRouter.get("/", getAllProducts);
productRouter.get("/:id", getProductById);

// Seller / Admin only
productRouter.post("/", protect, authorize("SELLER", "ADMIN"), productValidation, createProduct);
productRouter.put("/:id", protect, authorize("SELLER", "ADMIN"), updateProduct);
productRouter.delete("/:id", protect, authorize("SELLER", "ADMIN"), deleteProduct);

module.exports = productRouter;