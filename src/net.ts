// Two devices playing together: a room code, and messages between the host and the guest.
// Over the internet the browsers talk to each other directly (WebRTC); a public broker only introduces them.
// Two tabs of one browser can also meet without any network, which the tests use.

export interface Link {
  send(msg: unknown): void;
  close(): void;
  onMessage: (msg: unknown) => void;
  onClose: () => void;
}

/** Letters that cannot be mistaken for others when read out. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const PREFIX = 'interlock-duo-';
export const newCode = (): string => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

/** A room the host keeps open until it is closed. A guest who drops out can come back to it with the same code:
 *  the host is handed the new connection, and the old one is taken as lost. */
export interface Room { code: string; close(): void }

class Port implements Link {
  onMessage: (msg: unknown) => void = () => {};
  onClose: () => void = () => {};
  closed = false;
  private readonly out: (msg: unknown) => void;
  private readonly end: () => void;
  /** A page that is closed or left says goodbye, so the other side is told at once. */
  private readonly bye = () => this.close();
  constructor(out: (msg: unknown) => void, end: () => void) {
    this.out = out;
    this.end = end;
    if (typeof window !== 'undefined') window.addEventListener('pagehide', this.bye);
  }
  send(msg: unknown): void { if (!this.closed) this.out(msg); }
  close(): void { if (this.closed) return; this.closed = true; this.unhook(); this.end(); this.onClose(); }
  /** The other side went away. */
  lost(): void { if (this.closed) return; this.closed = true; this.unhook(); this.onClose(); }
  private unhook(): void { if (typeof window !== 'undefined') window.removeEventListener('pagehide', this.bye); }
}

// ---- two tabs of one browser

interface Note { from: 'host' | 'guest'; hello?: true; welcome?: true; bye?: true; data?: unknown }

export function tabHost(code: string, onGuest: (link: Link) => void): Room {
  const ch = new BroadcastChannel(PREFIX + code);
  let port: Port | null = null;
  ch.onmessage = (e: MessageEvent<Note>) => {
    const n = e.data;
    if (n.from !== 'guest') return;
    if (n.hello) {
      port?.lost(); // the same guest again, on a new connection, or a page opened again
      port = new Port((data) => ch.postMessage({ from: 'host', data } satisfies Note), () => { ch.postMessage({ from: 'host', bye: true } satisfies Note); ch.close(); });
      ch.postMessage({ from: 'host', welcome: true } satisfies Note);
      onGuest(port);
    } else if (n.bye) port?.lost();
    else if ('data' in n && port && !port.closed) port.onMessage(n.data);
  };
  return { code, close: () => { if (port && !port.closed) port.close(); else ch.close(); } };
}

export function tabJoin(code: string): Promise<Link> {
  return new Promise((resolve, reject) => {
    const ch = new BroadcastChannel(PREFIX + code);
    let port: Port | null = null;
    const wait = setTimeout(() => { ch.close(); reject(new Error('No game with that code')); }, 4000);
    ch.onmessage = (e: MessageEvent<Note>) => {
      const n = e.data;
      if (n.from !== 'host') return;
      if (n.welcome && !port) {
        clearTimeout(wait);
        port = new Port((data) => ch.postMessage({ from: 'guest', data } satisfies Note), () => { ch.postMessage({ from: 'guest', bye: true } satisfies Note); ch.close(); });
        resolve(port);
      } else if (n.bye) port?.lost();
      else if ('data' in n && port && !port.closed) port.onMessage(n.data);
    };
    ch.postMessage({ from: 'guest', hello: true } satisfies Note);
  });
}

// ---- two devices, over the internet

