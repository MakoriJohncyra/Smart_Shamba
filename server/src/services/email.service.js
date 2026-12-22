import nodemailer from "nodemailer";

let transporter;

function getTransporter() {
  if (transporter) {
    return transporter;
  }

  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASS,
    SMTP_SECURE,
  } = process.env;

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    throw new Error("SMTP email is not configured.");
  }

  const port = Number(SMTP_PORT);

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: SMTP_SECURE
      ? SMTP_SECURE === "true"
      : port === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });

  return transporter;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export async function sendPasswordResetEmail({
  to,
  fullName,
  resetUrl,
}) {
  const fromAddress =
    process.env.SMTP_FROM || process.env.SMTP_USER;

  const safeName = escapeHtml(fullName || "there");
  const safeUrl = escapeHtml(resetUrl);

  await getTransporter().sendMail({
    from: `"Smart Shamba" <${fromAddress}>`,
    to,
    subject: "Reset your Smart Shamba password",
    text: [
      `Hello ${fullName || "there"},`,
      "",
      "We received a request to reset your Smart Shamba password.",
      "",
      `Reset your password using this link: ${resetUrl}`,
      "",
      "This link expires in 30 minutes and can only be used once.",
      "",
      "If you did not request a password reset, you can ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#243329">
        <h2>Reset your Smart Shamba password</h2>
        <p>Hello ${safeName},</p>
        <p>We received a request to reset your Smart Shamba password.</p>
        <p>
          <a
            href="${safeUrl}"
            style="display:inline-block;padding:12px 18px;background:#08752f;color:#ffffff;text-decoration:none;border-radius:6px"
          >
            Reset password
          </a>
        </p>
        <p>Or open this link:</p>
        <p><a href="${safeUrl}">${safeUrl}</a></p>
        <p>This link expires in 30 minutes and can only be used once.</p>
        <p>If you did not request this reset, you can ignore this email.</p>
      </div>
    `,
  });
}
export async function sendStaffInvitationEmail({
  to,
  fullName,
  farmName,
  role,
  invitationUrl,
}) {
  const fromAddress =
    process.env.SMTP_FROM || process.env.SMTP_USER;

  const safeName = escapeHtml(fullName);
  const safeFarm = escapeHtml(farmName);
  const safeRole = escapeHtml(role.replaceAll("_", " "));
  const safeUrl = escapeHtml(invitationUrl);

  await getTransporter().sendMail({
    from: `"Smart Shamba" <${fromAddress}>`,
    to,
    subject: `Invitation to join ${farmName} on Smart Shamba`,
    text: [
      `Hello ${fullName},`,
      "",
      `You have been invited to join ${farmName} as ${role.replaceAll("_", " ")}.`,
      "",
      `Accept the invitation and create your password: ${invitationUrl}`,
      "",
      "This invitation expires in 48 hours and can only be used once.",
      "",
      "If you were not expecting this invitation, you can ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#243329">
        <h2>Your Smart Shamba invitation</h2>
        <p>Hello ${safeName},</p>
        <p>
          You have been invited to join <strong>${safeFarm}</strong>
          as <strong>${safeRole}</strong>.
        </p>
        <p>
          <a
            href="${safeUrl}"
            style="display:inline-block;padding:12px 18px;background:#08752f;color:#ffffff;text-decoration:none;border-radius:6px"
          >
            Accept invitation
          </a>
        </p>
        <p>Or open this link:</p>
        <p><a href="${safeUrl}">${safeUrl}</a></p>
        <p>This invitation expires in 48 hours and can only be used once.</p>
      </div>
    `,
  });
}
export async function sendSupportRequestEmail({
  fullName,
  email,
  role,
  farmId,
  category,
  subject,
  message,
}) {
  const fromAddress =
    process.env.SMTP_FROM || process.env.SMTP_USER;

  const supportAddress =
    process.env.SUPPORT_EMAIL || fromAddress;

  const safeName = escapeHtml(fullName);
  const safeEmail = escapeHtml(email);
  const safeRole = escapeHtml(role.replaceAll("_", " "));
  const safeCategory = escapeHtml(category.replaceAll("_", " "));
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message).replaceAll("\n", "<br>");

  await getTransporter().sendMail({
    from: `"Smart Shamba Support" <${fromAddress}>`,
    to: supportAddress,
    replyTo: email,
    subject: `[Smart Shamba Support] ${category}: ${subject}`,
    text: [
      "New Smart Shamba support request",
      "",
      `From: ${fullName} <${email}>`,
      `Role: ${role}`,
      `Farm ID: ${farmId || "Not assigned"}`,
      `Category: ${category}`,
      "",
      `Subject: ${subject}`,
      "",
      message,
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#243329">
        <h2>New Smart Shamba support request</h2>
        <p><strong>From:</strong> ${safeName} &lt;${safeEmail}&gt;</p>
        <p><strong>Role:</strong> ${safeRole}</p>
        <p><strong>Farm ID:</strong> ${farmId || "Not assigned"}</p>
        <p><strong>Category:</strong> ${safeCategory}</p>
        <p><strong>Subject:</strong> ${safeSubject}</p>
        <hr>
        <p>${safeMessage}</p>
      </div>
    `,
  });
}