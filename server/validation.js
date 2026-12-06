import { HttpError } from './errors.js';

export const LIMITS = { title: 150, author: 80, content: 20000, summary: 600 };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value) => typeof value === 'string' && UUID_RE.test(value);

const charCount = (s) => Array.from(s).length;
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function readField(body, name, { required, errors }) {
  const raw = body[name];
  if (raw === undefined || raw === null) {
    if (required) errors[name] = `${capitalize(name)} is required`;
    return '';
  }
  if (typeof raw !== 'string') {
    errors[name] = `${capitalize(name)} must be text`;
    return '';
  }
  const value = raw.trim();
  if (!value && required) {
    errors[name] = `${capitalize(name)} is required`;
  } else if (charCount(value) > LIMITS[name]) {
    errors[name] = `${capitalize(name)} must be at most ${LIMITS[name]} characters`;
  }
  return value;
}

function ensureObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }
}

function finish(errors, value) {
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed', errors);
  return value;
}

// Only whitelisted fields are returned; client-supplied id/createdAt are ignored.
export function validatePostInput(body) {
  ensureObject(body);
  const errors = {};
  const value = {
    title: readField(body, 'title', { required: true, errors }),
    author: readField(body, 'author', { required: true, errors }),
    content: readField(body, 'content', { required: true, errors }),
    summary: readField(body, 'summary', { required: false, errors }),
  };
  return finish(errors, value);
}

export function validateSummaryInput(body) {
  ensureObject(body);
  const errors = {};
  const content = readField(body, 'content', { required: true, errors });
  return finish(errors, { content });
}
