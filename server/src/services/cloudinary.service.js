import cloudinary from "../config/cloudinary.config.js";

export const uploadImage = async (
  file,
  folder = "smart-shamba/animals"
) => {
  if (!file || !file.buffer) {
    throw new Error("A valid image file is required.");
  }

  const fileBase64 = file.buffer.toString("base64");

  const dataURI = `data:${file.mimetype};base64,${fileBase64}`;

  const result = await cloudinary.uploader.upload(dataURI, {
    folder,
    resource_type: "image",
    transformation: [
      { width: 1200, height: 1200, crop: "limit" },
      { quality: "auto" },
      { fetch_format: "auto" },
    ],
  });

  return {
    image_url: result.secure_url,
    public_id: result.public_id,
  };
};

export const deleteImage = async (publicId) => {
  if (!publicId) return null;

  return cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
  });
};