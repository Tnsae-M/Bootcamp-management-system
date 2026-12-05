const PRISMA_DUMP_PATTERN = /(Invalid\s+`?prisma\.|prisma\.[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+\(\)|invocation:)/i;

const sanitizeError = (err) => {
  const errName = err?.name || err?.constructor?.name || "";
  const rawMessage = typeof err?.message === "string" ? err.message : "";

  if (
    errName === "PrismaClientValidationError" ||
    PRISMA_DUMP_PATTERN.test(rawMessage)
  ) {
    return {
      statusCode: 400,
      message: "Invalid request data. Please check your inputs and try again.",
      details: null,
    };
  }

  if (errName === "PrismaClientKnownRequestError") {
    if (err.code === "P2002") {
      return {
        statusCode: 409,
        message: "A record with these details already exists.",
        details: null,
      };
    }
    if (err.code === "P2025") {
      return {
        statusCode: 404,
        message: "Requested record was not found.",
        details: null,
      };
    }
    return {
      statusCode: 400,
      message: "Database request could not be completed. Please verify your inputs.",
      details: null,
    };
  }

  const statusCode = err?.statusCode || err?.status || 500;
  if (statusCode >= 500) {
    return {
      statusCode,
      message: "An unexpected server error occurred. Please try again later.",
      details: null,
    };
  }

  return {
    statusCode,
    message: rawMessage || "Request failed",
    details: err?.details || null,
  };
};

const errorMiddleware = (err, req, res, next) => {
  const { statusCode, message, details } = sanitizeError(err);

  if (statusCode >= 500 || err?.name?.startsWith("Prisma")) {
    console.error(err?.stack || err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    error: {
      statusCode,
      details,
    },
  });
};

export default errorMiddleware;