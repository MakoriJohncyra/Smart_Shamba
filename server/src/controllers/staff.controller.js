import {
  cancelStaffInvitation,
  changeStaffRole,
  inviteStaff,
  listStaff,
  resendStaffInvitation,
  updateStaffStatus,
} from "../services/staff.service.js";

export async function getStaff(req, res, next) {
  try {
    const staff = await listStaff(
      req.user,
      req.query.farm_id,
    );

    return res.status(200).json({
      success: true,
      count: staff.length,
      staff,
    });
  } catch (error) {
    next(error);
  }
}

export async function createStaffInvitation(req, res, next) {
  try {
    const result = await inviteStaff(
      req.user,
      req.body,
      req.ip,
    );

    return res.status(201).json({
      success: true,
      message: result.emailSent
        ? "Staff invitation sent successfully."
        : "Invitation created, but its email could not be delivered. Use resend after correcting SMTP.",
      staff: result.staff,
      email_sent: result.emailSent,
    });
  } catch (error) {
    next(error);
  }
}

export async function resendInvitation(req, res, next) {
  try {
    const result = await resendStaffInvitation(
      req.user,
      req.params.id,
      req.body.farm_id,
      req.ip,
    );

    return res.status(200).json({
      success: true,
      message: result.emailSent
        ? "Invitation resent successfully."
        : "Invitation renewed, but its email could not be delivered.",
      staff: result.staff,
      email_sent: result.emailSent,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelInvitation(req, res, next) {
  try {
    await cancelStaffInvitation(
      req.user,
      req.params.id,
      req.body.farm_id,
      req.ip,
    );

    return res.status(200).json({
      success: true,
      message: "Staff invitation cancelled.",
    });
  } catch (error) {
    next(error);
  }
}

export async function updateRole(req, res, next) {
  try {
    const staff = await changeStaffRole(
      req.user,
      req.params.id,
      req.body.role,
      req.body.farm_id,
      req.ip,
    );

    return res.status(200).json({
      success: true,
      message: "Staff role updated. Existing sessions must be renewed.",
      staff,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const staff = await updateStaffStatus(
      req.user,
      req.params.id,
      req.body.is_active,
      req.body.farm_id,
      req.ip,
    );

    return res.status(200).json({
      success: true,
      message: staff.is_active
        ? "Staff account reactivated."
        : "Staff account deactivated and sessions invalidated.",
      staff,
    });
  } catch (error) {
    next(error);
  }
}
