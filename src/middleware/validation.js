import * as v from 'valibot';

export function validateQuery(schema) {
  return (req, res, next) => {
    try {
      req.validatedQuery = v.parse(schema, req.query);
      next();
    } catch (error) {
      if (error instanceof v.ValiError) {
        return res.status(400).json({
          error: 'invalid_request',
          error_description: 'Invalid query parameters',
          details: error.issues.map(issue => ({
            path: issue.path?.map(p => p.key).join('.'),
            message: issue.message,
          })),
        });
      }
      next(error);
    }
  };
}

export function validateBody(schema) {
  return (req, res, next) => {
    try {
      req.validatedBody = v.parse(schema, req.body);
      next();
    } catch (error) {
      if (error instanceof v.ValiError) {
        return res.status(400).json({
          error: 'invalid_request',
          error_description: 'Invalid request body',
          details: error.issues.map(issue => ({
            path: issue.path?.map(p => p.key).join('.'),
            message: issue.message,
          })),
        });
      }
      next(error);
    }
  };
}