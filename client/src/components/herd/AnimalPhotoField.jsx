import { useEffect, useRef, useState } from "react";
import { FiAlertCircle, FiImage, FiTrash2, FiUpload } from "react-icons/fi";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function AnimalPhotoField({
  id,
  currentImageUrl = "",
  disabled = false,
  onChange,
}) {
  const inputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState(currentImageUrl || "");
  const [selectedFile, setSelectedFile] = useState(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setPreviewUrl(currentImageUrl || "");
    setSelectedFile(null);
    setRemoved(false);
    setError("");
  }, [currentImageUrl]);

  useEffect(
    () => () => {
      if (previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Choose a JPEG, PNG or WebP image.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("The photo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setRemoved(false);
    onChange({ file, remove: false });
  };

  const handleRemove = () => {
    setSelectedFile(null);
    setPreviewUrl("");
    setRemoved(true);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
    onChange({ file: null, remove: true });
  };

  const handleRestore = () => {
    setSelectedFile(null);
    setPreviewUrl(currentImageUrl || "");
    setRemoved(false);
    setError("");
    onChange({ file: null, remove: false });
  };

  return (
    <div className="animal-photo-field">
      <span className="animal-photo-label">Animal photo</span>
      <div className="animal-photo-picker">
        <div className="animal-photo-preview">
          {previewUrl ? (
            <img src={previewUrl} alt="Selected animal preview" />
          ) : (
            <FiImage aria-hidden="true" />
          )}
        </div>
        <div className="animal-photo-copy">
          <strong>
            {selectedFile
              ? selectedFile.name
              : removed
                ? "Photo will be removed when you save."
                : currentImageUrl
                  ? "Current animal photo"
                  : "Add a clear animal photo"}
          </strong>
          <span>JPEG, PNG or WebP. Maximum size: 5 MB.</span>
          <div className="animal-photo-actions">
            <button
              type="button"
              className="animal-photo-upload-button"
              onClick={() => inputRef.current?.click()}
              disabled={disabled}
            >
              <FiUpload /> {previewUrl ? "Change photo" : "Choose photo"}
            </button>
            {previewUrl && (
              <button
                type="button"
                className="animal-photo-remove-button"
                onClick={handleRemove}
                disabled={disabled}
              >
                <FiTrash2 /> Remove
              </button>
            )}
            {removed && currentImageUrl && (
              <button
                type="button"
                className="animal-photo-upload-button"
                onClick={handleRestore}
                disabled={disabled}
              >
                Keep existing photo
              </button>
            )}
          </div>
        </div>
      </div>
      <input
        ref={inputRef}
        id={id}
        className="animal-photo-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFile}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
      />
      {error && (
        <p className="animal-photo-error" role="alert">
          <FiAlertCircle /> {error}
        </p>
      )}
    </div>
  );
}
