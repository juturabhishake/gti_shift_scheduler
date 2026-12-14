import dns from 'dns';
import dgram from 'dgram';
import { PrismaClient } from '@prisma/client';

const SQL_RETRY_PATTERN = /SQL browser timeout|timed out|timeout|P1001|P2010|connection/i;

function withTimeoutParams(rawUrl) {
  if (!rawUrl || !/^sqlserver:\/\//i.test(rawUrl)) return rawUrl;
  const parts = [];
  if (!/connect_timeout=/i.test(rawUrl)) parts.push('connect_timeout=30');
  if (!/socket_timeout=/i.test(rawUrl)) parts.push('socket_timeout=60');
  if (!/pool_timeout=/i.test(rawUrl)) parts.push('pool_timeout=30');
  if (!/connection_limit=/i.test(rawUrl)) parts.push('connection_limit=10');
  if (!parts.length) return rawUrl;
  const separator = rawUrl.endsWith(';') ? '' : ';';
  return `${rawUrl}${separator}${parts.join(';')}`;
}

function querySqlBrowserPort(ip, instanceName, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    const message = Buffer.concat([
      Buffer.from([0x04]),
      Buffer.from(`${instanceName}\0`, 'utf8'),
    ]);
    let settled = false;

    const finish = (port) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch {
      }
      resolve(port);
    };

    const timer = setTimeout(() => finish(null), timeoutMs);

    socket.on('message', (buffer) => {
      const text = buffer.slice(3).toString('utf8');
      const match = text.match(/;tcp;(\d+)/i);
      finish(match ? match[1] : null);
    });

    socket.on('error', () => finish(null));
    socket.send(message, 1434, ip, (err) => {
      if (err) finish(null);
    });
  });
}

async function resolveSqlServerUrl(rawUrl) {
  const match = String(rawUrl || '').match(/^sqlserver:\/\/([^;\\/:]+)\\([^;/:]+);(.*)$/i);
  if (!match) return null;
  const [, host, instance, rest] = match;

  try {
    const lookup = await dns.promises.lookup(host, { family: 4 });
    const ipv4 = lookup?.address;
    if (!ipv4) return null;

    let port = await querySqlBrowserPort(ipv4, instance, 5000);
    if (!port) {
      port = await querySqlBrowserPort(ipv4, instance, 5000);
    }

    const baseRest = withTimeoutParams(rest);
    if (port) {
      return `sqlserver://${ipv4}:${port};${baseRest}`;
    }
    return `sqlserver://${ipv4}\\${instance};${baseRest}`;
  } catch {
    return null;
  }
}

function createBaseClient(urlOverride) {
  const targetUrl = withTimeoutParams(urlOverride || process.env.DATABASE_URL);
  if (targetUrl) {
    return new PrismaClient({
      datasources: {
        db: { url: targetUrl },
      },
    });
  }
  return new PrismaClient();
}

const globalStore = globalThis;

function getInitialClient() {
  if (process.env.NODE_ENV === 'production') {
    if (!globalStore._prismaProd) {
      globalStore._prismaProd = createBaseClient();
    }
    return globalStore._prismaProd;
  }
  if (!globalStore._prisma) {
    globalStore._prisma = createBaseClient();
  }
  return globalStore._prisma;
}

async function getFallbackClient() {
  if (globalStore._prismaFallback) {
    return globalStore._prismaFallback;
  }
  if (!globalStore._prismaFallbackPromise) {
    globalStore._prismaFallbackPromise = (async () => {
      const resolvedUrl = await resolveSqlServerUrl(process.env.DATABASE_URL);
      if (!resolvedUrl) return null;
      const client = createBaseClient(resolvedUrl);
      globalStore._prismaFallback = client;
      return client;
    })().finally(() => {
      globalStore._prismaFallbackPromise = null;
    });
  }
  return globalStore._prismaFallbackPromise;
}

async function executeWithFallback(methodName, args) {
  const primary = globalStore._prismaFallback || getInitialClient();
  try {
    return await primary[methodName](...args);
  } catch (error) {
    if (!SQL_RETRY_PATTERN.test(error?.message || '')) {
      throw error;
    }
    const fallback = await getFallbackClient();
    if (!fallback || fallback === primary) {
      throw error;
    }
    return fallback[methodName](...args);
  }
}

const basePrisma = getInitialClient();

const prisma = new Proxy(basePrisma, {
  get(target, prop) {
    if (
      prop === '$queryRaw' ||
      prop === '$queryRawUnsafe' ||
      prop === '$executeRaw' ||
      prop === '$executeRawUnsafe'
    ) {
      return (...args) => executeWithFallback(prop, args);
    }
    const client = globalStore._prismaFallback || target;
    const value = Reflect.get(client, prop, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

export default prisma;
