const nodemailer = require("nodemailer");

// Create reusable transporter
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: parseInt(process.env.EMAIL_PORT) || 587, // must be a number, not a string
  secure: false, // true only for port 465, false for 587
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Verify connection on startup so errors show immediately, not on first email send
transporter.verify((error, success) => {
  if (error) {
    console.error("❌ Email transporter error:", error.message);
  } else {
    console.log("✅ Email server is ready to send messages");
  }
});

// Send order confirmation email
const sendOrderConfirmationEmail = async (userEmail, userName, orderId, totalAmount) => {
  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: userEmail,
      subject: "Order Confirmed — ShipFlow",
      html: `
        <h2>Hi ${userName}!</h2>
        <p>Your order <strong>#${orderId.slice(0, 8).toUpperCase()}</strong> has been placed successfully.</p>
        <p>Total Amount: <strong>$${totalAmount}</strong></p>
        <p>We will notify you when your order is confirmed.</p>
        <br/>
        <p>Thank you for shopping with ShipFlow!</p>
      `,
    });
  } catch (error) {
    // Never let email failure break the order flow
    console.error("Email send error:", error.message);
  }
};

// Send shipping update email
const sendShippingUpdateEmail = async (userEmail, userName, orderId, status) => {
  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: userEmail,
      subject: `Order Update: ${status} — ShipFlow`,
      html: `
        <h2>Hi ${userName}!</h2>
        <p>Your order <strong>#${orderId.slice(0, 8).toUpperCase()}</strong> status has been updated.</p>
        <p>New Status: <strong>${status}</strong></p>
        <br/>
        <p>Thank you for shopping with ShipFlow!</p>
      `,
    });
  } catch (error) {
    console.error("Email send error:", error.message);
  }
};

// Send password reset email
const sendPasswordResetEmail = async (userEmail, userName, resetToken) => {
  try {
    const resetUrl = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: userEmail,
      subject: "Password Reset — ShipFlow",
      html: `
        <h2>Hi ${userName}!</h2>
        <p>You requested a password reset. Click the link below:</p>
        <a href="${resetUrl}">Reset Password</a>
        <p>This link expires in 15 minutes.</p>
        <p>If you did not request this, ignore this email.</p>
      `,
    });
  } catch (error) {
    console.error("Email send error:", error.message);
  }
};

module.exports = {
  sendOrderConfirmationEmail,
  sendShippingUpdateEmail,
  sendPasswordResetEmail,
};