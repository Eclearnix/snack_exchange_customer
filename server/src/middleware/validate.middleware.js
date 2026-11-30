import { sendError } from '../utils/apiResponse.js';

/**
 * Validate req.body against a Zod schema and attach parsed values back to req.body.
 */
export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    const fieldErrors = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));

    return sendError(res, {
      statusCode: 400,
      message: fieldErrors[0]?.message || 'Validation failed',
      errors: fieldErrors,
    });
  }

  req.body = result.data;
  return next();
};
