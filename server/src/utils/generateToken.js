
import jwt from "jsonwebtoken";

export function generateToken(user) {
  return jwt.sign(
    {
      user_id: user.user_id,
      role: user.role,
      farm_id: user.farm_id
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "1d"
    }
  );
}
