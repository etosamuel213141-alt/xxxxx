export default async function handler(req, res) {
  const BASE_DOMAIN = "galabet1008.com";
  const ORIGIN = `https://www.${BASE_DOMAIN}`;

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const incomingUrl = new URL(req.url, `https://${req.headers.host}`);
  
  // Subdomain routing
  let targetOrigin = ORIGIN;
  let targetPath = incomingUrl.pathname;
  
  const subdomainMatch = incomingUrl.pathname.match(/^\/__([a-z0-9_-]+)__(\/.*)?$/i);
  if (subdomainMatch) {
    const subdomain = subdomainMatch[1].replace(/_/g, '-');
    targetOrigin = `https://${subdomain}.${BASE_DOMAIN}`;
    targetPath = subdomainMatch[2] || '/';
  }
  
  const targetUrl = `${targetOrigin}${targetPath}${incomingUrl.search}`;

  // Headers
  const headers = {
    'Host': new URL(targetOrigin).hostname,
    'Origin': targetOrigin,
    'Referer': `${targetOrigin}/`,
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': req.headers.accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8',
    'X-Forwarded-For': '185.94.188.1',
    'X-Real-IP': '185.94.188.1',
  };

  if (req.headers.cookie) headers['Cookie'] = req.headers.cookie;

  try {
    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method !== 'GET' && req.method !== 'HEAD' ? req.body : undefined,
    });

    const contentType = response.headers.get('content-type') || '';
    
    // Set response headers
    response.headers.forEach((value, key) => {
      if (!['content-security-policy', 'x-frame-options', 'content-encoding'].includes(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    });

    if (contentType.includes('text/html') || 
        contentType.includes('javascript') || 
        contentType.includes('application/json') ||
        contentType.includes('text/css')) {
      
      let text = await response.text();
      const proxy = `https://${req.headers.host}`;
      
      // Subdomain rewriting
      text = text.replace(/https?:\/\/([a-z0-9-]+)\.galabet1008\.com/gi, (match, subdomain) => {
        if (subdomain === 'www') return proxy;
        const safeSub = subdomain.replace(/-/g, '_');
        return `${proxy}/__${safeSub}__`;
      });
      
      text = text.replace(/\/\/([a-z0-9-]+)\.galabet1008\.com/gi, (match, subdomain) => {
        if (subdomain === 'www') return proxy.replace(/^https?:/, '');
        const safeSub = subdomain.replace(/-/g, '_');
        return `${proxy.replace(/^https?:/, '')}/__${safeSub}__`;
      });
      
      text = text.replace(/https?:\/\/galabet1008\.com(?![a-z0-9\-.])/gi, proxy);
      text = text.replace(/\/\/galabet1008\.com(?![a-z0-9\-.])/gi, proxy.replace(/^https?:/, ''));
      
      if (contentType.includes('html')) {
        text = text.replace(/\b(href|src|action|data-src|data-bg|content)=(["'])\/(?!\/|_)/gi, `$1=$2${proxy}/`);
        text = text.replace(/url\((["']?)\/(?!\/|_)/gi, `url($1${proxy}/`);
        
        const interceptor = `
<script>
(function() {
  const PROXY = '${proxy}';
  function fixSubdomainUrl(url) {
    if (typeof url !== 'string') return url;
    return url.replace(/https?:\\/\\/([a-z0-9-]+)\\.galabet1008\\.com/gi, function(match, subdomain) {
      if (subdomain === 'www') return PROXY;
      var safeSub = subdomain.replace(/-/g, '_');
      return PROXY + '/__' + safeSub + '__';
    });
  }
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    return originalOpen.call(this, method, fixSubdomainUrl(url), ...args);
  };
  const originalFetch = window.fetch;
  window.fetch = function(url, ...args) {
    return originalFetch.call(this, fixSubdomainUrl(url), ...args);
  };
  const OriginalWebSocket = window.WebSocket;
  window.WebSocket = function(url, ...args) {
    var fixedUrl = fixSubdomainUrl(url).replace(/^http/, 'ws');
    return new OriginalWebSocket(fixedUrl, ...args);
  };
  console.log('[Galabet Vercel Proxy] Loaded');
})();
</script>`;
        
        if (text.includes('</head>')) {
          text = text.replace('</head>', interceptor + '</head>');
        } else if (text.includes('<body')) {
          text = text.replace('<body', interceptor + '<body');
        }
      }
      
      if (contentType.includes('css')) {
        text = text.replace(/url\((["']?)\/(?!\/|_)/gi, `url($1${proxy}/`);
      }
      
      return res.status(response.status).send(text);
    }

    const buffer = await response.arrayBuffer();
    return res.status(response.status).send(Buffer.from(buffer));

  } catch (error) {
    return res.status(500).send(`Proxy Error: ${error.message}`);
  }
}

