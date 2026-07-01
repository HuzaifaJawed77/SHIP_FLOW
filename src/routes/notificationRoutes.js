const express = require("express");
const notificationRouter = express.Router();
const { getMyNotifications, markAsRead, markAllAsRead } = require("../controllers/notificationController");
const { protect } = require("../middleware/authMiddleware");

notificationRouter.use(protect);

notificationRouter.get("/", getMyNotifications);
notificationRouter.put("/read-all", markAllAsRead);
notificationRouter.put("/:id/read", markAsRead);

module.exports = notificationRouter;