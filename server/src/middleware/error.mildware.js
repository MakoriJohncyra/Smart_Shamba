export function apiNotFound(req, res) {
  res.status(404).json({
    success: false,
    message: "API endpoint not found.",
  });
}

export function apiErrorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const candidateStatus = Number.isInteger(error.statusCode)
    ? error.statusCode
    : error.status;
  const status = Number.isInteger(candidateStatus) &&
    candidateStatus >= 400 &&
    candidateStatus <= 599
    ? candidateStatus
    : 500;

  let message = "An unexpected server error occurred.";

  if (error.type === "entity.parse.failed") {
    message = "Request body contains invalid JSON.";
  } else if (error.type === "entity.too.large" || status === 413) {
    message = "Request body is too large.";
  } else if (status < 500 && error.message) {
    // Preserve intentional business-rule messages such as staff conflicts.
    // Internal 5xx details remain hidden from API clients.
    message = error.message;
  }

  if (status >= 500) {
    console.error("Unhandled API error:", error);
  }

  res.status(status).json({
    success: false,
    message,
  });
}
