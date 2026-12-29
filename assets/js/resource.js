// Static Pages resources can fail independently of the document already open.
// The deadline covers the response body as well as the initial connection.
export class ResourceError extends Error {
  constructor(reason) {
    super(String(reason));
    this.reason = reason;
  }
}

export async function readResource(url, type, controller = new AbortController()) {
  const target = new URL(url, location.href);
  if (target.origin !== location.origin) throw new ResourceError('invalid');
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(target, { signal: controller.signal, credentials: 'same-origin' });
    if (!response.ok) throw new ResourceError(response.status);
    const destination = new URL(response.url);
    if (destination.origin !== target.origin ||
        destination.pathname.replace(/\/$/, '') !== target.pathname.replace(/\/$/, '') ||
        response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== type) {
      throw new ResourceError('invalid');
    }
    const text = await response.text();
    return type === 'application/json' ? JSON.parse(text) : text;
  } catch (error) {
    if (controller.signal.aborted) throw new ResourceError('timeout');
    if (error instanceof SyntaxError) throw new ResourceError('invalid');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function failureMessage(error, object) {
  const reason = error?.reason;
  if (reason === 401 || reason === 403) return `${object} 열 권한이 없습니다.`;
  if (reason === 404 || reason === 410) return `${object} 찾을 수 없습니다.`;
  if (reason === 429) return '요청이 많습니다. 잠시 후 다시 시도해 주세요.';
  if (reason >= 500) return `서버 문제로 ${object} 불러오지 못했습니다.`;
  if (reason === 'invalid') return '받은 파일의 형식이 올바르지 않습니다.';
  if (reason === 'timeout') return `${object} 불러오는 시간이 길어졌습니다.`;
  if (reason >= 400) return '서버에서 요청을 처리하지 못했습니다.';
  if (navigator.onLine === false) return '인터넷 연결이 끊겼습니다. 연결한 뒤 다시 시도해 주세요.';
  return `${object} 불러오지 못했습니다. 연결을 확인해 주세요.`;
}
