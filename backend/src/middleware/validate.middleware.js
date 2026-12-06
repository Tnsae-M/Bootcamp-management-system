import { validationResult } from "express-validator";
import { logHttpWarning } from "./error.middleware.js";

export const createValidateMiddleware = ({ logger = console, nodeEnv } = {}) => {
  return (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const errorList = errors.array();

      // REVERTABLE: Log express-validator 400 failures consistently with errorMiddleware
      // (field names only, never submitted values). Delete this block to silence 400 validation logs.
      const fields = [...new Set(errorList.map((e) => e.path || e.param).filter(Boolean))];
      const fieldSuffix = fields.length > 0 ? ` (fields: ${fields.join(", ")})` : "";
      logHttpWarning({
        logger,
        nodeEnv,
        statusCode: 400,
        req,
        message: `Validation failed${fieldSuffix}`,
      });

      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: errorList,
      });
    }
    next();
  };
};

export const validate = createValidateMiddleware();
