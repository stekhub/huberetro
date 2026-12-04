/**
 * HubeRetro relay — forwards messages between the admin ("host") tab and the
 * participants ("guests") of one retro, over WebSockets on port 443.
 *
 * One Durable Object per retro session. The relay does not understand retros:
 *   guest → relay → host :  {t:'msg', from:<guestId>, d:<anything>}
 *   host  → relay → guest:  host sends {t:'to', to:<guestId>, d}, guest receives {t:'msg', d}
 *
 * Protocol for a fresh socket (first message must be a hello):
 *   {t:'hello', role:'host', key:<secret>}  the first host's key is stored; later hosts must match
 *   {t:'hello', role:'guest'}
 * Relay → clients: {t:'ready', host:bool} · {t:'host-up'} · {t:'host-down'} · {t:'left', from}
 * Keep-alive: '{"t":"ping"}' is answered with '{"t":"pong"}' without waking the object.
 */
import { DurableObject } from 'cloudflare:workers';

const MAX_MSG = 64 * 1024;          // bytes per message
const MAX_GUESTS = 80;              // participants per room
const ROOM_TTL = 3 * 24 * 3600e3;   // forget an idle room (its host key) after 3 days
const OPEN = 1;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/') return new Response('HubeRetro relay is running.\n', { headers: { 'content-type': 'text/plain' } });

    const m = url.pathname.match(/^\/room\/([a-z0-9]{6,40})$/);
    if (!m) return new Response('Not found', { status: 404 });
    if ((req.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });

    // Only pages served from the allowed origins may use the relay.
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(req.headers.get('Origin') || '')) return new Response('Origin not allowed', { status: 403 });

    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  }
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  async fetch() {
    if (this.live().length >= MAX_GUESTS + 5) return new Response('Room is full', { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id: crypto.randomUUID(), role: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string') return ws.close(4400, 'Text only');
    if (msg.length > MAX_MSG) return ws.close(4009, 'Message too big');
    let d;
    try { d = JSON.parse(msg); } catch { return ws.close(4400, 'Bad JSON'); }
    const me = att(ws);

    if (!me.role) return this.hello(ws, me, d);

    if (me.role === 'guest') {
      const h = this.host();
      if (h) send(h, { t: 'msg', from: me.id, d });
      return;
    }

    // host → one guest
    if (!d || typeof d.to !== 'string') return;
    const g = this.guests().find(s => att(s).id === d.to);
    if (!g) return;
    if (d.t === 'kick') return g.close(4002, 'Replaced by a newer connection');
    send(g, { t: 'msg', d: d.d });
  }

  async hello(ws, me, d) {
    if (!d || d.t !== 'hello') return ws.close(4400, 'Expected hello');

    if (d.role === 'host') {
      if (typeof d.key !== 'string' || d.key.length < 16 || d.key.length > 128) return ws.close(4400, 'Bad host key');
      const key = await this.ctx.storage.get('hostKey');
      if (key && key !== d.key) return ws.close(4003, 'This retro already has a host');
      if (!key) await this.ctx.storage.put('hostKey', d.key);
      for (const old of this.live()) if (old !== ws && att(old).role === 'host') old.close(4001, 'Hosting moved to another tab');
      ws.serializeAttachment({ ...me, role: 'host' });
      send(ws, { t: 'ready', host: true });
      for (const g of this.guests()) send(g, { t: 'host-up' });
      await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL);
      return;
    }

    if (d.role === 'guest') {
      if (this.guests().length >= MAX_GUESTS) return ws.close(4429, 'Room is full');
      ws.serializeAttachment({ ...me, role: 'guest' });
      send(ws, { t: 'ready', host: !!this.host() });
      return;
    }

    ws.close(4400, 'Unknown role');
  }

  async webSocketClose(ws) { this.gone(ws); try { ws.close(1000, 'Bye'); } catch {} }
  async webSocketError(ws) { this.gone(ws); }

  gone(ws) {
    const me = att(ws);
    if (me.role === 'guest') { const h = this.host(); if (h) send(h, { t: 'left', from: me.id }); }
    else if (me.role === 'host' && !this.host()) for (const g of this.guests()) send(g, { t: 'host-down' });
  }

  async alarm() {
    if (this.live().length) return this.ctx.storage.setAlarm(Date.now() + ROOM_TTL);
    await this.ctx.storage.deleteAll();
  }

  live() { return this.ctx.getWebSockets().filter(s => s.readyState === OPEN); }
  host() { return this.live().find(s => att(s).role === 'host'); }
  guests() { return this.live().filter(s => att(s).role === 'guest'); }
}

const att = ws => ws.deserializeAttachment() || {};
function send(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch {} }
