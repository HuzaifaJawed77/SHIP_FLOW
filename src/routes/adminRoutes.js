const express = require("express");
const adminRouter = express.Router();
const {
  getAnalytics,
  getAllUsers,
  suspendUser,
  getAuditLogs,
  createCategory,
  getAllCategories,
} = require("../controllers/adminController");
const { protect, authorize } = require("../middleware/authMiddleware");

adminRouter.use(protect, authorize("ADMIN"));

adminRouter.get("/analytics", getAnalytics);
adminRouter.get("/users", getAllUsers);
adminRouter.put("/users/:id/suspend", suspendUser);
adminRouter.get("/audit-logs", getAuditLogs);
adminRouter.post("/categories", createCategory);
adminRouter.get("/categories", getAllCategories);

module.exports = adminRouter;
