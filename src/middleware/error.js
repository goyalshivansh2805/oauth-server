import { Prisma } from '@prisma/client';

export class OAuthError extends Error {
  constructor(error, errorDescription, statusCode = 400) {
    super(errorDescription || error);
    this.name = 'OAuthError';
    this.error = error;
    this.errorDescription = errorDescription;
    this.statusCode = statusCode;
  }

  toJSON() {
    return {
      error: this.error,
      error_description: this.errorDescription,
    };
  }
}

export function errorHandler(error, req, res, next) {
  req.log?.error(error, 'Request error');

  if (error instanceof OAuthError) {
    return res.status(error.statusCode).json(error.toJSON());
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        error: 'conflict',
        error_description: 'Resource already exists',
      });
    }
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'not_found',
        error_description: 'Resource not found',
      });
    }
  }

  if (error.name === 'ValidationError') {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: error.message,
    });
  }

  const statusCode = error.statusCode || 500;
  const isDevelopment = process.env.NODE_ENV === 'development';

  res.status(statusCode).json({
    error: statusCode === 500 ? 'server_error' : 'client_error',
    error_description: isDevelopment ? error.message : 'Internal server error',
    ...(isDevelopment && { stack: error.stack }),
  });
}