const PRISMA_DUMP_PATTERN = /(Invalid\s+`?prisma\.|prisma\.[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+\(\)|invocation:)/i;

const getErrorName = (err, fallback = "") => err?.name || err?.constructor?.name || fallback;

const isPrismaError = (err) =>
  getErrorName(err).startsWith("Prisma") || PRISMA_DUMP_PATTERN.test(err?.message || "");

const sanitizeError = (err) => {
  const errName = getErrorName(err);
  const rawMessage = typeof err?.message === "string" ? err.message : "";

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

const resolveRequestTarget = (req) => {
  const method = req?.method ? String(req.method).toUpperCase() : "UNKNOWN";
  const rawPath = `${req?.baseUrl || ""}${req?.path || ""}`;
  const path = rawPath || (req?.originalUrl ? String(req.originalUrl).split("?")[0] : "") || "unknown";
  return `${method} ${path}`;
};

export const logHttpWarning = ({ logger = console, nodeEnv, statusCode, req, message }) => {
  const activeEnv = nodeEnv ?? process.env.NODE_ENV;
  if (activeEnv === "test") return;
  const target = resolveRequestTarget(req);
  logger.warn(`[HTTP ${statusCode}] ${target} — ${message}`);
};

const redactSecrets = (text) => {
  if (!text) return "";
  return String(text)
    .replace(/((?:postgres|postgresql):\/\/[^:\s/]+:)[^@\s]+(@)/gi, "$1[REDACTED]$2")
    .replace(/(Bearer\s+)\S+/gi, "$1[REDACTED]")
    .replace(
      /(\b(?:password|secret|token)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s&"',;]+)/gi,
      "$1[REDACTED]"
    );
};

const formatPrismaSummary = (err, fallbackMessage) => {
  const raw = typeof err?.message === "string" ? err.message : "";
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return fallbackMessage;

  const hasOpeningBrace = lines.some((line) => line.includes("{"));
  const closingBraceIndex = lines.lastIndexOf("}");
  if (hasOpeningBrace && closingBraceIndex === -1) {
    return fallbackMessage;
  }

  const tailLines =
    closingBraceIndex >= 0
      ? lines.slice(closingBraceIndex + 1)
      : PRISMA_DUMP_PATTERN.test(raw)
        ? lines.filter((line) => !PRISMA_DUMP_PATTERN.test(line))
        : lines;

  const summary = redactSecrets(tailLines.join(" ").trim());
  return summary || fallbackMessage;
};

const formatPrismaLogLine = (err, req, statusCode, fallbackMessage) => {
  const errName = getErrorName(err, "PrismaError");
  const codePart = err?.code ? ` ${err.code}` : "";
  const target = resolveRequestTarget(req);
  const summary = formatPrismaSummary(err, fallbackMessage);
  return `[PRISMA ${errName}${codePart}] ${target} -> HTTP ${statusCode}: ${summary}`;
};

const formatServerErrorLog = (err, req, statusCode) => {
  const errName = getErrorName(err, "Error");
  const target = resolveRequestTarget(req);
  const redactedMessage = redactSecrets(err?.message || "Unexpected error");
  const header = `[HTTP ${statusCode}] ${target} — ${errName}: ${redactedMessage}`;

  if (!err?.stack) return header;
  const redactedStack = redactSecrets(err.stack);
  return `${header}\n${redactedStack}`;
};

export const createErrorMiddleware = ({ logger = console, nodeEnv } = {}) => {
  return (err, req, res, next) => {
    const { statusCode, message, details } = sanitizeError(err);
    const activeEnv = nodeEnv ?? process.env.NODE_ENV;

    if (activeEnv !== "test") {
      if (isPrismaError(err)) {
        logger.error(formatPrismaLogLine(err, req, statusCode, message));
      } else if (statusCode >= 500) {
        logger.error(formatServerErrorLog(err, req, statusCode));
      } else if (statusCode >= 400) {
        logHttpWarning({ logger, nodeEnv: activeEnv, statusCode, req, message });
      }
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
};

const errorMiddleware = createErrorMiddleware();

export default errorMiddleware;