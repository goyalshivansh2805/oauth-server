export function notFound(req, res) {
  res.status(404).json({
    error: 'not_found',
    error_description: `Route ${req.method} ${req.path} not found`,
  });
}