type PeerLib = typeof import('peerjs');
let lib: Promise<PeerLib> | null = null;
const peerjs = () => (lib ??= import('peerjs'));
const ERRORS: Record<string, string> = {
  'peer-unavailable': 'No game with that code. Check the letters, or ask for a new code',
  network: 'Could not reach the server that introduces the two devices',
  'server-error': 'Could not reach the server that introduces the two devices',
  'browser-incompatible': 'This browser cannot play with another device',
  'unavailable-id': 'That code is taken',
};
/** Messages longer than this go in parts: the connection drops long ones. */
const PART = 4000;
export function inParts(send: (m: unknown) => void): (msg: unknown) => void {
  return (msg) => {
    const text = JSON.stringify(msg);
    if (text.length <= PART) { send(msg); return; }
    const id = Math.random().toString(36).slice(2, 8), n = Math.ceil(text.length / PART);
    for (let i = 0; i < n; i++) send({ __part: id, i, n, s: text.slice(i * PART, (i + 1) * PART) });
  };
}
export function joiner(deliver: (m: unknown) => void): (m: unknown) => void {
  let id = '', got: string[] = [];
  return (m) => {
    const p = m as { __part?: unknown; i?: unknown; n?: unknown; s?: unknown } | null;
    if (!p || typeof p !== 'object' || typeof p.__part !== 'string') { deliver(m); return; }
    if (p.__part !== id) { id = p.__part; got = []; }
    if (typeof p.i !== 'number' || typeof p.n !== 'number' || typeof p.s !== 'string' || p.n > 400 || p.i < 0 || p.i >= p.n) return;
    got[p.i] = p.s;
    if (got.filter((x) => x !== undefined).length === p.n) {
      const text = got.join('');
      id = '';
      got = [];
      try { deliver(JSON.parse(text)); } catch { /* a broken message is dropped */ }
    }
  };
}
const said = (e: unknown) => new Error(ERRORS[(e as { type?: string }).type ?? ''] ?? 'The connection failed');

/** Opens a room; tries new codes while a code is taken. */
export async function netHost(onGuest: (link: Link) => void, tries = 4): Promise<Room> {
  const { Peer } = await peerjs();
  for (let i = 0; ; i++) {
    const code = newCode();
    try {
      const peer = await new Promise<InstanceType<typeof Peer>>((resolve, reject) => {
        const p = new Peer(PREFIX + code, { debug: 0 });
        let opened = false;
        p.on('open', () => { opened = true; resolve(p); });
        p.on('error', (e) => { if (opened) return; p.destroy(); reject(e); });
      });
      // The host stays known to the broker through the game, so that a guest who drops out can find it again.
      let port: Port | null = null;
      peer.on('connection', (conn) => {
        conn.on('open', () => {
          port?.lost();
          const here = new Port(inParts((m) => conn.send(m)), () => { conn.close({ flush: true }); setTimeout(() => peer.destroy(), 300); });
          port = here;
          conn.on('data', joiner((m) => { if (!here.closed) here.onMessage(m); }));
          conn.on('close', () => here.lost());
          conn.on('error', () => here.lost());
          onGuest(here);
        });
      });
      peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 1000));
      return { code, close: () => { if (!port) peer.destroy(); else if (port.closed) setTimeout(() => peer.destroy(), 300); else port.close(); } };
    } catch (e) {
      if ((e as { type?: string }).type !== 'unavailable-id' || i >= tries) throw said(e);
    }
  }
}

export async function netJoin(code: string): Promise<Link> {
  const { Peer } = await peerjs();
  return new Promise((resolve, reject) => {
    const peer = new Peer({ debug: 0 });
    let done = false;
    const fail = (e: unknown) => { if (done) return; done = true; peer.destroy(); reject(said(e)); };
    const wait = setTimeout(() => fail({ type: 'peer-unavailable' }), 15000);
    peer.on('error', fail);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn.on('open', () => {
        clearTimeout(wait);
        done = true;
        const port = new Port(inParts((m) => conn.send(m)), () => { conn.close({ flush: true }); setTimeout(() => peer.destroy(), 300); });
        conn.on('data', joiner((m) => { if (!port.closed) port.onMessage(m); }));
        conn.on('close', () => port.lost());
        conn.on('error', () => port.lost());
        peer.disconnect();
        resolve(port);
      });
      conn.on('error', fail);
    });
  });
}

/** A QR code for the joining link, as an SVG drawn here. */
export async function qrSvg(text: string): Promise<string> {
  const mod = await import('qrcode-generator'), qrcode = mod.default;
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}
