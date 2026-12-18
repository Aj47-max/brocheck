export async function rupeoRequest(rupeoConfig, path, options = {}) {
  const baseUrl = String(rupeoConfig?.baseUrl || '').replace(/\/+$/, '');
  const apiKey = String(rupeoConfig?.apiKey || '').trim();
  const apiSecret = String(rupeoConfig?.apiSecret || '').trim();

  if (!baseUrl || !apiKey || !apiSecret) {
    throw new Error('Rupeo Base URL, API Key aur API Secret set nahi hain.');
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Api-Key': apiKey,
      'X-Api-Secret': apiSecret,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Rupeo API error (${res.status})`);
  }
  return data;
}

export async function testRupeoConnection(rupeoConfig) {
  const res = await rupeoRequest(rupeoConfig, '/api/v1/accounts');
  const accounts = Array.isArray(res.data) ? res.data : [];
  return { ok: true, accountsCount: accounts.length, accounts };
}

export async function createRupeoOrder(rupeoConfig, payload) {
  const res = await rupeoRequest(rupeoConfig, '/api/v1/orders', {
    method: 'POST',
    body: payload,
  });
  return res.data || res;
}

export async function checkRupeoOrder(rupeoConfig, orderId) {
  const res = await rupeoRequest(rupeoConfig, `/api/v1/orders/${encodeURIComponent(orderId)}`);
  return res.data || res;
}
