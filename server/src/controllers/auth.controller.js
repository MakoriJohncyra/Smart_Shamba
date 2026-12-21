import {
  registerUser,
  googleLogin,
  loginUser,
  logoutUser,
  changePassword,
  updateUserProfile,
} from "../services/auth.service.js";
import {
  requestPasswordReset,
  resetPasswordWithToken,
} from "../services/password-reset.service.js";
import { acceptStaffInvitation } from "../services/staff.service.js";

export async function register(req, res, next) {
  try {
    const user = await registerUser(req.body);

    return res.status(201).json({
      success: true,
      message: "Account registered successfully",
      user,
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const result = await loginUser(email, password);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
}
export function getCurrentUser(req, res) {
  return res.status(200).json({
    success: true,
    message: "Authenticated user retrieved successfully",
    user: req.user,
  });
}

export async function logout(req, res, next) {
  try {
    await logoutUser(req.user.user_id);

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    next(error);
  }
}

export async function updatePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;

    await changePassword(req.user.user_id, currentPassword, newPassword);

    return res.status(200).json({
      success: true,
      message: "Password changed successfully. Please log in again.",
    });
  } catch (error) {
    next(error);
  }
}
export async function googleAuth(req, res, next) {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({
        success: false,
        message: "Google ID token is required.",
      });
    }

    const result = await googleLogin(idToken);

    return res.status(200).json({
      success: true,
      message: "Google authentication successful.",
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
}
export async function forgotPassword(req, res, next) {
  try {
    await requestPasswordReset(req.body.email);

    return res.status(200).json({
      success: true,
      message:
        "If an active account exists for that email, a password reset link has been sent.",
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    await resetPasswordWithToken(req.body.token, req.body.newPassword);

    return res.status(200).json({
      success: true,
      message:
        "Password reset successfully. Please sign in with your new password.",
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  }
}

export async function acceptInvitation(req, res, next) {
  try {
    await acceptStaffInvitation(req.body.token, req.body.password, req.ip);

    return res.status(200).json({
      success: true,
      message:
        "Invitation accepted. You can now sign in with your email and new password.",
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const user = await updateUserProfile(req.user.user_id, req.body);

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user,
    });
  } catch (error) {
    next(error);
  }
}
