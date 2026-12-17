import jwt from "jsonwebtoken";

export function generateToken(user) {
  return jwt.sign(
    {
      user_id: user.user_id,
      token_version: user.token_version,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "1d",
    },
  );
}
