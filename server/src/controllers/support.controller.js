import { sendSupportRequestEmail } from "../services/email.service.js";

export async function submitSupportRequest(req, res, next) {
  try {
    const { category, subject, message } = req.body;

    await sendSupportRequestEmail({
      fullName: req.user.full_name,
      email: req.user.email,
      role: req.user.role,
      farmId: req.user.farm_id,
      category,
      subject,
      message,
    });

    return res.status(200).json({
      success: true,
      message:
        "Your support request has been sent. The support team will respond by email.",
    });
  } catch (error) {
    console.error(
      "Support request email could not be delivered:",
      error.message,
    );

    next(error);
  }
}