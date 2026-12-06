export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields ?? {};
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON body; fall through to generic handling.
  }
  if (!response.ok) {
    throw new ApiError(data?.error ?? `Request failed (${response.status})`, response.status, data?.fields);
  }
  return data;
}

export const listPosts = () => request('/api/posts');
export const getPost = (id) => request(`/api/posts/${encodeURIComponent(id)}`);
export const createPost = (post) => request('/api/posts', { method: 'POST', body: post });
export const generateSummary = (content) =>
  request('/api/summary', { method: 'POST', body: { content } });
