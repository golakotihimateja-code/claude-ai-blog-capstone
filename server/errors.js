export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export function apiNotFound(req, res, next) {
  next(new HttpError(404, 'Not found'));
}

// Maps any error to a JSON response without leaking internals.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = 500;
  let message = 'Internal server error';
  let fields;

  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
    fields = err.fields;
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  } else {
    console.error(err);
  }

  const body = { error: message };
  if (fields) body.fields = fields;
  res.status(status).json(body);
}
