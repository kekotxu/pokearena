'use strict';

const ROOM_PREFIX = 'pokearena-v1-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomRoomCode() {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

class Net {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.isHost = false;
    this.code = null;
    this.onData = null;
    this.onPeerUp = null;
    this.onPeerDown = null;
    this.onError = null;
  }

  _wirePeer() {
    this.peer.on('error', (err) => {
      if (this.onError) this.onError(err);
    });
  }

  _wireConn(conn) {
    conn.on('data', (data) => { if (this.onData) this.onData(data); });
    conn.on('close', () => { if (this.onPeerDown) this.onPeerDown(); });
    conn.on('error', () => { if (this.onPeerDown) this.onPeerDown(); });
  }

  host(code, onReady) {
    this.isHost = true;
    this.code = code;
    this.peer = new Peer(ROOM_PREFIX + code, { debug: 0 });
    this._wirePeer();
    this.peer.on('open', () => { if (onReady) onReady(); });
    this.peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.on('open', () => conn.send({ t: 'full' }));
        setTimeout(() => conn.close(), 500);
        return;
      }
      this.conn = conn;
      this._wireConn(conn);
      conn.on('open', () => { if (this.onPeerUp) this.onPeerUp(); });
    });
    this.peer.on('disconnected', () => {
      try { this.peer.reconnect(); } catch (e) {}
    });
  }

  join(code, onConnected) {
    this.isHost = false;
    this.code = code;
    this.peer = new Peer({ debug: 0 });
    this._wirePeer();
    this.peer.on('open', () => {
      const conn = this.peer.connect(ROOM_PREFIX + code, { reliable: true });
      this.conn = conn;
      this._wireConn(conn);
      conn.on('open', () => {
        if (this.onPeerUp) this.onPeerUp();
        if (onConnected) onConnected();
      });
    });
  }

  send(obj) {
    if (this.conn && this.conn.open) {
      this.conn.send(obj);
      return true;
    }
    return false;
  }

  destroy() {
    try { if (this.conn) this.conn.close(); } catch (e) {}
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    this.peer = null;
    this.conn = null;
  }
}
